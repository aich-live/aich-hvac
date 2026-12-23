// Partitions that join the mass behind two rooms' faces instead of their air.
import test from 'node:test'
import assert from 'node:assert/strict'
import { year } from 'aich-hvac'
import { building } from '../bench/fixture.mjs'

function run(input) {
  const result = year(input)
  assert.equal(result.status, 'assessed', result.reason)
  return result.zones
}

function near(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected)
}

function joined(count, dry) {
  const input = building(count, dry)
  for (const wall of input.walls) wall.join = 'mass'
  return input
}

test('steady heat between two rooms meets the partition and the air film of both', () => {
  const input = joined(2, 24)
  for (const [i, z] of input.zones.entries()) {
    Object.assign(z, { envelope: [], sensible: 0, dryKgPerS: 0, windKgPerM: 0, initialMass: 20 + 10 * i })
    z.control.heat = z.control.cool = z.initialMass
  }
  const [a, b] = run(input)
  const film = 1 / (3.45 * input.zones[0].totalArea)
  const expected = 10 / (1 / 8 + 2 * film)
  near(a.wallGain.at(-1), expected)
  near(b.sensible.at(-1), expected)
  near(a.sensible.at(-1), -expected)
})

test('rooms exchange equal and opposite heat in any order', () => {
  const input = joined(4)
  const first = run(input)
  for (let i = 0; i < 8760; i++) near(first.reduce((sum, z) => sum + z.wallGain[i], 0), 0)
  assert.ok(first.some(z => z.wallGain.some(w => Math.abs(w) > 1)))
  const turned = run({ ...input, zones: [...input.zones].reverse() }).reverse()
  for (const [i, z] of first.entries()) near(z.coolingKWh, turned[i].coolingKWh, 1e-5)
})

test('sun on one face reaches the next room through the partition with both airs held alike', () => {
  const input = joined(2, 24)
  for (const [i, z] of input.zones.entries()) {
    Object.assign(z, { sensible: 0, dryKgPerS: 0, windKgPerM: 0, initialMass: 24 })
    z.control.heat = z.control.cool = 24
    z.envelope = i ? [] : [{ ...z.envelope[1], azimuth: 180, shaded: 0, area: 20 }]
  }
  for (const [i, w] of input.weather.entries()) if (i % 24 === 12) w.dni = 800
  assert.ok(run(input)[1].coolingKWh > 1)
  input.walls[0].join = 'air'
  near(run(input)[1].sensible.reduce((sum, w) => sum + Math.abs(w), 0), 0)
})

test('a partition cannot pass more heat than the faces it lies behind', () => {
  const input = joined(2)
  input.walls[0].ua = 9.1 * 75
  assert.deepEqual(year(input), { status: 'not assessed', reason: 'wall ua < mass conductance' })
  input.walls[0] = { a: '0', b: '1', ua: 8, join: 'faces' }
  assert.deepEqual(year(input), { status: 'not assessed', reason: 'wall join' })
  input.walls = [{ a: '0', b: '1', ua: 8 }, { a: '1', b: '0', ua: 8, join: 'mass' }]
  assert.deepEqual(year(input), { status: 'not assessed', reason: 'duplicate wall' })
})
