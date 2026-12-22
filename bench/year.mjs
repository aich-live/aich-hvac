// Single-thread warm median including validation, climate, allocations and all eight zones.
// Hash complete results outside timing for cross-CPU comparison.
import { createHash } from 'node:crypto'
import { year } from 'aich-hvac'
import { building } from './fixture.mjs'

const input = building(8)
const times = []
let result
for (let i = 0; i < 25; i++) {
  const start = performance.now()
  result = year(input)
  const elapsed = performance.now() - start
  if (result.status !== 'assessed') throw new Error(result.reason)
  if (i >= 6) times.push(elapsed)
}
const median = times.sort((a, b) => a - b)[9]
const digest = createHash('sha256').update(JSON.stringify(result)).digest('hex')
console.log({ arch: process.arch, medianMs: median, digest })
if (!(median < 50)) throw new Error('eight-zone median >= 50 ms')
