// NOAA fractional year and declination in local apparent solar time.
// ENU projection onto a tilted plane with isotropic sky diffuse radiation.
import sin from '@stdlib/math-base-special-sin'
import cos from '@stdlib/math-base-special-cos'
import { range } from './range.js'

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

function fractionalYear(month: number, hour: number, day: number) {
  const start = starts[month - 1]
  if (start === undefined) throw new RangeError('month')
  if (!Number.isInteger(day) || day < 1 || day > (starts[month] ?? 365) - start) {
    throw new RangeError('day')
  }
  return 2 * Math.PI / 365 * (start + day - 1 + (hour - 12) / 24)
}

export function solarHour(clockHour: number, month: number, longitude: number, utcOffset: number, day = 15) {
  const g = fractionalYear(month, range(clockHour, 'clockHour', 0, 24), day)
  const minutes = 229.18 * (0.000075 + 0.001868 * cos(g) - 0.032077 * sin(g)
    - 0.014615 * cos(2 * g) - 0.040849 * sin(2 * g))
  const correction = minutes + 4 * range(longitude, 'longitude', -180, 180)
    - 60 * range(utcOffset, 'utcOffset', -12, 14)
  return (clockHour + correction / 60 + 48) % 24
}

export function checkRadiation(up: number, radiation: Radiation) {
  const beam = range(radiation.dni, 'dni')
  const diffuse = range(radiation.dhi, 'dhi')
  if (up < 0 && (beam > 0 || diffuse > 0)) throw new RangeError('radiation below horizon')
}

export function sun(latitude: number, month: number, hour: number, day = 15) {
  const h = (range(hour, 'hour', 0, 24) - 12) * 15 * rad
  const lat = range(latitude, 'latitude', -90, 90) * rad
  const g = fractionalYear(month, hour, day)
  const d = 0.006918 - 0.399912 * cos(g) + 0.070257 * sin(g)
    - 0.006758 * cos(2 * g) + 0.000907 * sin(2 * g) - 0.002697 * cos(3 * g) + 0.00148 * sin(3 * g)
  return {
    east: -cos(d) * sin(h),
    north: cos(lat) * sin(d) - sin(lat) * cos(d) * cos(h),
    up: sin(lat) * sin(d) + cos(lat) * cos(d) * cos(h)
  }
}

export function incident(s: ReturnType<typeof sun>, plane: Plane, radiation: Radiation, groundReflectance = 0) {
  checkRadiation(s.up, radiation)
  const a = range(plane.azimuth, 'azimuth', 0, 360) * rad
  const t = range(plane.tilt, 'tilt', 0, 180) * rad
  const beam = (s.east * sin(a) + s.north * cos(a)) * sin(t) + s.up * cos(t)
  const direct = radiation.dni * Math.max(0, beam)
  const sky = radiation.dhi * (1 + cos(t)) / 2
  const horizontal = radiation.dhi + radiation.dni * s.up
  const ground = range(groundReflectance, 'groundReflectance', 0, 1) * horizontal * (1 - cos(t)) / 2
  return s.up > 0 ? direct + sky + ground : 0
}
