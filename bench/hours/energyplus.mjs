// The rooms as an EnergyPlus 26.2 input (epJSON). Fields left out keep the defaults of its schema.
// Ideal loads, detailed films and sky, 10-minute steps and beam sunlight on the floor.
import { air } from 'aich-hvac'
import { airChanges, cool, evening, glazing, heat, height, shells } from './rooms.mjs'

const corners = points => points.map(([x, y, z]) =>
  ({ vertex_x_coordinate: x, vertex_y_coordinate: y, vertex_z_coordinate: z }))

/** An upright rectangle, from the upper left corner counterclockwise as seen from outside. */
const rectangle = ([a, b], low, high) => [[...a, high], [...a, low], [...b, low], [...b, high]]

export function compact(value) {
  const fields = ['Through: 12/31', 'For: AllDays']
  for (let hour = 0; hour < 24; hour++) {
    if (hour === 23 || value(hour + 1) !== value(hour)) fields.push(`Until: ${hour + 1}:00`, value(hour))
  }
  return { data: fields.map(field => ({ field })) }
}

function constructions(shell) {
  const materials = {}
  const built = { glazing: { outside_layer: 'glazing' } }
  for (const [name, layers] of Object.entries(shell)) {
    const names = layers.map(one => {
      const key = `${one.name} ${one.thickness}`
      materials[key] = { roughness: 'Rough', thickness: one.thickness, conductivity: one.conductivity,
        density: one.density, specific_heat: one.heat, thermal_absorptance: 0.9, solar_absorptance: 0.6,
        visible_absorptance: 0.6 }
      return key
    })
    built[name] = Object.fromEntries(names.map((key, i) => [i ? `layer_${i + 1}` : 'outside_layer', key]))
  }
  return { 'Material': materials, 'Construction': built, 'WindowMaterial:SimpleGlazingSystem': {
    glazing: { u_factor: glazing.u, solar_heat_gain_coefficient: glazing.shgc } } }
}

function windowIn(wall) {
  const [[ax, ay], [bx, by]] = wall.ends
  const high = 1.4
  const share = wall.glass / high / wall.width
  const at = s => [ax + s * (bx - ax), ay + s * (by - ay)]
  return rectangle([at((1 - share) / 2), at((1 + share) / 2)], 0.8, 0.8 + high)
}

function shellOf(room, surfaces, windows) {
  const outdoors = { zone_name: room.name, outside_boundary_condition: 'Outdoors' }
  const sunny = { ...outdoors, sun_exposure: 'SunExposed', wind_exposure: 'WindExposed' }
  for (const wall of room.walls) {
    const name = `${room.name} ${wall.side}`
    surfaces[name] = { ...sunny, surface_type: 'Wall', construction_name: 'wall',
      vertices: corners(rectangle(wall.ends, 0, height)) }
    if (!wall.glass) continue
    windows[`${name} window`] = { surface_type: 'Window', construction_name: 'glazing',
      building_surface_name: name, number_of_vertices: 4,
      ...Object.fromEntries(windowIn(wall).flatMap((point, i) =>
        ['x', 'y', 'z'].map((axis, j) => [`vertex_${i + 1}_${axis}_coordinate`, point[j]]))) }
  }
  const { west, east, depth } = room
  surfaces[`${room.name} roof`] = { ...sunny, surface_type: 'Roof', construction_name: 'roof', vertices:
    corners([[west, depth, height], [west, 0, height], [east, 0, height], [east, depth, height]]) }
  surfaces[`${room.name} floor`] = { ...outdoors, surface_type: 'Floor', construction_name: 'floor',
    sun_exposure: 'NoSun', wind_exposure: 'NoWind',
    vertices: corners([[west, 0, 0], [west, depth, 0], [east, depth, 0], [east, 0, 0]]) }
}

function geometry(building) {
  const surfaces = {}
  const windows = {}
  for (const room of building.rooms) shellOf(room, surfaces, windows)
  for (const { a, b, at } of building.partitions) {
    const { depth } = building.rooms[0]
    const side = (zone, other, ends) => ({ surface_type: 'Wall', construction_name: 'partition',
      zone_name: zone, outside_boundary_condition: 'Surface', sun_exposure: 'NoSun', wind_exposure: 'NoWind',
      outside_boundary_condition_object: `${a} ${b} in ${other}`, vertices: corners(rectangle(ends, 0, height)) })
    surfaces[`${a} ${b} in ${a}`] = side(a, b, [[at, 0], [at, depth]])
    surfaces[`${a} ${b} in ${b}`] = side(b, a, [[at, depth], [at, 0]])
  }
  return { 'BuildingSurface:Detailed': surfaces, 'FenestrationSurface:Detailed': windows }
}

/** One entry per room for each object that conditions it. */
const perRoom = (rooms, make) => Object.fromEntries(rooms.map(room => [`${room.name} unit`, make(room)]))

