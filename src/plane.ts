// Light on a tilted plane, with the trigonometry of the plane done once for all sun positions.
// ENU projection with isotropic sky diffuse radiation.
import sin from '@stdlib/math-base-special-sin'
import cos from '@stdlib/math-base-special-cos'
import type { Plane, Radiation, sun } from './solar.js'
import { range } from './range.js'

const rad = Math.PI / 180
type Position = ReturnType<typeof sun>

export function projection(plane: Plane) {
  const a = range(plane.azimuth, 'azimuth', 0, 360) * rad
  const t = range(plane.tilt, 'tilt', 0, 180) * rad
  const [sinA, cosA, sinT, cosT] = [sin(a), cos(a), sin(t), cos(t)]
  /** Cosine of the angle between the sun and the normal, or 0 behind the plane. */
  const facing = (s: Position) => Math.max(0, (s.east * sinA + s.north * cosA) * sinT + s.up * cosT)
  return {
    sinT, cosT, facing,
    light(s: Position, radiation: Radiation, groundReflectance: number) {
      const direct = radiation.dni * facing(s)
      const sky = radiation.dhi * (1 + cosT) / 2
      const horizontal = radiation.dhi + radiation.dni * s.up
      const ground = groundReflectance * horizontal * (1 - cosT) / 2
      return s.up > 0 ? direct + sky + ground : 0
    }
  }
}
export type Projection = ReturnType<typeof projection>
