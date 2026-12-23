// Set points by hour of the day: hours that are off, the restart and the constant case.
import test from 'node:test'
import assert from 'node:assert/strict'
import { year } from 'aich-hvac'
import { building } from '../bench/fixture.mjs'

const evening = hour => hour >= 18 || hour < 7
/** 24 set points: `value` in the hours that `on` picks, off in the rest. */
const during = (on, value) => Array.from({ length: 24 }, (_, hour) => on(hour) ? value : null)

function run(input) {
  const result = year(input)
  assert.equal(result.status, 'assessed', result.reason)
  for (const z of result.zones) assert.ok(z.balance.every(watts => Math.abs(watts) < 1e-6))
  return result.zones
}

function controlled(count, control) {
  const input = building(count)
  for (const z of input.zones) Object.assign(z.control, control)
  return input
}

/** The highest hour of cooling, sensible plus latent, among the hours of the day that `counts` picks. */
function peak(z, counts) {
  let most = 0
  for (let i = 0; i < 8760; i++) {
    if (counts(i % 24)) most = Math.max(most, z.latent[i] - Math.min(0, z.sensible[i]))
  }
  return most
}

test('24 equal set points return every bit of the constant ones', () => {
  const hourly = { heat: Array(24).fill(20), cool: Array(24).fill(26) }
  assert.deepEqual(run(controlled(3, hourly)), run(building(3)))
})

test('hours that are off deliver nothing and let the air float', () => {
  const [z] = run(controlled(3, { heat: null, cool: during(evening, 24), maxRatio: 0.005 }))
  let warmer = 0
  for (let i = 0; i < 8760; i++) {
    if (evening(i % 24)) assert.ok(z.air[i] <= 24)
    else {
      assert.equal(z.sensible[i], 0)
      assert.equal(z.latent[i], 0)
      if (z.air[i] > 24) warmer++
    }
  }
  assert.ok(warmer > 3000, warmer)
  assert.ok(z.latentKWh > 0)
  assert.equal(z.heatingKWh, 0)
})

test('a unit that is always off leaves the temperatures of a free room', () => {
  const input = building(2)
  for (const z of input.zones) z.control = { kind: 'free', adaptiveEligible: false }
  const off = run(controlled(2, { heat: null, cool: null }))
  run(input).forEach((free, i) => {
    assert.deepEqual(off[i].air, free.air)
    assert.deepEqual(off[i].operative, free.operative)
    assert.equal(off[i].electricityKWh, 0)
  })
})

test('the restart meets the heat stored while the unit was off', () => {
  const [day] = run(controlled(1, { cool: 24 }))
  const [night] = run(controlled(1, { cool: during(evening, 24) }))
  for (let i = 18; i < 8760; i += 24) assert.ok(night.sensible[i] < day.sensible[i] - 100)
  const settled = peak(night, hour => evening(hour) && hour !== 18)
  assert.equal(peak(night, () => true), night.peakCoolingW)
  assert.ok(night.peakCoolingW > settled)
  assert.ok(settled > peak(day, hour => evening(hour) && hour !== 18))
})

test('cooling for part of the day removes the gains of the whole day', () => {
  const input = controlled(1, { heat: null, cool: during(evening, 24) })
  Object.assign(input.zones[0], { envelope: [], dryKgPerS: 0, windKgPerM: 0, sensible: 500, latent: 0 })
  const [z] = run(input)
  const last = z.sensible.slice(-24).reduce((sum, watts) => sum + watts, 0)
  assert.ok(Math.abs(last + 24 * 500) < 1e-6, last)
})

test('each zone keeps its own hours', () => {
  const input = controlled(2, { heat: null, cool: 24 })
  input.zones[1].control.cool = during(evening, 24)
  const [a, b] = run(input)
  assert.ok(a.air.every(air => air <= 24))
  assert.equal(b.sensible[12], 0)
  assert.ok(b.air.some(air => air > 24))
})

test('set points that do not fit 24 hours are refused', () => {
  const refused = [
    [{ heat: undefined }, 'heat'], [{ cool: '26' }, 'cool'], [{ cool: 19 }, 'cool'],
    [{ cool: Array(23).fill(26) }, 'cool length'], [{ heat: [] }, 'heat length'],
    [{ cool: Array(24) }, 'cool'], [{ heat: Array(24).fill(NaN) }, 'heat'],
    [{ heat: during(evening, 27) }, 'cool']
  ]
  for (const [control, reason] of refused) {
    assert.deepEqual(year(controlled(1, control)), { status: 'not assessed', reason })
  }
  assert.equal(year(controlled(1, { heat: during(h => !evening(h), 27), cool: during(evening, 26) })).status,
    'assessed')
})