function conditioning(rooms) {
  const zone = 'zone_or_zonelist_or_space_or_spacelist_name'
  const gain = { schedule_name: 'on', design_level_calculation_method: 'EquipmentLevel' }
  return {
    'ZoneInfiltration:DesignFlowRate': perRoom(rooms, r => ({ [zone]: r.name, schedule_name: 'on',
      design_flow_rate_calculation_method: 'Flow/Zone', design_flow_rate: r.volume * airChanges / 3600 })),
    'OtherEquipment': Object.fromEntries(rooms.flatMap(r => [
      [`${r.name} heat`, { ...gain, [zone]: r.name, design_level: r.sensible, fraction_radiant: 0.5 }],
      [`${r.name} moisture`, { ...gain, [zone]: r.name, design_level: r.latent, fraction_latent: 1 }]])),
    'ZoneControl:Thermostat': perRoom(rooms, r => ({ zone_or_zonelist_name: r.name,
      control_type_schedule_name: 'heat and cool', control_1_name: 'set points',
      control_1_object_type: 'ThermostatSetpoint:DualSetpoint' })),
    'ZoneControl:Humidistat': perRoom(rooms, r => ({ zone_name: r.name, control_variable: 'Dewpoint',
      humidifying_setpoint_schedule_name: 'humidify below', dehumidifying_setpoint_schedule_name: 'dry above' })),
    'ZoneHVAC:IdealLoadsAirSystem': perRoom(rooms, r => ({ zone_supply_air_node_name: `${r.name} supply`,
      dehumidification_control_type: 'Humidistat' })),
    'ZoneHVAC:EquipmentList': perRoom(rooms, r => ({ equipment: [{ zone_equipment_name: `${r.name} unit`,
      zone_equipment_object_type: 'ZoneHVAC:IdealLoadsAirSystem', zone_equipment_cooling_sequence: 1,
      zone_equipment_heating_or_no_load_sequence: 1 }] })),
    'ZoneHVAC:EquipmentConnections': perRoom(rooms, r => ({ zone_name: r.name,
      zone_conditioning_equipment_list_name: `${r.name} unit`, zone_air_node_name: `${r.name} air`,
      zone_air_inlet_node_or_nodelist_name: `${r.name} supply`,
      zone_return_air_node_or_nodelist_name: `${r.name} return` }))
  }
}

export const outputs = { heating: 'Zone Ideal Loads Zone Sensible Heating Rate',
  sensible: 'Zone Ideal Loads Zone Sensible Cooling Rate', latent: 'Zone Ideal Loads Zone Latent Cooling Rate',
  air: 'Zone Mean Air Temperature' }

export function energyPlusInput(building, shell, weather, hourly) {
  const on = hour => !hourly || evening(hour)
  return {
    'Version': { version: { version_identifier: '26.2' } },
    'Building': { rooms: { terrain: 'Country', solar_distribution: 'FullExterior' } },
    'GlobalGeometryRules': { rules: { starting_vertex_position: 'UpperLeftCorner',
      vertex_entry_direction: 'Counterclockwise', coordinate_system: 'World' } },
    'SimulationControl': { control: { run_simulation_for_sizing_periods: 'No' } },
    'Timestep': { step: { number_of_timesteps_per_hour: 6 } },
    'RunPeriod': { year: { begin_month: 1, begin_day_of_month: 1, end_month: 12, end_day_of_month: 31,
      use_weather_file_daylight_saving_period: 'No', use_weather_file_holidays_and_special_days: 'No' } },
    'OutputControl:Files': { files: { output_csv: 'Yes' } },
    'SurfaceConvectionAlgorithm:Outside': { outside: { algorithm: 'DOE-2' } },
    'SurfaceConvectionAlgorithm:Inside': { inside: { algorithm: 'TARP' } },
    'Zone': Object.fromEntries(building.rooms.map(r => [r.name, { volume: r.volume, floor_area: r.floor }])),
    ...constructions(shells[shell]), ...geometry(building), ...conditioning(building.rooms),
    'Schedule:Compact': { 'on': compact(() => 1), 'heat and cool': compact(() => 4),
      'humidify below': compact(() => -50),
      'dry above': compact(hour => on(hour) ? air(cool, 0.5, weather.site).dewPoint : 90),
      'heat to': compact(() => heat), 'cool to': compact(hour => on(hour) ? cool : 100) },
    'ThermostatSetpoint:DualSetpoint': { 'set points': { heating_setpoint_temperature_schedule_name: 'heat to',
      cooling_setpoint_temperature_schedule_name: 'cool to' } },
    'Output:Variable': Object.fromEntries(Object.entries(outputs).map(([key, name]) =>
      [key, { key_value: '*', variable_name: name, reporting_frequency: 'Hourly' }]))
  }
}
