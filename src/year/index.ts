// One local-standard-time year. Invalid data invalidates the coupled assessment.
// Results remain in input order.
import { climate } from './climate.js'
import { simulate } from './model.js'
import type { YearInput } from './input.js'
export type * from './input.js'
export type { Outside } from './outside.js'

export function year(input: YearInput) {
  try {
    return { status: 'assessed' as const, zones: simulate(input, climate(input)) }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return { status: 'not assessed' as const, reason: error.message }
  }
}
