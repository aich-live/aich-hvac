// Continuous outdoor air by floor area (EN 16798-1) or dwelling (ASHRAE 62.2).
// Arithmetic only: importable as aich-hvac/ventilation without the transcendental dependencies.
import { range } from './range.js'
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
