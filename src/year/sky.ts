// Scattered sunlight from a sky that is brighter around the sun and along the horizon.
// Perez et al., Solar Energy 44 (1990) 271–289, as EnergyPlus 26.2 Engineering Reference §5.3.1 states it.
import cos from '@stdlib/math-base-special-cos'
import pow from '@stdlib/math-base-special-pow'
import sin from '@stdlib/math-base-special-sin'
import { incident, type Plane, type Radiation, type sun } from '../solar.js'

const rad = Math.PI / 180
/** Mean extraterrestrial irradiance that the reference sets for the brightness, W/m². */
const extraterrestrial = 1353

/** Upper ends of the clearness ranges of table 5.3. The eighth range has none. */
export const clearness = [1.065, 1.23, 1.5, 1.95, 2.8, 4.5, 6.2]
/** Rows F11, F12, F13, F21, F22 and F23 of table 5.3. */
export const factors = [
  [-0.0083117, 0.1299457, 0.3296958, 0.5682053, 0.8730280, 1.1326077, 1.0601591, 0.6777470],
  [0.5877285, 0.6825954, 0.4868735, 0.1874525, -0.3920403, -1.2367284, -1.5999137, -0.3272588],
  [-0.0620636, -0.1513752, -0.2210958, -0.2951290, -0.3616149, -0.4118494, -0.3589221, -0.2504286],
  [-0.0596012, -0.0189325, 0.0554140, 0.1088631, 0.2255647, 0.2877813, 0.2642124, 0.1561313],
  [0.0721249, 0.0659650, -0.0639588, -0.1519229, -0.4620442, -0.8230357, -1.1272340, -1.3765031],
  [-0.0220216, -0.0288748, -0.0260542, -0.0139754, 0.0012448, 0.0558651, 0.1310694, 0.2506212]
] as const

/** Angle in radians between the sun and the vertical, from its cosine. */
function zenith(up: number) {
  let low = 0
  let high = Math.PI / 2
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2
    if (cos(middle) > up) low = middle
    else high = middle
  }
  return (low + high) / 2
}

/** Shares of the diffuse light around the sun and at the horizon, equations 5.18 to 5.20. */
export function brightening(up: number, { dni, dhi }: Radiation) {
  const z = zenith(up)
  const bend = 1.041 * z * z * z
  const clear = ((dhi + dni) / dhi + bend) / (1 + bend)
  const found = clearness.findIndex(end => clear < end)
  const bin = found < 0 ? clearness.length : found
  // Relative air mass, equation 5.7, with the sun's height in degrees.
  const mass = 1 / (up + 0.50572 * pow(6.07995 + 90 - z / rad, -1.6364))
  const bright = dhi * mass / extraterrestrial
  const sum = (row: number) =>
    factors[row]![bin]! + factors[row + 1]![bin]! * bright + factors[row + 2]![bin]! * z
  return { around: Math.max(0, sum(0)), horizon: sum(3) }
}

/** Diffuse light from the sky on a tilted plane as a share of that on level ground, equations 5.16 and 5.17. */
export function skyShare(s: ReturnType<typeof sun>, plane: Plane, light: ReturnType<typeof brightening>) {
  const facing = incident(s, plane, { dni: 1, dhi: 0 })
  const tilt = plane.tilt * rad
  const dome = (1 - light.around) * (1 + cos(tilt)) / 2
  return Math.max(0, dome + light.around * facing / Math.max(0.087, s.up) + light.horizon * sin(tilt))
}
