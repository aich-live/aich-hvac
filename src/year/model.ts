// Nodal form of the 5R1C circuit in Energies 15 (2022) 4175, Fig. 1 and Eqs. 3–17.
// Eliminate mass and surface locally, then solve the shared air-node equations.
import { range } from '../range.js'
import { hours, list, positive, schedule, validate, type YearInput, type Zone } from './input.js'
import type { Climate } from './climate.js'
import { envelope } from './envelope.js'

interface Link {
  other: State
  ua: number
}

function state(z: Zone, sky: Climate) {
  validate(z)
  const { glass, opaque, solar } = envelope(z, sky)
  const flow = schedule(z.dryKgPerS, 'dryKgPerS')
  const gains = schedule(z.sensible, 'sensible')
  const moisture = schedule(z.latent, 'latent')
  const links: Link[] = []
  const c = z.control
  return {
    z, glass, opaque, solar, flow, gains, moisture, links, cores: [] as Link[],
    varies: glass.varies || opaque.varies,
    ms: 9.1 * z.massArea, inside: 3.45 * z.totalArea, storage: 2 * z.capacity / 3600,
    fm: z.massArea / z.totalArea, fs: 0, hw: 0, em: 0, md: 0, sd: 0,
    windows: z.windows ? schedule(z.windows.dryKgPerS, 'windows dryKgPerS') : undefined,
    above: z.windows?.above ?? Infinity,
    from: Infinity, open: 0, outdoors: 0,
    low: c.kind === 'ideal' ? c.heat : -Infinity,
    high: c.kind === 'ideal' ? c.cool : Infinity,
    mass: z.initialMass, air: z.initialMass, shared: 0, behind: 0, mean: z.initialMass, vent: 0, kg: 0,
    intercept: 0, surfaceBase: 0, massBase: 0, diagonal: 0,
    output: output(z)
  }
}

type State = ReturnType<typeof state>

function output(z: Zone) {
  return {
    name: z.name, air: new Float64Array(hours), operative: new Float64Array(hours),
    sensible: new Float64Array(hours), latent: new Float64Array(hours),
    balance: new Float64Array(hours), wallGain: new Float64Array(hours),
    windowKgPerS: new Float64Array(hours),
    heatingKWh: 0, coolingKWh: 0, latentKWh: 0, electricityKWh: 0,
    peakHeatingW: 0, peakCoolingW: 0, peakElectricW: 0,
    above: z.limits.map(limit => ({ limit, hours: 0 })),
    adaptive: { assessed: 0, comfortable: 0, outsideRange: 0, missingHistory: 0, ineligible: 0 }
  }
}

function network(input: YearInput, sky: Climate) {
  const states = list(input.zones, 'zones', 1).map(z => state(z, sky))
  const byName = new Map(states.map(s => [s.z.name, s]))
  if (byName.size !== states.length) throw new RangeError('duplicate zone name')
  for (const wall of list(input.walls, 'walls')) {
    const a = byName.get(wall.a)
    const b = byName.get(wall.b)
    const ua = range(wall.ua, 'wall ua', positive)
    if (!a || !b || a === b) throw new RangeError('wall endpoints')
    if ([...a.links, ...a.cores].some(link => link.other === b)) throw new RangeError('duplicate wall')
    if (wall.join === 'mass') {
      // The two mass conductances already hold the films and outer halves that `ua` includes.
      const core = 1 / range(1 / ua - 1 / a.ms - 1 / b.ms, 'wall ua < mass conductance', positive)
      a.cores.push({ other: b, ua: core })
      b.cores.push({ other: a, ua: core })
      a.behind += core
      b.behind += core
    } else if (wall.join === undefined || wall.join === 'air') {
      a.links.push({ other: b, ua })
      b.links.push({ other: a, ua })
      a.shared += ua
      b.shared += ua
    } else throw new RangeError('wall join')
  }
  return states
}

/** The circuit's conductances for the hour's envelope. */
function conductances(s: State, i: number) {
  const op = s.opaque.ua[i]!
  if (op >= s.ms) throw new RangeError('opaque UA >= mass conductance')
  s.hw = s.glass.ua[i]!
  s.em = op / (1 - op / s.ms)
  s.md = s.storage + s.ms + s.em + s.behind
  s.sd = s.inside + s.hw + s.ms * (s.storage + s.em + s.behind) / s.md
  s.fs = range(1 - s.fm - s.hw / (9.1 * s.z.totalArea), 'surface gain fraction')
}

function prepare(s: State, sky: Climate, i: number) {
  if (i === 0 || s.varies) conductances(s, i)
  const w = sky.weather[i]!
  s.kg = s.flow[i]! + w.wind * s.z.windKgPerM
  s.vent = s.kg * (1006 + 1860 * sky.ratio[i]!)
  if (s.windows) {
    s.open = s.windows[i]! * (1006 + 1860 * sky.ratio[i]!)
    s.outdoors = w.dry
    s.from = Math.max(s.above, w.dry)
  }
  const convective = s.gains[i]! / 2
  const radiant = convective + s.solar[i]!
  s.massBase = (s.storage * s.mass + s.em * (w.dry + s.opaque.lift[i]!) + s.fm * radiant) / s.md
  s.surfaceBase = (s.ms * s.massBase + s.hw * (w.dry + s.glass.lift[i]!) + s.fs * radiant) / s.sd
  s.intercept = s.inside * s.surfaceBase + s.vent * w.dry + convective
  s.diagonal = s.inside * (1 - s.inside / s.sd) + s.vent + s.shared
}

/** The room's air: windows open just far enough to hold `from`, or fully, before the thermostat acts. */
function settle(s: State, rhs: number) {
  let air = rhs / s.diagonal
  if (s.open > 0 && air > s.from) {
    air = Math.max(s.from, (rhs + s.open * s.outdoors) / (s.diagonal + s.open))
  }
  return Math.min(s.high, Math.max(s.low, air))
}

