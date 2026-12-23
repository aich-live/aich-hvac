// Nodal form of the 5R1C circuit in Energies 15 (2022) 4175, Fig. 1 and Eqs. 3–17.
// Eliminate mass and surface locally, then solve the shared air-node equations.
import { range } from '../range.js'
import { bound, hours, list, positive, schedule, validate, type YearInput, type Zone } from './input.js'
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
    varies: glass.varies || opaque.varies, glassLift: glass.lift, opaqueLift: opaque.lift,
    ms: 9.1 * z.massArea, inside: 3.45 * z.totalArea, storage: 2 * z.capacity / 3600,
    fm: z.massArea / z.totalArea, fs: 0, hw: 0, em: 0, md: 0, sd: 0,
    windows: z.windows ? schedule(z.windows.dryKgPerS, 'windows dryKgPerS') : undefined,
    above: z.windows?.above ?? Infinity,
    from: Infinity, open: 0, outdoors: 0,
    low: c.kind === 'ideal' ? bound(c.heat, 0, -Infinity) : -Infinity,
    high: c.kind === 'ideal' ? bound(c.cool, 0, Infinity) : Infinity,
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

/** Sets how much the windows can admit this hour and from which room temperature on. */
function unlatch(s: State, kg: number, dry: number, ratio: number) {
  s.open = kg * (1006 + 1860 * ratio)
  s.outdoors = dry
  s.from = Math.max(s.above, dry)
}

/** Heat that open windows carry out of a room with `surplus` W at its solved temperature. */
function airedBy(s: State, surplus: number) {
  if (s.air < s.from) return 0
  return Math.min(s.open * (s.air - s.outdoors), Math.max(0, surplus))
}

function prepare(s: State, sky: Climate, i: number) {
  if (i === 0 || s.varies) conductances(s, i)
  const w = sky.weather[i]!
  s.kg = s.flow[i]! + w.wind * s.z.windKgPerM
  s.vent = s.kg * (1006 + 1860 * sky.ratio[i]!)
  if (s.windows) unlatch(s, s.windows[i]!, w.dry, sky.ratio[i]!)
  const convective = s.gains[i]! / 2
  const radiant = convective + s.solar[i]!
  s.massBase = (s.storage * s.mass + s.em * (w.dry + s.opaqueLift[i]!) + s.fm * radiant) / s.md
  s.surfaceBase = (s.ms * s.massBase + s.hw * (w.dry + s.glassLift[i]!) + s.fs * radiant) / s.sd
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
  let heat = 0
  for (const link of s.cores) heat += link.ua * link.other.mean
  return heat / s.md
}

function surfaceOf(s: State, shift: number) {
  return s.surfaceBase + s.ms * shift / s.sd + s.inside * s.air / s.sd
}

function betweenMasses(s: State) {
  let heat = 0
  for (const link of s.cores) heat += link.ua * (link.other.mean - s.mean)
  return heat
}

/** Solves a room whose mass meets that of others. Returns how much either node still moved, in watts. */
function settleBoth(s: State, rhs: number) {
  const shift = throughCores(s)
  const air = settle(s, rhs + s.inside * s.ms * shift / s.sd)
  const moved = Math.abs(s.air - air) * s.shared
  s.air = air
  const mean = s.massBase + shift + s.ms * surfaceOf(s, shift) / s.md
  const shifted = Math.abs(s.mean - mean) * s.behind
  s.mean = mean
  return Math.max(moved, shifted)
}

// Projected Gauss-Seidel for ideal air thermostats. Convergence is checked in watts.
function solve(states: State[]) {
  for (let pass = 0; pass < 1000; pass++) {
    let error = 0
    for (const s of states) {
      let rhs = s.intercept
      for (const link of s.links) rhs += link.ua * link.other.air
      if (s.behind > 0) {
        error = Math.max(error, settleBoth(s, rhs))
        continue
      }
      const air = s.open > 0 ? settle(s, rhs) : Math.min(s.high, Math.max(s.low, rhs / s.diagonal))
      error = Math.max(error, Math.abs(s.air - air) * s.shared)
      s.air = air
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
  // Only cooling removes moisture, so none leaves in an hour without a cooling set point.
  const latent = s.high < Infinity ? Math.max(0, vapor + s.moisture[i]!) : 0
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
  const surface = s.behind > 0 ? surfaceOf(s, throughCores(s)) : s.surfaceBase + s.inside * s.air / s.sd
  const mean = s.behind > 0 ? s.mean : s.massBase + s.ms * surface / s.md
  // The surface node already mixes air and radiant temperature. See YEAR.md for the weights.
  const operative = 0.3 * s.air + 0.7 * surface
  let wall = 0
  for (const link of s.links) wall += link.ua * (link.other.air - s.air)
  const core = s.behind > 0 ? betweenMasses(s) : 0
  const ventilation = s.vent * (outside - s.air)
  const half = s.gains[i]! / 2
  const demand = s.inside * (s.air - surface) - ventilation - half - wall
  // Open windows remove what they can of the surplus. The thermostat meets the rest.
  const aired = s.open > 0 ? airedBy(s, -demand) : 0
  const need = s.air === s.low || s.air === s.high ? demand + aired : 0
  const opened = aired > 0 ? s.windows![i]! * aired / (s.open * (s.air - outside)) : 0
  energy(s, i, need, s.kg + opened, sky.ratio[i]!)
  const gains = half + (s.fm + s.fs) * (half + s.solar[i]!)
  const envelopeGain = s.hw * (outside + s.glassLift[i]! - surface) +
    s.em * (outside + s.opaqueLift[i]! - mean)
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

/** Whether the set points change during the day. */
function scheduled({ z: { control: c } }: State) {
  return c.kind === 'ideal' && (Array.isArray(c.heat) || Array.isArray(c.cool))
}

function hold(s: State, hour: number) {
  const c = s.z.control
  if (c.kind === 'free') return
  s.low = bound(c.heat, hour, -Infinity)
  s.high = bound(c.cool, hour, Infinity)
}

export function simulate(input: YearInput, sky: Climate) {
  const states = network(input, sky)
  // Constant set points stay as they are, so a building without a schedule loses no time.
  const changing = states.filter(scheduled)
  for (let i = 0; i < hours; i++) {
    for (const s of changing) hold(s, i % 24)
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
