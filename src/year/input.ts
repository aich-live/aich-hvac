// Annual model contract. All schedules use local standard time.
// See YEAR.md for dimensions and applicability.
import type { Radiation, Plane } from '../solar.js'
import type { Site } from '../air.js'
import { range } from '../range.js'
import type { Outside } from './outside.js'

export type Schedule = number | readonly number[] | Float64Array
/** One value for the year, 12 calendar months or 8760 hours. */
export type Series = number | readonly number[] | Float64Array
export interface Glazed {
  kind: 'glass'
  shgc: number
  film?: number
  incidence?: readonly number[]
}
export type Exposure = Plane & { u: number, shaded: Series, outside?: Outside } & (
  Glazed | { kind: 'opaque', absorptance: number, film: number }
) | { kind: 'ground', area: number, u: number, temperature: Series }
/** Windows opened while the room is warmer than `above` and than outdoors, up to a flow of dry air. */
export interface Windows {
  above: number
  dryKgPerS: Schedule
}
/** °C in every hour, or 24 values by hour of the day from midnight. `null` leaves the unit off. */
export type SetPoint = number | null | readonly (number | null)[]
export interface Zone {
  name: string
  totalArea: number
  massArea: number
  capacity: number
  initialMass: number
  envelope: readonly Exposure[]
  dryKgPerS: Schedule
  windKgPerM: number
  windows?: Windows
  sensible: Schedule
  latent: Schedule
  limits: readonly number[]
  control: { kind: 'free', adaptiveEligible: boolean } | {
    kind: 'ideal'
    heat: SetPoint
    cool: SetPoint
    maxRatio: number
    heatCOP: number
    coolCOP: number
  }
}
export interface WeatherHour extends Radiation {
  dry: number
  rh: number
  wind: number
  /** Downward longwave from the sky in W/m², or the opaque cloud cover (0 to 1) to estimate it from. */
  longwave?: number
  cloud?: number
  /** Where the wind comes from, degrees clockwise from north. */
  windFrom?: number
}
/** `join` names the nodes that a partition connects: the rooms' air, or the mass behind their faces. */
export interface Wall {
  a: string
  b: string
  ua: number
  join?: 'air' | 'mass'
}
export interface YearInput {
  site: Site
  latitude: number
  longitude: number
  utcOffset: number
  groundReflectance: number
  /** How the sky spreads its diffuse light: evenly, or brighter around the sun and along the horizon. */
  skyLight?: 'even' | 'perez'
  weather: readonly WeatherHour[]
  zones: readonly Zone[]
  walls: readonly Wall[]
}

export const hours = 8760
export const positive = Number.MIN_VALUE
export const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

export function list<T>(items: readonly T[], field: string, min = 0) {
  if (!Array.isArray(items) || items.length < min) throw new RangeError(field)
  for (let i = 0; i < items.length; i++) {
    if (items[i] == null) throw new RangeError(field + '[' + i + ']')
  }
  return items
}

/** A weather value, or a refusal that names the field and the hour, counted from 0. */
export function reading(value: number, field: string, hour: number, low = 0, high = Infinity) {
  if (!Number.isFinite(value) || value < low || value > high) {
    throw new RangeError(field + ' in weather hour ' + hour)
  }
  return value
}

export function schedule(value: Schedule, key: string) {
  if (typeof value === 'number') return new Float64Array(hours).fill(range(value, key))
  if (value?.length !== hours) throw new RangeError(key + ' length')
  for (let i = 0; i < hours; i++) range(value[i]!, key)
  return value
}

export function series(value: Series, key: string, low = 0, high = Infinity) {
  if (typeof value === 'number') return new Float64Array(hours).fill(range(value, key, low, high))
  if (value === null || typeof value !== 'object') throw new RangeError(key)
  if (value.length !== 12 && value.length !== hours) throw new RangeError(key + ' length')
  const result = new Float64Array(hours)
  let i = 0
  for (let month = 0; month < 12; month++) {
    for (const end = i + 24 * monthDays[month]!; i < end; i++) {
      result[i] = range(value[value.length === 12 ? month : i]!, key, low, high)
    }
  }
  return result
}

/** The set point of an hour of the day, or `off`, a bound that the air never reaches. */
export function bound(value: SetPoint, hour: number, off: number) {
  return (typeof value === 'number' || value === null ? value : value[hour]) ?? off
}

function setPoints(value: SetPoint, key: string) {
  if (Array.isArray(value) && value.length !== 24) throw new RangeError(key + ' length')
  for (const point of Array.isArray(value) ? value : [value]) {
    if (point !== null) range(point, key, -Infinity)
  }
}

export function validate(z: Zone) {
  if (typeof z.name !== 'string' || !z.name.trim()) throw new RangeError('zone name')
  range(z.totalArea, 'totalArea', positive)
  range(z.massArea, 'massArea', positive, z.totalArea)
  range(z.capacity, 'capacity', positive)
  range(z.initialMass, 'initialMass', -Infinity)
  range(z.windKgPerM, 'windKgPerM')
  if (z.windows) range(z.windows.above, 'windows above', -100)
  for (const limit of list(z.limits, 'limits')) range(limit, 'limit', -Infinity)
  const c = z.control
  if (c?.kind === 'ideal') {
    setPoints(c.heat, 'heat')
    setPoints(c.cool, 'cool')
    for (let hour = 0; hour < 24; hour++) {
      if (bound(c.cool, hour, Infinity) < bound(c.heat, hour, -Infinity)) throw new RangeError('cool')
    }
    range(c.maxRatio, 'maxRatio')
    range(c.heatCOP, 'heatCOP', positive)
    range(c.coolCOP, 'coolCOP', positive)
  } else if (c?.kind !== 'free' || typeof c.adaptiveEligible !== 'boolean') {
    throw new RangeError('control or adaptiveEligible')
  }
}
