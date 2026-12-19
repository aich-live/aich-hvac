// Ideal moist air, SI units. ASHRAE Fundamentals, ch. 1.
// Saturation is evaluated over ice below the triple point.
import exp from '@stdlib/math-base-special-exp'
import ln from '@stdlib/math-base-special-ln'
import pow from '@stdlib/math-base-special-pow'

export type Site = { pressure: number, altitude?: never } | { altitude: number, pressure?: never }

export function range(x: number, name: string, low = 0, high = Infinity) {
  if (!Number.isFinite(x) || x < low || x > high) throw new RangeError(name)
  return x
}

export function pressureAt(site: Site) {
  if (site.altitude !== undefined) {
    if (site.pressure !== undefined) throw new RangeError('choose altitude or pressure')
    return 101325 * pow(1 - 2.25577e-5 * range(site.altitude, 'altitude', -500, 10000), 5.2559)
  }
  return range(site.pressure, 'pressure', 25000, 110000)
}

export function saturationPressure(c: number) {
  const t = range(c, 'temperature', -100, 200) + 273.15
  if (c < 0.01) {
    return exp(-5674.5359 / t + 6.3925247 + t * (-0.009677843 + t * (6.2215701e-7
      + t * (2.0747825e-9 - t * 9.484024e-13))) + 4.1635019 * ln(t))
  }
  return exp(-5800.2206 / t + 1.3914993 + t * (-0.048640239 + t * (4.1764768e-5
    - t * 1.4452093e-8)) + 6.5459673 * ln(t))
}

function ratio(vapor: number, p: number) {
  if (vapor >= p) throw new RangeError('at or above boiling')
  return 0.621945 * vapor / (p - vapor)
}

export function humidityRatio(dry: number, rh: number, site: Site) {
  return ratio(saturationPressure(dry) * range(rh, 'rh', 0, 1), pressureAt(site))
}

export function enthalpy(dry: number, w: number) {
  return 1.006 * range(dry, 'dry', -100, 200) + range(w, 'humidity ratio') * (2501 + 1.86 * dry)
}

function bulbRatio(dry: number, wet: number, p: number) {
  const ws = ratio(saturationPressure(wet), p)
  const heat = wet >= 0 ? 2501 : 2830
  const cp = wet >= 0 ? 4.186 : 2.1
  return ((heat + (1.86 - cp) * wet) * ws - 1.006 * (dry - wet)) / (heat + 1.86 * dry - cp * wet)
}

export function fromWetBulb(dry: number, wet: number, site: Site) {
  range(dry, 'dry', -50, 60)
  range(wet, 'wet', -100, dry)
  const p = pressureAt(site)
  const w = range(bulbRatio(dry, wet, p), 'impossible wet bulb')
  return air(dry, Math.min(1, p * w / (0.621945 + w) / saturationPressure(dry)), site)
}

function invert(low: number, high: number, above: (c: number) => boolean) {
  for (let i = 0; i < 48; i++) {
    const mid = (low + high) / 2
    if (above(mid)) high = mid
    else low = mid
  }
  return (low + high) / 2
}

export function air(dry: number, rh: number, site: Site) {
  range(dry, 'dry', -50, 60)
  const pressure = pressureAt(site)
  const w = humidityRatio(dry, rh, site)
  const vapor = saturationPressure(dry) * rh
  const dewPoint = vapor < saturationPressure(-100) ? null
    : invert(-100, dry, t => saturationPressure(t) >= vapor)
  const wetBulb = invert(dewPoint ?? -100, dry, t => bulbRatio(dry, t, pressure) >= w)
  const dryDensity = pressure / (287.042 * (dry + 273.15) * (1 + 1.607858 * w))
  return { dry, rh, pressure, humidityRatio: w, enthalpy: enthalpy(dry, w),
    dewPoint, wetBulb, dryDensity, density: dryDensity * (1 + w) }
}
