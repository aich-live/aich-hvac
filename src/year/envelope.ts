// Hourly conductance, outside temperature and admitted sunlight of one zone's envelope.
// Paths without optional fields keep one conductance and see outdoor air.
import { projection } from '../plane.js'
import { range } from '../range.js'
import type { Climate } from './climate.js'
import { transmission } from './glazing.js'
import { hours, list, positive, series, type Exposure, type Series, type Zone } from './input.js'

/** Sums over the paths of one side. The arrays exist only where a path needs them. */
interface Side {
  steady: number
  varying?: Float64Array
  heat?: Float64Array
}
/** Zero in every hour, shared by all zones and never written. */
const none = new Float64Array(hours)

/** `lift` is how far the mean outside temperature lies above outdoor air, weighted by UA. */
function total({ steady, varying, heat }: Side) {
  const ua = varying ? varying.map(value => value + steady) : new Float64Array(hours).fill(steady)
  const lift = heat ? heat.map((value, i) => ua[i]! > 0 ? value / ua[i]! : 0) : none
  return { ua, lift, varies: varying !== undefined }
}

function ground(to: Side, p: Extract<Exposure, { kind: 'ground' }>, ua: number, sky: Climate) {
  const soil = series(p.temperature, 'temperature', -100)
  to.steady += ua
  const heat = to.heat ??= new Float64Array(hours)
  for (let i = 0; i < hours; i++) heat[i] = heat[i]! + ua * (soil[i]! - sky.weather[i]!.dry)
}

type Lit = Exclude<Exposure, { kind: 'ground' }>

/** The film inside `u` gives way to the hour's own. Sunlight warms the outside temperature. */
function exposed(to: Side, p: Lit, sky: Climate, absorbed: Float64Array) {
  const resistance = range(1 / p.u - 1 / range(p.film!, 'film', positive),
    'resistance inside film', positive, Infinity)
  const { film, outside } = sky.face(p, p.outside!, i => absorbed[i]!)
  const varying = to.varying ??= new Float64Array(hours)
  const heat = to.heat ??= new Float64Array(hours)
  for (let i = 0; i < hours; i++) {
    const ua = p.area / (resistance + 1 / film[i]!)
    varying[i] = varying[i]! + ua
    heat[i] = heat[i]! + ua * (outside[i]! - sky.weather[i]!.dry)
  }
}

/** The irradiation that glass admits as if it all arrived along the normal. */
function admitted(p: Extract<Lit, { kind: 'glass' }>, sky: Climate) {
  const light = sky.irradiation(p)
  if (!p.incidence) return light
  const through = transmission(p.incidence)
  const plane = projection(p)
  return light.map((all, i) => {
    const { cosine, watts } = sky.beam(plane, i)
    return watts * through.beam(cosine) + Math.max(0, all - watts) * through.diffuse
  })
}

function unshaded(shaded: Series) {
  if (typeof shaded === 'number') {
    const open = 1 - range(shaded, 'shaded', 0, 1)
    return () => open
  }
  const shares = series(shaded, 'shaded', 0, 1)
  return (i: number) => 1 - shares[i]!
}

function lit(p: Lit, glass: Side, opaque: Side, solar: Float64Array, sky: Climate) {
  const ua = p.area * p.u
  const open = unshaded(p.shaded)
  if (p.kind !== 'glass' && p.kind !== 'opaque') throw new RangeError('envelope kind')
  const to = p.kind === 'glass' ? glass : opaque
  const share = p.kind === 'glass' ? p.area * range(p.shgc, 'shgc', 0, 1)
    : ua * range(p.absorptance, 'absorptance', 0, 1) / range(p.film, 'film', positive)
  const light = p.kind === 'glass' ? admitted(p, sky) : sky.irradiation(p)
  if (p.outside) {
    exposed(to, p, sky, p.kind === 'glass' ? new Float64Array(hours)
      : light.map((all, i) => p.absorptance * open(i) * all))
    if (p.kind === 'opaque') return
  } else to.steady += ua
  if (typeof p.shaded === 'number') {
    const aperture = share * open(0)
    for (let i = 0; i < hours; i++) solar[i] = solar[i]! + aperture * light[i]!
  } else for (let i = 0; i < hours; i++) solar[i] = solar[i]! + share * open(i) * light[i]!
}

export function envelope(z: Zone, sky: Climate) {
  const glass: Side = { steady: 0 }
  const opaque: Side = { steady: 0 }
  const solar = new Float64Array(hours)
  for (const p of list(z.envelope, 'envelope')) {
    const ua = range(p.area, 'area', positive) * range(p.u, 'u')
    if (p.kind === 'ground') ground(opaque, p, ua, sky)
    else lit(p, glass, opaque, solar, sky)
  }
  return { glass: total(glass), opaque: total(opaque), solar }
}
