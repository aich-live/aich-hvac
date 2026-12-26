// The circuit of `year` with one store for each layer of each face in place of one for the zone, to find what the
// single store changes. Films, gains, sunlight, air change and outside faces are those of `year`. The surface node
// of the circuit is split into air and radiant temperature: 2.5 and 6.6 W/(m² K) at every face give its 3.45 and 9.1.
// Steps of ten minutes, implicit. Options: `reach` lumps each face's store to that depth in metres, `airHeat` counts
// the heat of the room's air, `tarp` lets convection follow the temperature difference of each face.
import { climate } from '../../dist/year/climate.js'
import { envelope } from '../../dist/year/envelope.js'
import { facesOf } from './chains.mjs'

const steps = 6
const dt = 3600 / steps
const radiant = 6.6
const constant = 2.5

/** Natural convection at a face `warmer` K above the air: TARP, EnergyPlus Engineering Reference, "Inside Heat Balance". */
function natural(warmer, looks) {
  const cube = Math.cbrt(Math.abs(warmer))
  if (looks === 0) return Math.max(0.1, 1.31 * cube)
  return Math.max(0.1, warmer * looks > 0 ? 9.482 / 6.283 * cube : 1.81 / 2.382 * cube)
}

/** What lies outside a face by the hour: conductance per m² beyond its layers, and the temperature there. */
function beyond(face, sky) {
  const { glass, opaque, solar } = envelope({ envelope: [{ ...face.path }] }, sky)
  const side = face.path.kind === 'glass' ? glass : opaque
  const { area, u, film } = face.path
  const temperature = side.lift.map((lift, i) => sky.weather[i].dry + lift)
  if (face.path.kind === 'glass') return { ua: side.ua.map(ua => 1 / (area / ua - 1 / 9.1)), temperature, solar }
  const outside = face.path.kind === 'ground' ? 1 / u - 1 / 8.29 - face.inside : 0
  const ua = side.ua.map(each => outside ? 1 / outside : 1 / (area / each - 1 / u + 1 / film))
  return { ua, temperature, solar }
}

/** One side of a face, as its room meets it. The nodes of `inner` faces are shared and run the other way. */
function sideOf(face, room, looks, at) {
  const nodes = face.heat ?? [0]
  return { face, room, looks, at, area: face.area, film: constant, surface: 20, pull: 0, stiff: 0,
    order: at ? nodes.map((_, i) => nodes.length - 1 - i) : nodes.map((_, i) => i) }
}

/** Eliminates the nodes behind a surface. Leaves surface = (pull + film × air + radiant × mean radiant) / stiff. */
function condense(side, hour) {
  const { face, order } = side
  const glass = !face.heat
  let conductance = 0
  let temperature = 0
  if (face.outer) [conductance, temperature] = [face.outer.ua[hour], face.outer.temperature[hour]]
  else {
    const other = face.sides[1 - side.at]
    conductance = other.film + radiant
    temperature = (other.film * other.zone.t + radiant * other.zone.r + other.gain) / conductance
  }
  if (glass) {
    side.pull = side.gain + conductance * temperature
    side.stiff = conductance + side.film + radiant
    return
  }
  let pull = conductance * temperature
  let stiff = conductance
  for (let k = order.length - 1; k >= 0; k--) {
    const node = order[k]
    const heat = face.heat[node] / dt
    pull += heat * face.t[node]
    stiff += heat
    if (k === 0) break
    const ua = face.ua[Math.min(node, order[k - 1])]
    face.solved[2 * node] = pull / (stiff + ua)
    face.solved[2 * node + 1] = ua / (stiff + ua)
    pull = ua * face.solved[2 * node]
    stiff = ua * (1 - face.solved[2 * node + 1])
  }
  side.pull = pull + side.gain
  side.stiff = stiff + side.film + radiant
}

/** The room's air and radiant temperature with the heat that holds its set points. */
function balance(zone, sides) {
  let [rr, rt, r0, tt, t0] = [0, 0, 0, zone.vent + zone.heat, zone.vent * zone.outdoors + zone.heat * zone.before + zone.gain]
  for (const s of sides) {
    const [f, a] = [s.film, s.area]
    rr += radiant * a * (1 - radiant / s.stiff)
    rt += radiant * a * f / s.stiff
    r0 += radiant * a * s.pull / s.stiff
    tt += f * a * (1 - f / s.stiff)
    t0 += f * a * s.pull / s.stiff
  }
  const free = (t0 + rt * r0 / rr) / (tt - rt * rt / rr)
  const t = Math.min(zone.high, Math.max(zone.low, free))
  const r = (r0 + rt * t) / rr
  const moved = Math.max(Math.abs(t - zone.t), Math.abs(r - zone.r))
  zone.r = r
  zone.t = t
  zone.need = tt * t - rt * zone.r - t0
  return moved
}

