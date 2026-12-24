// A dwelling as an EnergyPlus 26.2 input (epJSON). Fields left out keep the defaults of its schema. `off` names the
// mechanisms that a run leaves out, as listed in variants.mjs.
import { airChanges, cool, glazing, heat, height, outerFilm, windowChanges } from './dwellings.mjs'

const corners = points => points.map(([x, y, z]) =>
  ({ vertex_x_coordinate: x, vertex_y_coordinate: y, vertex_z_coordinate: z }))
/** An upright rectangle, from the upper left corner counterclockwise as seen from outside. */
const rectangle = ([a, b], low, high) => [[...a, high], [...a, low], [...b, low], [...b, high]]
const always = value => ({ data: ['Through: 12/31', 'For: AllDays', 'Until: 24:00', value].map(field => ({ field })) })
const months = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

function monthly(values) {
  return { data: values.flatMap((value, i) => [`Through: ${i + 1}/${months[i]}`, 'For: AllDays', 'Until: 24:00', value])
    .map(field => ({ field })) }
}

/** Every build-up in both directions, with the soil under the floor as a layer of its own. */
function constructions({ layers, soil }, off) {
  const materials = {}
  const light = { soil: { roughness: 'Rough', thermal_resistance: soil } }
  const built = { glazing: { outside_layer: 'glazing' } }
  const surface = { roughness: 'MediumRough', thermal_absorptance: 0.9, solar_absorptance: 0.6, visible_absorptance: 0.6 }
  const add = (name, list, outermost = []) => {
    const keys = list.map(one => {
      const key = `${one.name} ${one.thickness}`
      if (off.has('storage')) light[key] = { ...surface, thermal_resistance: one.thickness / one.conductivity }
      else {
        materials[key] = { ...surface, thickness: one.thickness, conductivity: one.conductivity,
          density: one.density, specific_heat: one.heat }
      }
      return key
    })
    built[name] = Object.fromEntries([...outermost, ...keys].map((key, i) => [i ? `layer_${i + 1}` : 'outside_layer', key]))
  }
  add('wall', layers.wall)
  add('roof', layers.roof)
  add('floor', layers.floor, ['soil'])
  add('partition', layers.partition)
  add('floor of upper', layers.between)
  add('ceiling of lower', [...layers.between].reverse())
  return { ...Object.keys(materials).length ? { Material: materials } : {}, 'Material:NoMass': light,
    'Construction': built, 'WindowMaterial:SimpleGlazingSystem':
      { glazing: { u_factor: glazing.u, solar_heat_gain_coefficient: glazing.shgc } } }
}

function windowIn({ ends: [[ax, ay], [bx, by]], gross, glass }, base) {
  const high = 1.4
  const share = glass / high / (gross / height)
  const at = s => [ax + s * (bx - ax), ay + s * (by - ay)]
  return rectangle([at((1 - share) / 2), at((1 + share) / 2)], base + 0.8, base + 0.8 + high)
}

function wallsOf(room, surfaces, windows, off) {
  const base = room.storey * height
  for (const wall of room.walls) {
    const name = `${room.name} ${wall.side}`
    surfaces[name] = { surface_type: 'Wall', construction_name: 'wall', zone_name: room.name,
      outside_boundary_condition: 'Outdoors', sun_exposure: 'SunExposed', wind_exposure: 'WindExposed',
      vertices: corners(rectangle(wall.ends, base, base + height)) }
    if (off.has('glass')) continue
    windows[`${name} window`] = { surface_type: 'Window', construction_name: 'glazing', building_surface_name: name,
      number_of_vertices: 4, ...Object.fromEntries(windowIn(wall, base).flatMap((point, i) =>
        ['x', 'y', 'z'].map((axis, j) => [`vertex_${i + 1}_${axis}_coordinate`, point[j]]))) }
  }
}

function levelsOf(room, surfaces, off) {
  const [w, s, e, n] = room.at
  const base = room.storey * height
  const plan = z => [[w, n, z], [w, s, z], [e, s, z], [e, n, z]]
  if (room.roofed) {
    surfaces[`${room.name} roof`] = { surface_type: 'Roof', construction_name: 'roof', zone_name: room.name,
      outside_boundary_condition: 'Outdoors', sun_exposure: 'SunExposed', wind_exposure: 'WindExposed',
      vertices: corners(plan(base + height)) }
  }
  if (room.grounded) {
    const beyond = off.has('ground') ? { outside_boundary_condition: 'Adiabatic' }
      : { outside_boundary_condition: 'OtherSideCoefficients', outside_boundary_condition_object: 'below ground' }
    surfaces[`${room.name} floor`] = { surface_type: 'Floor', construction_name: 'floor', zone_name: room.name,
      ...beyond, sun_exposure: 'NoSun', wind_exposure: 'NoWind', vertices: corners(plan(base).reverse()) }
  }
}

/** Faces between rooms see no sun, so each needs an area and a way it faces, but no place. */
function between({ partitions }, surfaces, off) {
  for (const { a, b, kind, area, turned } of partitions) {
    const side = Math.sqrt(area)
    const level = [[0, side, 0], [0, 0, 0], [side, 0, 0], [side, side, 0]]
    const upright = turned ? [[0, 0], [area / height, 0]] : [[0, 0], [0, area / height]]
    const face = (zone, other, first) => {
      const [type, name] = kind === 'partition' ? ['Wall', 'partition'] :
        first ? ['Ceiling', 'ceiling of lower'] : ['Floor', 'floor of upper']
      const wall = rectangle(first ? upright : [...upright].reverse(), 0, height)
      const beyond = off.has('partitions') ? { outside_boundary_condition: 'Adiabatic' }
        : { outside_boundary_condition: 'Surface', outside_boundary_condition_object: `${other} to ${zone}` }
      surfaces[`${zone} to ${other}`] = { surface_type: type, construction_name: name, zone_name: zone, ...beyond,
        sun_exposure: 'NoSun', wind_exposure: 'NoWind',
        vertices: corners(kind === 'partition' ? wall : first ? level : [...level].reverse()) }
    }
    face(a, b, true)
    face(b, a, false)
  }
}

