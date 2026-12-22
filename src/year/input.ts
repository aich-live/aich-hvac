// Annual model contract. All schedules use local standard time.
// See YEAR.md for dimensions and applicability.
import type { Radiation, Plane } from '../solar.js'
import type { Site } from '../air.js'
import { range } from '../range.js'

export type Schedule = number | readonly number[] | Float64Array
export type Exposure = Plane & { u: number, shaded: number } & (
  { kind: 'glass', shgc: number } | { kind: 'opaque', absorptance: number, film: number }
)
export interface Zone {
  name: string
  totalArea: number
  massArea: number
  capacity: number
  initialMass: number
  envelope: readonly Exposure[]
  dryKgPerS: Schedule
  windKgPerM: number
  sensible: Schedule
  latent: Schedule
  limits: readonly number[]
  control: { kind: 'free', adaptiveEligible: boolean } | {
    kind: 'ideal'
    heat: number
    cool: number
    maxRatio: number
    heatCOP: number
    coolCOP: number
  }
}
export interface WeatherHour extends Radiation {
  dry: number
  rh: number
  wind: number
}
export interface YearInput {
  site: Site
  latitude: number
  longitude: number
  utcOffset: number
  groundReflectance: number
  weather: readonly WeatherHour[]
  zones: readonly Zone[]
  walls: readonly { a: string, b: string, ua: number }[]
}

export const hours = 8760
export const positive = Number.MIN_VALUE

export function list<T>(items: readonly T[], field: string, min = 0) {
  if (!Array.isArray(items) || items.length < min) throw new RangeError(field)
  for (let i = 0; i < items.length; i++) {
    if (items[i] == null) throw new RangeError(field + '[' + i + ']')
  }
  return items
}

export function schedule(value: Schedule, key: string) {
  if (typeof value === 'number') return new Float64Array(hours).fill(range(value, key))
  if (value?.length !== hours) throw new RangeError(key + ' length')
  for (let i = 0; i < hours; i++) range(value[i]!, key)
  return value
}

export function validate(z: Zone) {
  if (typeof z.name !== 'string' || !z.name.trim()) throw new RangeError('zone name')
  range(z.totalArea, 'totalArea', positive)
  range(z.massArea, 'massArea', positive, z.totalArea)
  range(z.capacity, 'capacity', positive)
  range(z.initialMass, 'initialMass', -Infinity)
  range(z.windKgPerM, 'windKgPerM')
  for (const limit of list(z.limits, 'limits')) range(limit, 'limit', -Infinity)
  const c = z.control
  if (c?.kind === 'ideal') {
    range(c.heat, 'heat', -Infinity)
    range(c.cool, 'cool', c.heat)
    range(c.maxRatio, 'maxRatio')
    range(c.heatCOP, 'heatCOP', positive)
    range(c.coolCOP, 'coolCOP', positive)
  } else if (c?.kind !== 'free' || typeof c.adaptiveEligible !== 'boolean') {
    throw new RangeError('control or adaptiveEligible')
  }
}
