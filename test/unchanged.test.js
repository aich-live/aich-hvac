// Results of 0.2.0 for inputs without any optional field, as digests of every number it returned.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { year } from 'aich-hvac'
import { building } from '../bench/fixture.mjs'

const fields = ['name', 'air', 'operative', 'sensible', 'latent', 'balance', 'wallGain', 'heatingKWh',
  'coolingKWh', 'latentKWh', 'electricityKWh', 'peakHeatingW', 'peakCoolingW', 'peakElectricW', 'above',
  'adaptive']

function digest(input) {
  const result = year(input)
  assert.equal(result.status, 'assessed', result.reason)
  const zones = result.zones.map(z => Object.fromEntries(fields.map(key => [key, z[key]])))
  return createHash('sha256').update(JSON.stringify(zones)).digest('hex')
}

test('conditioned zones without optional inputs keep every bit of 0.2.0', () => {
  assert.equal(digest(building(3)), '140f91df85ff8208c1174bea2ef6ea697a1400180f5264c37bc303e3f0e1b45f')
})

test('free zones without optional inputs keep every bit of 0.2.0', () => {
  const input = building(3)
  for (const z of input.zones) z.control = { kind: 'free', adaptiveEligible: true }
  assert.equal(digest(input), 'ec213b7808a05aa251d5a11b1318f52ba52873cd54726f74a841e6a1bc1ae2eb')
})
