// Outside surfaces: DOE-2 convection by wind and temperature, longwave exchange with sky and air.
// EnergyPlus 26.2 Engineering Reference §3.5.2, §3.5.5.2, §3.5.5.4 and §5.1. See YEAR.md for the limits.
import cos from '@stdlib/math-base-special-cos'
import ln from '@stdlib/math-base-special-ln'
import pow from '@stdlib/math-base-special-pow'
import { air } from '../air.js'
import type { Plane } from '../solar.js'
import { range } from '../range.js'
import { hours, positive, reading, type WeatherHour } from './input.js'
import { cubeRoot } from './root.js'

/** What an outside face meets. See YEAR.md for the values. */
export interface Outside {
  roughness: number
  emittance: number
  wind: number
  sky: number
}
/** What the weather brings to every face. */
export interface Forcing {
  sky: Float64Array
  windward: Float64Array
  leeward: Float64Array
}

const boltzmann = 5.6697e-8
const kelvin = 273.15
const rad = Math.PI / 180

/** Above any sky, W/m²: a blackbody at 90 °C. EPW files write 9999 for missing. */
const warmest = 1000

/** Longwave from the sky, W/m²: measured, or Clark and Allen's estimate with Walton's cloud factor. */
function longwave(w: WeatherHour, hour: number, pressure: number) {
  if (w.longwave !== undefined) return reading(w.longwave, 'longwave', hour, positive, warmest)
  if (w.cloud === undefined) throw new RangeError('longwave or cloud in weather hour ' + hour)
  const n = 10 * reading(w.cloud, 'cloud', hour, 0, 1)
  const { dewPoint } = air(w.dry, w.rh, { pressure })
  if (dewPoint === null) throw new RangeError('rh too low to estimate longwave in weather hour ' + hour)
  const clear = 0.787 + 0.764 * ln((dewPoint + kelvin) / 273)
  const t = w.dry + kelvin
  return clear * (1 + n * (0.0224 + n * (0.00028 * n - 0.0035))) * boltzmann * t * t * t * t
}

export function skyTemperatures(weather: readonly WeatherHour[], pressure: number) {
  return Float64Array.from(weather, (w, i) => Math.sqrt(Math.sqrt(longwave(w, i, pressure) / boltzmann)) - kelvin)
}

const windward = 0.89
const leeward = 0.617
/** Forced convection on very smooth surfaces in the wind of the weather, MoWiTT windward and leeward. */
export function forced(weather: readonly WeatherHour[]) {
  return {
    windward: Float64Array.from(weather, w => 3.26 * pow(w.wind, windward)),
    leeward: Float64Array.from(weather, w => 3.55 * pow(w.wind, leeward))
  }
}

/** Natural convection for a surface `warmer` K above the air, by its tilt. */
function natural(warmer: number, tilt: number) {
  const strength = cubeRoot(Math.abs(warmer))
  if (Math.abs(tilt) < 1e-9) return 1.31 * strength
  return warmer * tilt > 0 ? 9.482 * strength / (7.283 - Math.abs(tilt))
    : 1.81 * strength / (1.382 + Math.abs(tilt))
}

/** Cosine of 80°. From 80° to 100° between wind and face the film goes from windward to leeward. */
const edge = cos(80 * rad)

function blown(w: WeatherHour, hour: number, plane: Plane, tilt: number, to: number, away: number) {
  if (Math.abs(tilt) > 1 - 1e-9) return to
  if (w.windFrom === undefined) return (to + away) / 2
  const facing = cos((reading(w.windFrom, 'windFrom', hour, 0, 360) - plane.azimuth) * rad)
  if (facing >= edge) return to
  if (facing <= -edge) return away
  return (to + away) / 2 + (to - away) * facing / (2 * edge)
}

/**
 * Film and the outside temperature it refers to. The surface temperature inside the film is the one that a face
 * with no heat from indoors would take, which is also that outside temperature.
 */
export function outsideFace(plane: Plane, face: Outside, weather: readonly WeatherHour[], forcing: Forcing,
  absorbed: (hour: number) => number) {
  const wind = range(face.wind, 'outside wind')
  // (factor × wind)ᵃ = factorᵃ × windᵃ, so the powers of the weather's wind serve every face.
  const [to, away] = [pow(wind, windward), pow(wind, leeward)]
  const tilt = cos(plane.tilt * rad)
  const half = (1 + tilt) / 2
  const seen = half * Math.sqrt(half) * range(face.sky, 'outside sky', 0, 1)
  const radiant = boltzmann * range(face.emittance, 'emittance', positive, 1)
  const roughness = range(face.roughness, 'roughness', 1)
  const film = new Float64Array(hours)
  const outside = new Float64Array(hours)
  let above = 0
  for (let i = 0; i < hours; i++) {
    const w = weather[i]!
    const stirred = blown(w, i, plane, tilt, to * forcing.windward[i]!, away * forcing.leeward[i]!)
    const air = w.dry + kelvin
    const sky = forcing.sky[i]! + kelvin
    const heat = absorbed(i)
    let h = 0
    for (let pass = 0; ; pass++) {
      if (pass === 100) throw new RangeError('outside surface convergence')
      const still = natural(above, tilt)
      const t = air + above
      const toSky = radiant * seen * (t * t + sky * sky) * (t + sky)
      const toAir = radiant * (1 - seen) * (t * t + air * air) * (t + air)
      h = still + roughness * (Math.sqrt(still * still + stirred * stirred) - still) + toSky + toAir
      const next = h > 0 ? (heat + toSky * (sky - air)) / h : 0
      const change = Math.abs(next - above)
      above = next
      if (change < 0.01) break
    }
    film[i] = range(h, 'outside film', positive)
    outside[i] = w.dry + above
  }
  return { film, outside }
}
