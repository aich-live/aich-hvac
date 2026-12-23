// Optional descriptions of what lies outside each envelope path.
// Steady cases have a closed solution. Dynamic ones compare two descriptions of the same boundary.
import test from 'node:test'
import assert from 'node:assert/strict'
import { year } from 'aich-hvac'
import { building } from '../bench/fixture.mjs'

const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

function run(input) {
  const result = year(input)
  assert.equal(result.status, 'assessed', result.reason)
  return result.zones
}

function near(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected)
}

function still(dry) {
  const input = building(1, dry)
  Object.assign(input.zones[0], { dryKgPerS: 0, sensible: 0, latent: 0 })
  return input
}

test('a ground path loses heat to its own temperature, whatever the outdoor air is', () => {
  const input = still(22)
  const z = input.zones[0]
  z.envelope = [{ kind: 'ground', area: 30, u: 0.4, temperature: 10 }]
  const [o] = run(input)
  near(o.sensible.at(-1), 10 / (1 / 12 + 1 / (3.45 * z.totalArea)))
})

test('a ground path beside a wall weighs both temperatures by UA', () => {
  const input = still(0)
  const z = input.zones[0]
  const wall = { ...z.envelope[0], shaded: 1 }
  z.envelope = [wall, { kind: 'ground', area: 60, u: 0.4, temperature: 9 }]
  const [o] = run(input)
  near(o.sensible.at(-1), (20 - 6) / (1 / 36 + 1 / (3.45 * z.totalArea)))
})

test('monthly ground temperatures equal the same values given by the hour', () => {
  const monthly = [4, 5, 7, 10, 14, 18, 21, 22, 19, 14, 9, 5]
  const input = building(1)
  const path = { kind: 'ground', area: 30, u: 0.4, temperature: monthly }
  input.zones[0].envelope.push(path)
  const first = run(input)
  path.temperature = monthly.flatMap((value, i) => new Array(monthDays[i] * 24).fill(value))
  assert.deepEqual(run(input), first)
})

test('an incomplete ground temperature earns no result', () => {
  const input = building(1)
  const path = { kind: 'ground', area: 30, u: 0.4 }
  input.zones[0].envelope.push(path)
  for (const [temperature, reason] of [[undefined, 'temperature length'], [[1, 2, 3], 'temperature length'],
    [new Array(12).fill(NaN), 'temperature']]) {
    path.temperature = temperature
    assert.deepEqual(year(input), { status: 'not assessed', reason })
  }
})
