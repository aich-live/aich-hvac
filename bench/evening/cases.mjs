// Cases of the study of evening cooling, for both programs: dwellings of bench/heating and simple rooms of
// bench/hours, cooled in every hour or from 18:00 to 07:00. Both hold the moisture of 24 °C at 50 %.
import { air } from 'aich-hvac'
import { cool, dwelling, dwellingNames, heat } from '../heating/dwellings.mjs'
import { yearInput as dwellingYear } from '../heating/mine.mjs'
import { energyPlusInput as dwellingPlus } from '../heating/plus.mjs'
import { compact, energyPlusInput as roomPlus } from '../hours/energyplus.mjs'
import { buildings, evening, shells } from '../hours/rooms.mjs'
import { yearInput as roomYear } from '../hours/year.mjs'

/** Weather of 2025 for the dwellings, weather files of the EnergyPlus release for the simple rooms. */
export const climates = { dwelling: ['Bangkok', 'Madrid', 'Stockholm'], room: ['Tampa', 'Chicago', 'Golden'] }
export const schedules = ['all', 'evening']
/** The first hour of cooling. */
export const start = 18

/** The heavy shell with twice the masonry, so that half of it lies beyond the 10 cm that `capacity` counts. */
const twice = layers => layers.map(one => one.density > 1000 ? { ...one, thickness: 2 * one.thickness } : one)
shells.thick = Object.fromEntries(Object.entries(shells.heavy).map(([name, layers]) => [name, twice(layers)]))

export const outputs = { heating: 'Zone Ideal Loads Zone Sensible Heating Rate',
  sensible: 'Zone Ideal Loads Zone Sensible Cooling Rate', latent: 'Zone Ideal Loads Zone Latent Cooling Rate',
  air: 'Zone Mean Air Temperature' }

const on = (schedule, hour) => schedule === 'all' || evening(hour)

/** A dwelling of bench/heating with humidity control and cooling by hour in place of cooling all day. */
function plusDwelling(house, weather, ground, schedule, off) {
  const input = dwellingPlus(house, ground, off)
  const dewPoint = air(cool, 0.5, weather.site).dewPoint
  Object.assign(input['Schedule:Compact'], { 'cool to': compact(hour => on(schedule, hour) ? cool : 100),
    'humidify below': compact(() => -50), 'dry above': compact(hour => on(schedule, hour) ? dewPoint : 90) })
  input['ZoneControl:Humidistat'] = Object.fromEntries(house.rooms.map(({ name }) => [`${name} unit`, {
    zone_name: name, control_variable: 'Dewpoint', humidifying_setpoint_schedule_name: 'humidify below',
    dehumidifying_setpoint_schedule_name: 'dry above' }]))
  for (const unit of Object.values(input['ZoneHVAC:IdealLoadsAirSystem'])) {
    unit.dehumidification_control_type = 'Humidistat'
  }
  return input
}

/** Inside convection held at the 2.5 W/(m² K) of the circuit on every face. */
function held(input) {
  const names = [...Object.keys(input['BuildingSurface:Detailed']), ...Object.keys(input['FenestrationSurface:Detailed'])]
  input['SurfaceProperty:ConvectionCoefficients'] = Object.fromEntries(names.map(name => [`inside ${name}`, {
    surface_name: name, convection_coefficient_1_location: 'Inside', convection_coefficient_1_type: 'Value',
    convection_coefficient_1: 2.5 }]))
  return input
}

/** One building in EnergyPlus. `films` is TARP or constant. */
export function plusInput({ kind, building, shell }, weather, ground, schedule, films) {
  const input = kind === 'dwelling'
    ? plusDwelling(dwelling(building, 'household'), weather, ground, schedule, new Set())
    : roomPlus(buildings[building], shell, weather, schedule === 'evening')
  input['Output:Variable'] = Object.fromEntries(Object.entries(outputs).map(([key, name]) =>
    [key, { key_value: '*', variable_name: name, reporting_frequency: 'Hourly' }]))
  return films === 'constant' ? held(input) : input
}

/** The same building for `year`. `reach` is the depth of `capacity` in cm, for the dwellings only. */
export function yearInput({ kind, building, shell }, weather, ground, schedule, reach = 10) {
  if (kind === 'room') return roomYear(buildings[building], shells[shell], weather, schedule === 'evening')
  const input = dwellingYear(dwelling(building, 'household'), weather, ground, new Set([`${reach} cm`]))
  const maxRatio = air(cool, 0.5, weather.site).humidityRatio
  for (const zone of input.zones) {
    zone.control = { kind: 'ideal', heat, maxRatio, heatCOP: 1, coolCOP: 1,
      cool: schedule === 'all' ? cool : Array.from({ length: 24 }, (_, hour) => evening(hour) ? cool : null) }
  }
  return input
}

export const roomNames = ({ kind, building }) => (kind === 'dwelling' ? dwelling(building, 'household')
  : buildings[building]).rooms.map(({ name }) => name)

/** Every building in one climate. */
export function casesOf(climate) {
  if (climates.dwelling.includes(climate)) {
    return dwellingNames.map(building => ({ kind: 'dwelling', climate, building, id: `${climate} ${building}` }))
  }
  return ['light', 'heavy', 'thick'].flatMap(shell => Object.keys(buildings).map(building =>
    ({ kind: 'room', climate, building, shell, id: `${climate} ${shell} ${building}` })))
}
