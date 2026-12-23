// Shared hourly psychrometrics and solar geometry. Cache irradiance by orientation.
// Seven previous daily means, ASHRAE 55-2010 Addendum c §5.3.2.
import { humidityRatio, pressureAt } from '../air.js'
import { incident, solarHour, sun, type Plane } from '../solar.js'
import { range } from '../range.js'
import { hours, list, monthDays, positive, series, type YearInput, type Zone } from './input.js'

function history(input: YearInput) {
  const means = new Float64Array(365)
  const preceding = new Float64Array(365)
  for (let d = 0; d < 365; d++) {
    let sum = 0
    for (let j = 0; j < 24; j++) sum += input.weather[d * 24 + j]!.dry
    means[d] = sum / 24
    if (d < 7) continue
    let prior = 0
    for (let j = 1; j <= 7; j++) prior += means[d - j]!
    preceding[d] = prior / 7
  }
  return preceding
}

export function climate(input: YearInput) {
  if (input?.weather?.length !== hours) throw new RangeError('weather length')
  if (!input.site) throw new RangeError('site')
  const reflectance = range(input.groundReflectance, 'groundReflectance', 0, 1)
  const site = { pressure: pressureAt(input.site) }
  const ratio = new Float64Array(hours)
  const positions = new Array<ReturnType<typeof sun>>(hours)
  let i = 0
  let month = 0
  for (const days of monthDays) {
    month++
    for (let day = 1; day <= days; day++) {
      for (let h = 0; h < 24; h++, i++) {
        const w = input.weather[i]
        if (!w) throw new RangeError('weather hour ' + i)
        range(w.dni, 'dni')
        range(w.dhi, 'dhi')
        range(w.wind, 'wind')
        ratio[i] = humidityRatio(range(w.dry, 'dry', -100), w.rh, site)
        const time = solarHour(h + 0.5, month, input.longitude, input.utcOffset, day)
        positions[i] = sun(input.latitude, month, time, day)
      }
    }
  }
  const cache = new Map<string, Float64Array>()
  function irradiation(p: Plane) {
    const key = range(p.azimuth, 'azimuth', 0, 360) + '/' + range(p.tilt, 'tilt', 0, 180)
    const prior = cache.get(key)
    if (prior) return prior
    const watts = new Float64Array(hours)
    for (let j = 0; j < hours; j++) {
      const s = positions[j]!
      if (s.up > 0) watts[j] = incident(s, p, input.weather[j]!, reflectance)
    }
    cache.set(key, watts)
    return watts
  }
  return { ratio, irradiation, preceding: history(input), weather: input.weather }
}

export type Climate = ReturnType<typeof climate>

// lift is how far the mean outside temperature of the opaque paths lies above outdoor air, weighted by UA.
export function envelope(z: Zone, sky: Climate) {
  let hw = 0
  let op = 0
  const solar = new Float64Array(hours)
  const lift = new Float64Array(hours)
  for (const p of list(z.envelope, 'envelope')) {
    const ua = range(p.area, 'area', positive) * range(p.u, 'u')
    if (p.kind === 'ground') {
      op += ua
      const soil = series(p.temperature, 'temperature', -100)
      for (let i = 0; i < hours; i++) lift[i] = lift[i]! + ua * (soil[i]! - sky.weather[i]!.dry)
      continue
    }
    const light = sky.irradiation(p)
    let aperture: number
    if (p.kind === 'glass') {
      hw += ua
      aperture = p.area * range(p.shgc, 'shgc', 0, 1)
    } else if (p.kind === 'opaque') {
      op += ua
      aperture = ua * range(p.absorptance, 'absorptance', 0, 1) / range(p.film, 'film', positive)
    } else throw new RangeError('envelope kind')
    aperture *= 1 - range(p.shaded, 'shaded', 0, 1)
    for (let i = 0; i < hours; i++) solar[i] = solar[i]! + aperture * light[i]!
  }
  if (op > 0) for (let i = 0; i < hours; i++) lift[i] = lift[i]! / op
  return { hw, op, solar, lift }
}
