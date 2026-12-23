// NOAA fractional year and declination in local apparent solar time.
// The light on a tilted plane is in plane.ts.
import sin from '@stdlib/math-base-special-sin'
import cos from '@stdlib/math-base-special-cos'
import { projection } from './plane.js'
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

/** Fractional year in radians, NOAA. */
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
  const [sinLat, cosLat, sinD, cosD, cosH] = [sin(lat), cos(lat), sin(d), cos(d), cos(h)]
  return {
    east: -cosD * sin(h),
    north: cosLat * sinD - sinLat * cosD * cosH,
    up: sinLat * sinD + cosLat * cosD * cosH
  }
}

export function incident(s: ReturnType<typeof sun>, plane: Plane, radiation: Radiation, groundReflectance = 0) {
  checkRadiation(s.up, radiation)
  return projection(plane).light(s, radiation, range(groundReflectance, 'groundReflectance', 0, 1))
}
