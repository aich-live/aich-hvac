// NOAA fractional year and declination in local apparent solar time.
// ENU projection onto a tilted plane with isotropic sky diffuse radiation.
import sin from '@stdlib/math-base-special-sin'
import cos from '@stdlib/math-base-special-cos'
import { range } from './air.js'

export interface Plane {
  area: number
  azimuth: number
  tilt: number
}

export interface Radiation {
  dni: number
  dhi: number
}

const rad = Math.PI / 180
const starts = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]

export function sun(latitude: number, month: number, hour: number) {
  const start = starts[month - 1]
  if (start === undefined) throw new RangeError('month')
  const h = (range(hour, 'hour', 0, 24) - 12) * 15 * rad
  const lat = range(latitude, 'latitude', -90, 90) * rad
  const g = 2 * Math.PI / 365 * (start + 14 + (hour - 12) / 24)
  const d = 0.006918 - 0.399912 * cos(g) + 0.070257 * sin(g)
    - 0.006758 * cos(2 * g) + 0.000907 * sin(2 * g) - 0.002697 * cos(3 * g) + 0.00148 * sin(3 * g)
  return {
    east: -cos(d) * sin(h),
    north: cos(lat) * sin(d) - sin(lat) * cos(d) * cos(h),
    up: sin(lat) * sin(d) + cos(lat) * cos(d) * cos(h)
  }
}

export function incident(s: ReturnType<typeof sun>, plane: Plane, radiation: Radiation) {
  const a = range(plane.azimuth, 'azimuth', 0, 360) * rad
  const t = range(plane.tilt, 'tilt', 0, 180) * rad
  const beam = (s.east * sin(a) + s.north * cos(a)) * sin(t) + s.up * cos(t)
  const direct = range(radiation.dni, 'dni') * Math.max(0, beam)
  const sky = range(radiation.dhi, 'dhi') * (1 + cos(t)) / 2
  return s.up > 0 ? direct + sky : 0
}
