// Sunlight through glass by the angle at which it arrives.
// Factors on the SHGC at normal incidence stand at 0°, 10° … 90° from the normal.
import cos from '@stdlib/math-base-special-cos'
import { range } from '../range.js'

/** cos of 0°, 10° … 90°, falling to exactly zero. */
const nodes = Array.from({ length: 10 }, (_, i) => i === 9 ? 0 : cos(i * Math.PI / 18))

function check(factors: readonly number[]) {
  if (factors?.length !== 10) throw new RangeError('incidence length')
  for (const factor of factors) range(factor, 'incidence', 0, 1)
  if (factors[0] !== 1) throw new RangeError('incidence at 0°')
}

/** Between two nodes the factor is linear in the cosine c. */
function line(factors: readonly number[], i: number) {
  const slope = (factors[i]! - factors[i + 1]!) / (nodes[i]! - nodes[i + 1]!)
  return { slope, at: factors[i + 1]! - slope * nodes[i + 1]! }
}

/** The factor for light from every direction in equal strength: the integral of 2 c f(c) from 0 to 1. */
function diffuse(factors: readonly number[]) {
  let sum = 0
  for (let i = 0; i < 9; i++) {
    const { slope, at } = line(factors, i)
    const [a, b] = [nodes[i + 1]!, nodes[i]!]
    sum += at * (b * b - a * a) + 2 / 3 * slope * (b * b * b - a * a * a)
  }
  return sum
}

export function transmission(factors: readonly number[]) {
  check(factors)
  const lines = Array.from({ length: 9 }, (_, i) => line(factors, i))
  return {
    diffuse: diffuse(factors),
    beam(c: number) {
      let i = 0
      while (i < 8 && c < nodes[i + 1]!) i++
      return lines[i]!.at + lines[i]!.slope * c
    }
  }
}