function store(side) {
  const { face, order } = side
  if (!face.heat) return
  face.t[order[0]] = side.surface
  for (let k = 1; k < order.length; k++) {
    const node = order[k]
    face.t[node] = face.solved[2 * node] + face.solved[2 * node + 1] * face.t[order[k - 1]]
  }
}

function build(one, input, { reach, airHeat }) {
  const sky = climate(input)
  const { outer, inner, volumes } = facesOf(one, input, reach)
  const zones = input.zones.map((z, i) => ({ z, t: 20, r: 20, need: 0, before: 20, sides: [],
    heat: airHeat ? volumes[i] * 1.2 * 1006 / dt : 0, solar: new Float64Array(8760) }))
  for (const face of outer) {
    face.outer = beyond(face, sky)
    const { solar } = zones[face.room]
    face.outer.solar.forEach((watts, i) => { solar[i] += watts })
    zones[face.room].sides.push(sideOf(face, face.room, face.looks, 0))
  }
  for (const face of inner) {
    face.sides = face.rooms.map((room, at) => sideOf(face, room, face.looks[at], at))
    face.sides.forEach(side => zones[side.room].sides.push(side))
  }
  for (const face of [...outer, ...inner]) {
    if (!face.heat) continue
    face.t = new Float64Array(face.heat.length).fill(20)
    face.solved = new Float64Array(2 * face.heat.length)
  }
  for (const zone of zones) {
    zone.area = zone.sides.reduce((sum, side) => sum + side.area, 0)
    for (const side of zone.sides) side.zone = zone
  }
  return { sky, zones }
}

function hourly(zone, sky, i) {
  const { z } = zone
  const [w, h, cool] = [sky.weather[i], i % 24, z.control.cool]
  const flow = typeof z.dryKgPerS === 'number' ? z.dryKgPerS : z.dryKgPerS[i]
  zone.vent = flow * (1006 + 1860 * sky.ratio[i])
  zone.outdoors = w.dry
  zone.gain = z.sensible / 2
  zone.low = z.control.heat
  zone.high = (Array.isArray(cool) ? cool[h] : cool) ?? Infinity
  for (const side of zone.sides) side.gain = (zone.gain + zone.solar[i]) / zone.area
}

function step(zones, hour, tarp) {
  for (let pass = 0; pass < 200; pass++) {
    let moved = 0
    for (const zone of zones) {
      for (const side of zone.sides) condense(side, hour)
      moved = Math.max(moved, balance(zone, zone.sides))
      for (const side of zone.sides) {
        side.surface = (side.pull + side.film * zone.t + radiant * zone.r) / side.stiff
        if (tarp) side.film = (side.film + natural(side.surface - zone.t, side.looks)) / 2
      }
    }
    if (moved < 1e-4 && pass > (tarp ? 3 : 0)) break
    if (pass === 199) throw new Error('no convergence')
  }
  // A shared face is stored once, from its first room, with both surfaces solved.
  for (const zone of zones) for (const side of zone.sides) if (side.at === 0) { condense(side, hour); store(side) }
}

/** Sensible heat by the hour and room in W, heating positive, as `year` returns it, and the air temperature. */
export function resolved(one, input, options = {}) {
  const { sky, zones } = build(one, input, options)
  const result = zones.map(() => ({ sensible: new Float64Array(8760), air: new Float64Array(8760) }))
  for (let i = 0; i < 8760; i++) {
    for (const zone of zones) hourly(zone, sky, i)
    for (let k = 0; k < steps; k++) {
      for (const zone of zones) zone.before = zone.t
      step(zones, i, options.tarp)
      zones.forEach((zone, at) => {
        result[at].sensible[i] += (zone.t === zone.low || zone.t === zone.high ? zone.need : 0) / steps
        result[at].air[i] += zone.t / steps
      })
    }
  }
  return result
}
