// Shared hourly psychrometrics and solar geometry. Cache irradiance by orientation.
// Seven previous daily means, ASHRAE 55-2010 Addendum c §5.3.2.
import { humidityRatio, pressureAt } from '../air.js'
import { projection, type Projection } from '../plane.js'
import { solarHour, sun, type Plane } from '../solar.js'
import { range } from '../range.js'
import { hours, monthDays, reading, type YearInput } from './input.js'
import { brightening, skyShare } from './sky.js'
import { forced, outsideFace, skyTemperatures, type Outside } from './outside.js'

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

/** Outside films and temperatures. The wind and sky terms are shared by every path that needs them. */
function faces(weather: YearInput['weather'], pressure: number) {
  let sky: Float64Array | undefined
  const winds = new Map<number, ReturnType<typeof forced>>()
  return (plane: Plane, outside: Outside, absorbed: (hour: number) => number) => {
    sky ??= skyTemperatures(weather, pressure)
    const wind = winds.get(outside.wind) ?? forced(weather, outside.wind)
    winds.set(outside.wind, wind)
    return outsideFace(plane, outside, weather, { sky, ...wind }, absorbed)
  }
}

/** Above any sunlight, W/m²: outside the atmosphere it stays below 1420. EPW files write 9999 for missing. */
const brightest = 2000

type Position = ReturnType<typeof sun>

/** Irradiance on a plane with the sky's diffuse light spread as the input asks. */
function irradiance(input: YearInput, positions: readonly Position[], reflectance: number) {
  if (input.skyLight === undefined || input.skyLight === 'even') {
    return (p: Projection, i: number) => p.light(positions[i]!, input.weather[i]!, reflectance)
  }
  if (input.skyLight !== 'perez') throw new RangeError('skyLight')
  const bright = input.weather.map((w, i) =>
    w.dhi > 0 && positions[i]!.up > 0 ? brightening(positions[i]!.up, w) : undefined)
  return (p: Projection, i: number) => {
    const s = positions[i]!
    const w = input.weather[i]!
    const sky = bright[i] ? w.dhi * (skyShare(s, p, bright[i]) - (1 + p.cosT) / 2) : 0
    return p.light(s, w, reflectance) + sky
  }
}

export function climate(input: YearInput) {
  if (input?.weather?.length !== hours) throw new RangeError('weather length')
  if (!input.site) throw new RangeError('site')
  const reflectance = range(input.groundReflectance, 'groundReflectance', 0, 1)
  const site = { pressure: pressureAt(input.site) }
  const ratio = new Float64Array(hours)
  const positions = new Array<Position>(hours)
  let i = 0
  let month = 0
  for (const days of monthDays) {
    month++
    for (let day = 1; day <= days; day++) {
      for (let h = 0; h < 24; h++, i++) {
        const w = input.weather[i]
        if (!w) throw new RangeError('weather hour ' + i)
        reading(w.dni, 'dni', i, 0, brightest)
        reading(w.dhi, 'dhi', i, 0, brightest)
        reading(w.wind, 'wind', i)
        ratio[i] = humidityRatio(reading(w.dry, 'dry', i, -100), reading(w.rh, 'rh', i, 0, 1), site)
        const time = solarHour(h + 0.5, month, input.longitude, input.utcOffset, day)
        positions[i] = sun(input.latitude, month, time, day)
      }
    }
  }
  const cache = new Map<string, Float64Array>()
  const light = irradiance(input, positions, reflectance)
  function irradiation(p: Plane) {
    const key = range(p.azimuth, 'azimuth', 0, 360) + '/' + range(p.tilt, 'tilt', 0, 180)
    const prior = cache.get(key)
    if (prior) return prior
    const plane = projection(p)
    const watts = new Float64Array(hours)
    for (let j = 0; j < hours; j++) {
      if (positions[j]!.up > 0) watts[j] = light(plane, j)
    }
    cache.set(key, watts)
    return watts
  }
  /** The part of the irradiation that comes straight from the sun, and the cosine of its angle. */
  function beam(p: Projection, i: number) {
    const s = positions[i]!
    const cosine = s.up > 0 ? p.facing(s) : 0
    return { cosine, watts: cosine * input.weather[i]!.dni }
  }
  return { ratio, irradiation, beam, face: faces(input.weather, site.pressure),
    preceding: history(input), weather: input.weather }
}

export type Climate = ReturnType<typeof climate>
