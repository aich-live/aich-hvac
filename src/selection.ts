// Continuous outdoor air and fixed design-point cooling capacities.
// Catalogue order resolves ties in total capacity.
import { range } from './air.js'
import { en, us } from './rules.js'

export type Rule = { category: keyof typeof en.area } | { bedrooms: number }

export function ventilation(area: number, rule: Rule) {
  range(area, 'floor area')
  if ('category' in rule) {
    const rate = range(en.area[rule.category], 'category')
    return { lps: area * rate, source: en.source, area, rule }
  }
  if (!Number.isInteger(rule.bedrooms)) throw new RangeError('bedrooms')
  const people = range(rule.bedrooms, 'bedrooms', 1) + us.extraOccupants
  const cfm = area / 0.09290304 * us.cfmPerFt2 + people * us.cfmPerPerson
  return { lps: cfm * 0.4719474432, source: us.source, area, rule }
}

export interface Load {
  sensible: number
  latent: number
}

export interface Unit {
  id: string
  source: string
  total: number
  shr: number
}

function demand(load: Load) {
  const sensible = range(load.sensible, 'sensible')
  const latent = range(load.latent, 'latent')
  const total = sensible + latent
  return { sensible, latent, total, shr: total ? sensible / total : null }
}

export function size(hours: readonly Load[], catalogue: readonly Unit[]) {
  if (!hours.length) throw new RangeError('empty load series')
  const loads = hours.map(demand)
  const maximum = (key: keyof Load | 'total') => loads.reduce((m, l) => Math.max(m, l[key]), 0)
  const sensible = maximum('sensible')
  const latent = maximum('latent')
  const total = maximum('total')
  const checks = catalogue.map(unit => {
    if (!unit.id.trim() || !unit.source.trim()) throw new RangeError('unit identification')
    const capacity = range(unit.total, 'capacity', Number.MIN_VALUE)
    const available = capacity * range(unit.shr, 'shr', 0, 1)
    const totalOK = capacity >= total
    const minSHR = sensible / capacity
    const maxSHR = 1 - latent / capacity
    const shrOK = unit.shr >= minSHR && unit.shr <= maxSHR
    return { unit, sensible: available, latent: capacity - available, minSHR, maxSHR,
      totalOK, shrOK, fits: totalOK && shrOK }
  })
  const fits = checks.filter(c => c.fits).sort((a, b) => a.unit.total - b.unit.total)
  return { sensible, latent, total, peakSHR: loads.find(l => l.total === total)!.shr,
    checks, recommendation: total ? fits[0]?.unit ?? null : null }
}
