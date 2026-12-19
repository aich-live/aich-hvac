// Continuous outdoor air and fixed design-point cooling capacities.
// Catalogue order resolves ties in total capacity.
import { range } from './air.js'
import { en, us } from './rules.js'

export type Rule = { category: keyof typeof en.area } | { bedrooms: number, extraOccupants?: number }

export function ventilation(area: number, rule: Rule) {
  range(area, 'floor area')
  if ('category' in rule) {
    const rate = range(en.area[rule.category], 'category')
    return { lps: area * rate, source: en.source, includesInfiltration: true, area, rule }
  }
  if (!Number.isInteger(rule.bedrooms)) throw new RangeError('bedrooms')
  const extra = rule.extraOccupants ?? 0
  if (!Number.isInteger(extra) || extra < 0) throw new RangeError('extraOccupants')
  const people = Math.max(1, range(rule.bedrooms, 'bedrooms')) + us.extraOccupants + extra
  const cfm = area / 0.09290304 * us.cfmPerFt2 + people * us.cfmPerPerson
  return { lps: cfm * 0.4719474432, source: us.source, area, rule }
}

export interface Load {
  sensible: number
  latent: number
}

export interface Conditions {
  indoorDry: number
  indoorWet: number
  outdoorDry: number
}

interface Capacity {
  total: number
  shr: number
}

export interface Unit extends Capacity {
  id: string
  source: string
  rating: Conditions
  designCapacity?: Capacity
}

function validate(point: Conditions) {
  if (!point) throw new RangeError('missing rating or design conditions')
  range(point.indoorDry, 'indoorDry', -50, 60)
  range(point.indoorWet, 'indoorWet', -100, point.indoorDry)
  range(point.outdoorDry, 'outdoorDry', -50, 60)
}

function atDesign(unit: Unit, design: Conditions) {
  validate(unit.rating)
  range(unit.total, 'capacity', Number.MIN_VALUE)
  range(unit.shr, 'shr', 0, 1)
  if (unit.designCapacity !== undefined) return unit.designCapacity
  for (const key of ['indoorDry', 'indoorWet', 'outdoorDry'] as const) {
    if (Math.abs(unit.rating[key] - design[key]) > 0.5) throw new RangeError('rating mismatch: ' + key)
  }
  return unit
}

function demand(load: Load) {
  const sensible = range(load.sensible, 'sensible')
  const latent = range(load.latent, 'latent')
  const total = sensible + latent
  return { sensible, latent, total, shr: total ? sensible / total : null }
}

export function size(hours: readonly Load[], catalogue: readonly Unit[], design: Conditions) {
  validate(design)
  if (!hours.length) throw new RangeError('empty load series')
  const loads = hours.map(demand)
  const maximum = (key: keyof Load | 'total') => loads.reduce((m, l) => Math.max(m, l[key]), 0)
  const sensible = maximum('sensible')
  const latent = maximum('latent')
  const total = maximum('total')
  const checks = catalogue.map(unit => {
    if (!unit.id.trim() || !unit.source.trim()) throw new RangeError('unit identification')
    const rating = atDesign(unit, design)
    const capacity = range(rating.total, 'capacity', Number.MIN_VALUE)
    const shr = range(rating.shr, 'shr', 0, 1)
    const available = capacity * shr
    const totalOK = capacity >= total
    const minSHR = sensible / capacity
    const maxSHR = 1 - latent / capacity
    const shrOK = shr >= minSHR && shr <= maxSHR
    return { unit, capacity, sensible: available, latent: capacity - available, minSHR, maxSHR,
      totalOK, shrOK, fits: totalOK && shrOK }
  })
  const fits = checks.filter(c => c.fits).sort((a, b) => a.capacity - b.capacity)
  return { sensible, latent, total, peakSHR: loads.find(l => l.total === total)!.shr,
    checks, recommendation: total ? fits[0]?.unit ?? null : null }
}