function geometry(house, off) {
  const surfaces = {}
  const windows = {}
  for (const room of house.rooms) {
    wallsOf(room, surfaces, windows, off)
    levelsOf(room, surfaces, off)
  }
  between(house, surfaces, off)
  const held = off.has('films') ? { 'SurfaceProperty:ConvectionCoefficients': Object.fromEntries(
    [...Object.keys(surfaces), ...Object.keys(windows)].map(name => [`inside ${name}`, { surface_name: name,
      convection_coefficient_1_location: 'Inside', convection_coefficient_1_type: 'Value',
      convection_coefficient_1: 2.5 }])) } : {}
  return { 'BuildingSurface:Detailed': surfaces, ...held,
    ...Object.keys(windows).length ? { 'FenestrationSurface:Detailed': windows } : {} }
}

const perRoom = (rooms, make) => Object.fromEntries(rooms.map(room => [`${room.name} unit`, make(room)]))

function conditioning(rooms, off) {
  const zone = 'zone_or_zonelist_or_space_or_spacelist_name'
  return {
    'ZoneInfiltration:DesignFlowRate': perRoom(rooms, r => ({ [zone]: r.name, schedule_name: 'on',
      design_flow_rate_calculation_method: 'Flow/Zone',
      design_flow_rate: off.has('leakage') ? 0 : r.volume * airChanges / 3600 })),
    ...off.has('cooling') ? { 'ZoneVentilation:DesignFlowRate': perRoom(rooms, r => ({ [zone]: r.name,
      schedule_name: 'on', design_flow_rate_calculation_method: 'Flow/Zone', delta_temperature: 0,
      design_flow_rate: r.volume * windowChanges / 3600, minimum_indoor_temperature: cool })) } : {},
    'OtherEquipment': perRoom(rooms, r => ({ schedule_name: 'on', design_level_calculation_method: 'EquipmentLevel',
      [zone]: r.name, design_level: r.sensible, fraction_radiant: 0.5 })),
    'ZoneControl:Thermostat': perRoom(rooms, r => ({ zone_or_zonelist_name: r.name,
      control_type_schedule_name: 'heat and cool', control_1_name: 'set points',
      control_1_object_type: 'ThermostatSetpoint:DualSetpoint' })),
    ...off.has('air control') ? { 'ZoneControl:Thermostat:OperativeTemperature': Object.fromEntries(rooms.map(r =>
      [`${r.name} operative`, { thermostat_name: `${r.name} unit`, radiative_fraction_input_mode: 'Constant',
        fixed_radiative_fraction: 0.5 }])) } : {},
    'ZoneHVAC:IdealLoadsAirSystem': perRoom(rooms, r => ({ zone_supply_air_node_name: `${r.name} supply`,
      dehumidification_control_type: 'None' })),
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
  cooling: 'Zone Ideal Loads Zone Sensible Cooling Rate', operative: 'Zone Operative Temperature' }

export function energyPlusInput(house, soilMonths, off) {
  return {
    'Version': { version: { version_identifier: '26.2' } },
    'Building': { dwelling: { terrain: 'Country', solar_distribution: 'FullExterior' } },
    'GlobalGeometryRules': { rules: { starting_vertex_position: 'UpperLeftCorner',
      vertex_entry_direction: 'Counterclockwise', coordinate_system: 'World' } },
    'SimulationControl': { control: { run_simulation_for_sizing_periods: 'No' } },
    'Timestep': { step: { number_of_timesteps_per_hour: 6 } },
    'RunPeriod': { year: { begin_month: 1, begin_day_of_month: 1, end_month: 12, end_day_of_month: 31,
      use_weather_file_daylight_saving_period: 'No', use_weather_file_holidays_and_special_days: 'No' } },
    'OutputControl:Files': { files: { output_csv: 'Yes' } },
    'SurfaceConvectionAlgorithm:Outside': { outside: { algorithm: off.has('outside') ? 'SimpleCombined' : 'DOE-2' } },
    'SurfaceConvectionAlgorithm:Inside': { inside: { algorithm:
      [...off].find(name => name.startsWith('inside '))?.slice(7) ?? 'TARP' } },
    'SurfaceProperty:OtherSideCoefficients': { 'below ground': { combined_convective_radiative_film_coefficient: outerFilm,
      constant_temperature_coefficient: 1, external_dry_bulb_temperature_coefficient: 0,
      constant_temperature_schedule_name: 'below ground' } },
    'Zone': Object.fromEntries(house.rooms.map(r => [r.name, { volume: r.volume, floor_area: r.floor }])),
    ...constructions(house, off), ...geometry(house, off), ...conditioning(house.rooms, off),
    'Schedule:Compact': { 'on': always(1), 'heat and cool': always(4), 'heat to': always(heat), 'cool to': always(off.has('cooling') ? 100 : cool),
      'below ground': monthly(soilMonths) },
    'ThermostatSetpoint:DualSetpoint': { 'set points': { heating_setpoint_temperature_schedule_name: 'heat to',
      cooling_setpoint_temperature_schedule_name: 'cool to' } },
    'Output:Variable': Object.fromEntries(Object.entries(outputs).map(([key, name]) =>
      [key, { key_value: '*', variable_name: name, reporting_frequency: 'Hourly' }]))
  }
}
