// Adds moisture to a dwelling of `bench/heating` in EnergyPlus: gains, a dehumidifying unit and a store.
import { air } from 'aich-hvac'
import { cool } from '../heating/dwellings.mjs'
import { energyPlusInput } from '../heating/plus.mjs'
import { faces, furniturePerFloor, materials } from './materials.mjs'

export const outputs = { sensible: 'Zone Ideal Loads Zone Sensible Cooling Rate',
  latent: 'Zone Ideal Loads Zone Latent Cooling Rate', heating: 'Zone Ideal Loads Zone Sensible Heating Rate' }
export const states = { air: 'Zone Mean Air Temperature', humidity: 'Zone Air Relative Humidity',
  ratio: 'Zone Air Humidity Ratio', leaksIn: 'Zone Infiltration Latent Heat Gain Energy',
  leaksOut: 'Zone Infiltration Latent Heat Loss Energy' }

/** Hours of the day in which a unit cools. */
export const runs = { day: () => true, evening: hour => hour >= 18 || hour < 6, open: () => false }

function daily(value) {
  const fields = ['Through: 12/31', 'For: AllDays']
  for (let hour = 0; hour < 24; hour++) {
    if (hour === 23 || value(hour + 1) !== value(hour)) fields.push(`Until: ${hour + 1}:00`, value(hour))
  }
  return { data: fields.map(field => ({ field })) }
}

/** Permeability of still air at 24 °C, kg/(m s Pa), as EnergyPlus has it. */
const still = pressure => 2e-7 * 297.15 ** 0.81 / pressure
const film = 1e-4

/** Coefficients are per kg of the layer that EnergyPlus has, so they keep the moisture per m³. */
function settings([name, permeance], density, pressure) {
  const { density: own, permeability, curve: [a, b, c, d], first, second } = materials[name]
  const k = own / density
  return { water_vapor_diffusion_resistance_factor: still(pressure) / permeability,
    moisture_equation_coefficient_a: a * k, moisture_equation_coefficient_b: b,
    moisture_equation_coefficient_c: c * k, moisture_equation_coefficient_d: d,
    surface_layer_penetration_depth: first, deep_layer_penetration_depth: second,
    coating_layer_thickness: permeance ? film : 0,
    coating_layer_water_vapor_diffusion_resistance_factor: permeance ? still(pressure) / permeance / film : 0 }
}

/** `store` is a number of times that the air holds its own moisture, or 'depth' for the penetration depth model. */
function store(input, house, pressure, kind) {
  input.Material.furniture = { roughness: 'MediumRough', thickness: 0.003, conductivity: 0.15, density: 512,
    specific_heat: 1630, thermal_absorptance: 0.9 }
  input.Construction.furniture = { outside_layer: 'furniture' }
  input.InternalMass = Object.fromEntries(house.rooms.map(r => [`${r.name} furniture`, { construction_name: 'furniture',
    zone_or_zonelist_name: r.name, surface_area: furniturePerFloor * r.floor }]))
  if (kind !== 'depth') {
    input['ZoneCapacitanceMultiplier:ResearchSpecial'] = { store: { humidity_capacity_multiplier: kind } }
    return
  }
  input.HeatBalanceAlgorithm = { all: { algorithm: 'MoisturePenetrationDepthConductionTransferFunction' } }
  const facing = Object.values(input.Construction).map(layers => Object.values(layers).at(-1))
  const missing = facing.filter(key => input.Material[key] && key !== 'furniture' && !faces[key])
  if (missing.length) throw new Error(`no moisture properties for ${missing}`)
  const inside = [...Object.entries(faces).filter(([key]) => input.Material[key]), ['furniture', ['wood', 0]]]
  input['MaterialProperty:MoisturePenetrationDepth:Settings'] = Object.fromEntries(inside.map(([key, face]) =>
    [key, settings(face, input.Material[key].density, pressure)]))
}

export function moistInput(house, weather, ground, schedule, kind) {
  const on = runs[schedule]
  const input = energyPlusInput(house, ground, new Set(schedule === 'open' ? ['cooling'] : []))
  const compact = input['Schedule:Compact']
  compact['cool to'] = daily(hour => on(hour) ? cool : 100)
  compact['humidify below'] = daily(() => -50)
  compact['dry above'] = daily(hour => on(hour) ? air(cool, 0.5, weather.site).dewPoint : 90)
  for (const room of house.rooms) {
    input.OtherEquipment[`${room.name} moisture`] = { schedule_name: 'on',
      design_level_calculation_method: 'EquipmentLevel', zone_or_zonelist_or_space_or_spacelist_name: room.name,
      design_level: room.latent, fraction_latent: 1 }
    input['ZoneHVAC:IdealLoadsAirSystem'][`${room.name} unit`].dehumidification_control_type = 'Humidistat'
  }
  input['ZoneControl:Humidistat'] = Object.fromEntries(house.rooms.map(room => [`${room.name} unit`, {
    zone_name: room.name, control_variable: 'Dewpoint', humidifying_setpoint_schedule_name: 'humidify below',
    dehumidifying_setpoint_schedule_name: 'dry above' }]))
  input['Output:Variable'] = Object.fromEntries(Object.entries({ ...outputs, ...states }).map(([key, name]) =>
    [key, { key_value: '*', variable_name: name, reporting_frequency: 'Hourly' }]))
  input.ZoneAirHeatBalanceAlgorithm = { all: { algorithm: 'AnalyticalSolution' } }
  store(input, house, weather.site.pressure, kind)
  return input
}
