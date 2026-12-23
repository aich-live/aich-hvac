// Windows opened by the temperature indoors and outdoors.
import test from 'node:test'
import assert from 'node:assert/strict'
import { humidityRatio, year } from 'aich-hvac'
import { building } from '../bench/fixture.mjs'

const cp = 1006 + 1860 * humidityRatio(15, 0.5, { pressure: 101325 })

function near(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected)
}

/** One sealed zone without an envelope: whatever it gains leaves through the windows. */
function sealed(dry, windows, control = { kind: 'free', adaptiveEligible: true }) {
  const input = building(1, dry)
  Object.assign(input.zones[0], { envelope: [], dryKgPerS: 0, windKgPerM: 0, sensible: 1000, latent: 0,
    initialMass: 24, windows, control })
  return input
}

function run(input) {
  const result = year(input)
  assert.equal(result.status, 'assessed', result.reason)
  return result.zones[0]
}

test('windows open just far enough to hold their temperature', () => {
  const o = run(sealed(15, { above: 24, dryKgPerS: 1 }))
  near(o.air.at(-1), 24)
  near(o.windowKgPerS.at(-1), 1000 / (cp * 9))
  assert.ok(o.adaptive.comfortable > 0)
})

test('windows that are too small stand open and the room warms above their temperature', () => {
  const o = run(sealed(15, { above: 24, dryKgPerS: 0.05 }))
  near(o.windowKgPerS.at(-1), 0.05)
  near(o.air.at(-1), 15 + 1000 / (0.05 * cp))
})

test('windows stay shut below their temperature and never let in warmer air', () => {
  const cool = sealed(15, { above: 24, dryKgPerS: 1 })
  cool.zones[0].sensible = 0
  cool.zones[0].initialMass = 23
  const shut = run(cool)
  assert.ok(shut.windowKgPerS.every(kg => kg === 0))
  const hot = sealed(30, { above: 24, dryKgPerS: 1 })
  const o = run(hot)
  // Until the room is warmer than outdoors it is the same room as one whose windows never open.
  const closed = run(sealed(30, { above: 24, dryKgPerS: 0 }))
  const until = closed.air.findIndex(air => air > 30)
  assert.ok(until > 1)
  assert.deepEqual(o.air.slice(0, until), closed.air.slice(0, until))
  assert.ok(o.windowKgPerS.slice(0, until).every(kg => kg === 0))
  assert.ok(o.air.every((air, i) => o.windowKgPerS[i] === 0 || air >= 30))
  near(o.windowKgPerS.at(-1) * (o.air.at(-1) - 30), 1000 / (1006 + 1860 * humidityRatio(30, 0.5,
    { pressure: 101325 })))
})

test('a thermostat removes only what open windows leave, and the moisture they bring', () => {
  const control = { kind: 'ideal', heat: 20, cool: 26, maxRatio: 0, heatCOP: 1, coolCOP: 1 }
  const o = run(sealed(15, { above: 24, dryKgPerS: 0.05 }, control))
  near(o.air.at(-1), 26)
  near(o.sensible.at(-1), -(1000 - 0.05 * cp * 11))
  near(o.latent.at(-1), 0.05 * humidityRatio(15, 0.5, { pressure: 101325 }) * (2501000 + 1860 * 26))
})

test('windows without a temperature or a flow earn no result', () => {
  for (const [windows, reason] of [[{ dryKgPerS: 1 }, 'windows above'],
    [{ above: 24, dryKgPerS: [1] }, 'windows dryKgPerS length'], [{ above: 24 }, 'windows dryKgPerS length']]) {
    assert.deepEqual(year(sealed(15, windows)), { status: 'not assessed', reason })
  }
})
