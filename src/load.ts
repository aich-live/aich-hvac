// Hourly sol-air temperature with decrement and lag screening model.
// Zone loads sum rooms at the same hour before selecting the peak.
import cos from '@stdlib/math-base-special-cos'
import { air, fromWetBulb, humidityRatio, type Site } from './air.js'
import { range } from './range.js'
import { checkRadiation, incident, sun, type Plane, type Radiation } from './solar.js'
import { en } from './rules.js'
import type { Load } from './selection.js'

export type DesignDay = Site & {
  source: string
  dry: number
  wet: number
  dailyRange: number
  latitude: number
  month: number
  overcast?: boolean
  radiation: readonly Radiation[]
}

export interface Opaque extends Plane {
  u: number
  absorptance: number
  film: number
  lag: number
  decrement: number
}

export interface Glass extends Plane {
  u: number
  shgc: number
  unshadedFraction: number
  clf: number
}

export interface Room {
  name: string
  source: string
  dry: number
  rh: number
  walls: readonly Opaque[]
  roofs: readonly Opaque[]
  glazing: readonly Glass[]
  infiltration: number
  ventilation: { lps: number, source: string, includesInfiltration?: boolean }
  people: Load
  lighting: Load
  equipment: Load
}

function weather(day: DesignDay) {
  if (!day.source.trim() || day.radiation.length !== 24) throw new RangeError('weather source or hours')
  const peak = fromWetBulb(day.dry, day.wet, day)
  const swing = range(day.dailyRange, 'dailyRange') / 2
  return Array.from({ length: 24 }, (_, hour) => {
    const dry = day.dry - swing * (1 - cos((hour - 15) * Math.PI / 12))
    const w = Math.min(peak.humidityRatio, humidityRatio(dry, 1, day))
    const position = sun(day.latitude, day.month, hour)
    const radiation = day.radiation[hour]!
    checkRadiation(position.up, radiation)
    return { hour, dry, w, position, radiation }
  })
}

type Hour = ReturnType<typeof weather>[number]

function irradiance(h: Hour, plane: Plane) {
  return incident(h.position, plane, h.radiation)
}

function ua(p: Opaque | Glass) {
  return range(p.u, 'u') * range(p.area, 'area')
}

function conduction(p: Opaque, hours: Hour[], indoor: number) {
  const lag = range(p.lag, 'lag', 0, 23)
  if (!Number.isInteger(lag)) throw new RangeError('integer lag')
  const factor = range(p.decrement, 'decrement', 0, 1)
  const gain = range(p.absorptance, 'absorptance', 0, 1) / range(p.film, 'film', Number.MIN_VALUE)
  const solAir = hours.map(h => h.dry + gain * irradiance(h, p))
  const mean = solAir.reduce((a, b) => a + b) / 24
  return hours.map(({ hour }) => {
    const delayed = solAir[(hour + 24 - lag) % 24]!
    return ua(p) * Math.max(0, mean + factor * (delayed - mean) - indoor)
  })
}

function glazing(p: Glass, h: Hour, indoor: number) {
  const factor = range(p.shgc, 'shgc', 0, 1) * range(p.unshadedFraction, 'unshadedFraction', 0, 1)
  return ua(p) * Math.max(0, h.dry - indoor)
    + p.area * irradiance(h, p) * factor * range(p.clf, 'clf', 0, 1)
}

function outside(lps: number, h: Hour, room: ReturnType<typeof air>) {
  const flow = range(lps, 'outdoor flow') * room.dryDensity
  return {
    sensible: flow * (1.006 + 1.86 * h.w) * Math.max(0, h.dry - room.dry),
    latent: flow * (2501 + 1.86 * room.dry) * Math.max(0, h.w - room.humidityRatio)
  }
}

function sum(parts: readonly Load[]) {
  const sensible = parts.reduce((s, l) => s + range(l.sensible, 'sensible'), 0)
  const latent = parts.reduce((s, l) => s + range(l.latent, 'latent'), 0)
  return { sensible, latent, total: sensible + latent }
}

function profile(room: Room, hours: Hour[], site: Site) {
  if (!room.source.trim() || !room.ventilation.source.trim()) throw new RangeError('room or flow source')
  const included = room.ventilation.includesInfiltration || room.ventilation.source === en.source
  if (included && room.infiltration !== 0) {
    throw new RangeError('ventilation already includes infiltration')
  }
  const indoor = air(room.dry, room.rh, site)
  const series = (planes: readonly Opaque[]) => planes.map(p => conduction(p, hours, room.dry))
  const walls = series(room.walls)
  const roofs = series(room.roofs)
  const hourly = hours.map(h => {
    const at = (values: number[][]) => values.reduce((s, v) => s + v[h.hour]!, 0)
    const glass = room.glazing.reduce((s, p) => s + glazing(p, h, room.dry), 0)
    const components = {
      walls: { sensible: at(walls), latent: 0 },
      roofs: { sensible: at(roofs), latent: 0 },
      glazing: { sensible: glass, latent: 0 },
      infiltration: outside(room.infiltration, h, indoor),
      ventilation: outside(room.ventilation.lps, h, indoor),
      people: room.people,
      lighting: room.lighting,
      equipment: room.equipment
    }
    return { hour: h.hour, components, ...sum(Object.values(components)) }
  })
  return { room, indoor, hourly, peak: peak(hourly) }
}

function peak<T extends { total: number }>(hours: T[]) {
  return hours.reduce((a, b) => b.total > a.total ? b : a)
}

export function zone(day: DesignDay, rooms: readonly Room[]) {
  if (!rooms.length) throw new RangeError('empty zone')
  const inputs = structuredClone({ day, rooms })
  const conditions = weather(inputs.day)
  const exposed = inputs.rooms.some(r => r.glazing.some(g => g.area > 0 && g.unshadedFraction > 0))
  if (exposed && day.overcast !== true && conditions.every(h => !h.radiation.dni && !h.radiation.dhi)) {
    throw new RangeError('zero radiation for exposed glazing requires overcast')
  }
  const profiles = inputs.rooms.map(r => profile(r, conditions, inputs.day))
  const hourly = conditions.map(({ hour }) => {
    const parts = profiles.map(p => p.hourly[hour]!.components)
    const component = (key: keyof typeof parts[number]) => sum(parts.map(p => p[key]))
    const components = {
      walls: component('walls'), roofs: component('roofs'), glazing: component('glazing'),
      infiltration: component('infiltration'), ventilation: component('ventilation'),
      people: component('people'), lighting: component('lighting'), equipment: component('equipment')
    }
    return { hour, components, ...sum(Object.values(components)) }
  })
  const assumptions = {
    weather: 'aich-hvac 0.1 README: cosine at 15 solar, fixed humidity ratio capped at saturation',
    sun: 'NOAA fractional year, 15th non-leap, isotropic diffuse, no ground reflection',
    envelope: 'Sol-air with decrement and lag, ASHRAE ch. 18, no longwave correction',
    loads: 'aich-hvac 0.1 README: constant internal gains, positive loads only, no recovery',
    air: 'ASHRAE Fundamentals ch. 1 ideal gas, indoor volume basis, standard atmosphere for elevation'
  }
  return { day: inputs.day, conditions, assumptions, rooms: profiles, hourly, peak: peak(hourly) }
}
