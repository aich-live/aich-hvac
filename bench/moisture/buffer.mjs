// Humidity of the room air from the hours of `year`, with moisture stored in the air and in faces of two layers.
// The balance follows Woods and Winkler, NREL/JA-5500-68907, equations 1 to 12. A trial, no part of the library.
import { saturationPressure } from 'aich-hvac'

const gas = 461.52
const steps = 6
const seconds = 3600 / steps
/** Film of the circuit of `year`, W/(m² K), and the heat that a m³ of air holds, J/(m³ K). */
const film = 2.5
const airHeat = 1200
const vapourHeat = t => 2501000 + 1860 * t

/** m³/s from the air to the first layer, and from the first to the second, for a face at one temperature. */
function layers({ area, permeability, permeance = 0, first, second }, kelvin) {
  const across = depth => depth / (2 * gas * kelvin * permeability)
  const coat = permeance ? 1 / (permeance * gas * kelvin) : 0
  return { into: area / (airHeat / film + coat + across(first)), deeper: area / (across(first) + across(second)) }
}

function face(buffer, start) {
  return { ...buffer, near: start, far: start, into: 0, fromNear: 0, fromFar: 0, fromAir: 0, keep: 0, share: 0,
    saturated: 0 }
}

/** The implicit step of both layers as a line in the vapour density of the air. `near` and `far` are relative
 * humidities, `saturated` the vapour density that both have at 1. */
function prepare(f, saturated, kelvin) {
  const { into, deeper } = layers(f, kelvin)
  const hold = (state, depth) => f.slope(state) * depth * f.area / seconds
  const [first, second] = [hold(f.near, f.first), hold(f.far, f.second)]
  // second (far' - far) = deeper s (near' - far')
  // first (near' - near) = into (air - s near') - deeper s (near' - far')
  const g = deeper * saturated
  const share = g / (second + g)
  const total = first + into * saturated + g * (1 - share)
  f.into = into
  f.fromNear = first / total
  f.fromFar = share * second / total
  f.fromAir = into / total
  f.keep = second / (second + g)
  f.share = share
  f.saturated = saturated
}

/** One step of the room. Returns kg/s that the unit takes out. */
function step(room, flow, outside, gain, cap, most) {
  let out = room.mass / seconds + flow
  let into = room.mass / seconds * room.w + flow * outside + gain
  for (const f of room.faces) {
    const held = f.fromNear * f.near + f.fromFar * f.far
    out += f.into * (1 - f.saturated * f.fromAir) * room.density
    into += f.into * f.saturated * held
  }
  const free = into / out
  room.w = Math.min(free, cap, most)
  for (const f of room.faces) {
    f.near = f.fromNear * f.near + f.fromFar * f.far + f.fromAir * room.w * room.density
    f.far = f.keep * f.far + f.share * f.near
  }
  return room.w < free && cap <= most ? out * (free - room.w) : 0
}

function ratioAt(share, t, pressure) {
  const vapour = share * saturationPressure(t)
  return 0.621945 * vapour / (pressure - vapour)
}

/** `zone` is a result of `year`. `flow` holds dry kg/s by the hour, `cools` says when a unit runs. Latent heat in W,
 * humidity ratio and relative humidity by the hour. */
export function humidity(zone, { volume, buffers, flow, outside, gain, cools, cap, pressure, start }) {
  const size = zone.air.length
  const result = { latent: new Float64Array(size), ratio: new Float64Array(size), relative: new Float64Array(size) }
  const room = { w: ratioAt(start, zone.air[0], pressure), mass: 0, density: 0,
    faces: buffers.map(b => face(b, start)) }
  for (let i = 0; i < size; i++) {
    const t = zone.air[i]
    const surface = (zone.operative[i] - 0.3 * t) / 0.7
    const saturated = saturationPressure(surface) / (gas * (surface + 273.15))
    room.density = pressure / (287.042 * (t + 273.15) * (1 + 1.607858 * room.w))
    room.mass = room.density * volume
    for (const f of room.faces) prepare(f, saturated, surface + 273.15)
    const most = ratioAt(1, t, pressure)
    const limit = cools(i % 24) ? cap : Infinity
    let taken = 0
    let mean = 0
    for (let k = 0; k < steps; k++) {
      taken += step(room, flow[i] + zone.windowKgPerS[i], outside[i], gain / vapourHeat(t), limit, most)
      mean += room.w
    }
    result.latent[i] = taken / steps * vapourHeat(t)
    result.ratio[i] = mean / steps
    result.relative[i] = result.ratio[i] * pressure / (0.621945 + result.ratio[i]) / saturationPressure(t)
  }
  return result
}