/** How far the masses of the other rooms raise this room's mass node before its surface responds. */
function throughCores(s: State) {
  if (s.behind === 0) return 0
  let heat = 0
  for (const link of s.cores) heat += link.ua * link.other.mean
  return heat / s.md
}

function surfaceOf(s: State, shift: number) {
  const surface = s.surfaceBase + s.inside * s.air / s.sd
  return s.behind > 0 ? surface + s.ms * shift / s.sd : surface
}

// Projected Gauss-Seidel for ideal air thermostats. Convergence is checked in watts.
function solve(states: State[]) {
  for (let pass = 0; pass < 1000; pass++) {
    let error = 0
    for (const s of states) {
      let rhs = s.intercept
      for (const link of s.links) rhs += link.ua * link.other.air
      const shift = throughCores(s)
      if (s.behind > 0) rhs += s.inside * s.ms * shift / s.sd
      const air = settle(s, rhs)
      error = Math.max(error, Math.abs(s.air - air) * s.shared)
      s.air = air
      if (s.behind === 0) continue
      const mean = s.massBase + shift + s.ms * surfaceOf(s, shift) / s.md
      error = Math.max(error, Math.abs(s.mean - mean) * s.behind)
      s.mean = mean
    }
    if (error < 1e-8) return
  }
  throw new RangeError('shared wall convergence')
}

function comfort(s: State, i: number, operative: number, prior: number) {
  const a = s.output.adaptive
  const c = s.z.control
  if (c.kind !== 'free' || !c.adaptiveEligible) a.ineligible++
  else if (i < 168) a.missingHistory++
  else if (prior < 10 || prior > 33.5) a.outsideRange++
  else {
    a.assessed++
    if (operative >= 0.31 * prior + 14.3 && operative <= 0.31 * prior + 21.3) a.comfortable++
  }
  for (const item of s.output.above) {
    if (operative > item.limit) item.hours++
  }
}

function energy(s: State, i: number, need: number, kg: number, ratio: number) {
  const c = s.z.control
  if (c.kind === 'free') return
  const o = s.output
  const vapor = kg * (ratio - c.maxRatio) * (2501000 + 1860 * s.air)
  const latent = Math.max(0, vapor + s.moisture[i]!)
  const heat = Math.max(0, need)
  const cool = Math.max(0, -need) + latent
  const electric = heat / c.heatCOP + cool / c.coolCOP
  o.sensible[i] = need
  o.latent[i] = latent
  o.heatingKWh += heat / 1000
  o.coolingKWh += cool / 1000
  o.latentKWh += latent / 1000
  o.electricityKWh += electric / 1000
  o.peakHeatingW = Math.max(o.peakHeatingW, heat)
  o.peakCoolingW = Math.max(o.peakCoolingW, cool)
  o.peakElectricW = Math.max(o.peakElectricW, electric)
  if (!Number.isFinite(o.electricityKWh)) throw new RangeError('energy overflow')
}

function finish(s: State, sky: Climate, i: number) {
  const o = s.output
  const outside = sky.weather[i]!.dry
  const shift = throughCores(s)
  const surface = surfaceOf(s, shift)
  const mean = s.behind > 0 ? s.mean : s.massBase + s.ms * surface / s.md
  // The surface node already mixes air and radiant temperature. See YEAR.md for the weights.
  const operative = 0.3 * s.air + 0.7 * surface
  let wall = 0
  for (const link of s.links) wall += link.ua * (link.other.air - s.air)
  let core = 0
  if (s.behind > 0) for (const link of s.cores) core += link.ua * (link.other.mean - mean)
  const ventilation = s.vent * (outside - s.air)
  const half = s.gains[i]! / 2
  const demand = s.inside * (s.air - surface) - ventilation - half - wall
  // Open windows remove what they can of the surplus. The thermostat meets the rest.
  const reach = s.open > 0 && s.air >= s.from ? s.open * (s.air - outside) : 0
  const aired = reach > 0 ? Math.min(reach, Math.max(0, -demand)) : 0
  const need = s.air === s.low || s.air === s.high ? demand + aired : 0
  const opened = aired > 0 ? s.windows![i]! * aired / reach : 0
  energy(s, i, need, s.kg + opened, sky.ratio[i]!)
  const gains = half + (s.fm + s.fs) * (half + s.solar[i]!)
  const envelopeGain = s.hw * (outside + s.glass.lift[i]! - surface) +
    s.em * (outside + s.opaque.lift[i]! - mean)
  const residual = envelopeGain + gains + ventilation - aired + need + wall + core - s.storage * (mean - s.mass)
  if (!(Math.abs(residual) < 1e-5)) throw new RangeError('hourly heat balance ' + i)
  o.balance[i] = residual
  o.wallGain[i] = wall + core
  if (opened > 0) o.windowKgPerS[i] = opened
  o.air[i] = s.air
  o.operative[i] = operative
  s.mass = 2 * mean - s.mass
  comfort(s, i, operative, sky.preceding[Math.floor(i / 24)]!)
}

export function simulate(input: YearInput, sky: Climate) {
  const states = network(input, sky)
  for (let i = 0; i < hours; i++) {
    for (const s of states) prepare(s, sky, i)
    solve(states)
    for (const s of states) finish(s, sky, i)
  }
  return states.map(({ output }) => {
    const a = output.adaptive
    const assessment = a.assessed > 0 ? { status: 'assessed' as const }
      : { status: 'not assessed' as const,
          reason: a.ineligible ? 'adaptive conditions not met' : 'no in-range history' }
    return { ...output, adaptive: { ...a, ...assessment } }
  })
}
