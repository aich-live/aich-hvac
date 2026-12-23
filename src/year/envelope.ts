// Hourly conductance, outside temperature and admitted sunlight of one zone's envelope.
// Paths without optional fields keep one conductance and see outdoor air.
import { range } from '../range.js'
import type { Climate } from './climate.js'
import { transmission } from './glazing.js'
import { hours, list, positive, series, type Exposure, type Zone } from './input.js'

function side() {
  return { ua: new Float64Array(hours), lift: new Float64Array(hours) }
}
type Side = ReturnType<typeof side>

function constant(to: Side, ua: number) {
  for (let i = 0; i < hours; i++) to.ua[i] = to.ua[i]! + ua
}

function ground(to: Side, p: Extract<Exposure, { kind: 'ground' }>, ua: number, sky: Climate) {
  const soil = series(p.temperature, 'temperature', -100)
  constant(to, ua)
  for (let i = 0; i < hours; i++) to.lift[i] = to.lift[i]! + ua * (soil[i]! - sky.weather[i]!.dry)
}

type Lit = Exclude<Exposure, { kind: 'ground' }>

/** The film inside `u` gives way to the hour's own. Sunlight on an opaque face warms its outside temperature. */
function exposed(to: Side, p: Lit, sky: Climate, absorbed: Float64Array) {
  const resistance = range(1 / p.u - 1 / range(p.film!, 'film', positive),
    'resistance inside film', positive, Infinity)
  const { film, outside } = sky.face(p, p.outside!, i => absorbed[i]!)
  for (let i = 0; i < hours; i++) {
    const ua = p.area / (resistance + 1 / film[i]!)
    to.ua[i] = to.ua[i]! + ua
    to.lift[i] = to.lift[i]! + ua * (outside[i]! - sky.weather[i]!.dry)
  }
}

/** The irradiation that glass admits as if it all arrived along the normal. */
function admitted(p: Extract<Lit, { kind: 'glass' }>, sky: Climate) {
  const light = sky.irradiation(p)
  if (!p.incidence) return light
  const through = transmission(p.incidence)
  return light.map((all, i) => {
    const { cosine, watts } = sky.beam(p, i)
    return watts * through.beam(cosine) + Math.max(0, all - watts) * through.diffuse
  })
}

function lit(p: Lit, glass: Side, opaque: Side, solar: Float64Array, sky: Climate) {
  const ua = p.area * p.u
  const shaded = series(p.shaded, 'shaded', 0, 1)
  if (p.kind !== 'glass' && p.kind !== 'opaque') throw new RangeError('envelope kind')
  const to = p.kind === 'glass' ? glass : opaque
  const share = p.kind === 'glass' ? p.area * range(p.shgc, 'shgc', 0, 1)
    : ua * range(p.absorptance, 'absorptance', 0, 1) / range(p.film, 'film', positive)
  const light = p.kind === 'glass' ? admitted(p, sky) : sky.irradiation(p)
  if (p.outside) {
    exposed(to, p, sky, p.kind === 'glass' ? new Float64Array(hours)
      : light.map((all, i) => p.absorptance * (1 - shaded[i]!) * all))
    if (p.kind === 'opaque') return
  } else constant(to, ua)
  for (let i = 0; i < hours; i++) solar[i] = solar[i]! + share * (1 - shaded[i]!) * light[i]!
}

/** `lift` is how far the mean outside temperature of a side lies above outdoor air, weighted by UA. */
export function envelope(z: Zone, sky: Climate) {
  const glass = side()
  const opaque = side()
  const solar = new Float64Array(hours)
  for (const p of list(z.envelope, 'envelope')) {
    const ua = range(p.area, 'area', positive) * range(p.u, 'u')
    if (p.kind === 'ground') ground(opaque, p, ua, sky)
    else lit(p, glass, opaque, solar, sky)
  }
  for (const { ua, lift } of [glass, opaque]) {
    for (let i = 0; i < hours; i++) lift[i] = ua[i]! > 0 ? lift[i]! / ua[i]! : 0
  }
  return { glass, opaque, solar }
}
