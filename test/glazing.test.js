// Sunlight by angle of incidence and shade by month.
// A flat reference curve must change nothing and a single sun angle has a closed answer.
import test from 'node:test'
import assert from 'node:assert/strict'
import { incident, solarHour, sun, year } from 'aich-hvac'
import { building } from '../bench/fixture.mjs'

const flat = new Array(10).fill(1)
const curve = [1, 1, 0.99, 0.98, 0.96, 0.92, 0.84, 0.68, 0.41, 0]
const noon = 24 * 171 + 12

/** One sealed zone that keeps its temperature, so that a lone hour of light shows as its load. */
function sunlit(light) {
  const input = building(1, 24)
  const z = input.zones[0]
  Object.assign(z, { dryKgPerS: 0, windKgPerM: 0, sensible: 0, latent: 0, initialMass: 24 })
  Object.assign(z.control, { heat: 24, cool: 24 })
  z.envelope.shift()
  Object.assign(z.envelope[0], { azimuth: 180, tilt: 30, shaded: 0 })
  Object.assign(input.weather[noon], light)
  return input
}

function load(input) {
  const result = year(input)
  assert.equal(result.status, 'assessed', result.reason)
  return -result.zones[0].sensible[noon]
}

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected)
}

test('a curve of ones gives the light at normal incidence', () => {
  const input = building(1)
  const before = year(input).zones[0]
  input.zones[0].envelope[1].incidence = flat
  const after = year(input).zones[0]
  near(after.coolingKWh, before.coolingKWh, 1e-7)
  near(after.peakCoolingW, before.peakCoolingW, 1e-7)
})

test('the direct beam takes the factor of its own angle', () => {
  const input = sunlit({ dni: 600 })
  const glass = input.zones[0].envelope[0]
  const s = sun(14, 6, solarHour(12.5, 6, 100, 7, 21), 21)
  const cosine = incident(s, glass, { dni: 1, dhi: 0 })
  const nodes = curve.map((_, i) => i === 9 ? 0 : Math.cos(i * Math.PI / 18))
  const i = nodes.findIndex((c, k) => cosine <= c && cosine >= nodes[k + 1])
  const factor = curve[i + 1] + (curve[i] - curve[i + 1]) * (cosine - nodes[i + 1]) / (nodes[i] - nodes[i + 1])
  input.groundReflectance = 0
  const full = load(input)
  glass.incidence = curve
  near(load(input) / full, factor)
  assert.ok(factor < 0.99)
})

test('scattered light takes the mean over the hemisphere', () => {
  const input = sunlit({ dhi: 300 })
  const glass = input.zones[0].envelope[0]
  const full = load(input)
  const cosineCurve = curve.map((_, i) => i === 9 ? 0 : Math.cos(i * Math.PI / 18))
  glass.incidence = cosineCurve
  near(load(input) / full, 2 / 3)
})

test('monthly shade equals a constant share in its own month', () => {
  const months = new Array(12).fill(0)
  months[5] = 0.7
  const input = sunlit({ dni: 600, dhi: 100 })
  const glass = input.zones[0].envelope[0]
  glass.shaded = months
  const monthly = load(input)
  glass.shaded = 0.7
  near(monthly, load(input))
  glass.shaded = 0
  near(monthly, 0.3 * load(input))
})

test('a curve needs ten factors that start at one', () => {
  for (const [incidence, reason] of [[flat.slice(1), 'incidence length'], [[0.9, ...flat.slice(1)], 'incidence at 0°'],
    [[1, 2, ...flat.slice(2)], 'incidence']]) {
    const input = building(1)
    input.zones[0].envelope[1].incidence = incidence
    assert.deepEqual(year(input), { status: 'not assessed', reason })
  }
  const input = building(1)
  input.zones[0].envelope[1].shaded = [0, 1]
  assert.deepEqual(year(input), { status: 'not assessed', reason: 'shaded length' })
})
