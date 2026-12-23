// The Perez sky against its published coefficients and a direct evaluation of the published equations.
import test from 'node:test'
import assert from 'node:assert/strict'
import { incident, solarHour, sun, year } from 'aich-hvac'
import { projection } from '../dist/plane.js'
import { brightening, clearness, factors, skyShare } from '../dist/year/sky.js'
import { building } from '../bench/fixture.mjs'

const rad = Math.PI / 180

// Perez et al. 1990, tables 1 and 6, as Sandia's PV Performance Modeling Collaborative reprints them:
// upper end of the clearness range, then f11, f12, f13, f21, f22 and f23.
const published = [
  [1.065, -0.008, 0.588, -0.062, -0.06, 0.072, -0.022],
  [1.23, 0.13, 0.683, -0.151, -0.019, 0.066, -0.029],
  [1.5, 0.33, 0.487, -0.221, 0.055, -0.064, -0.026],
  [1.95, 0.568, 0.187, -0.295, 0.109, -0.152, -0.014],
  [2.8, 0.873, -0.392, -0.362, 0.226, -0.462, 0.001],
  [4.5, 1.132, -1.237, -0.412, 0.288, -0.823, 0.056],
  [6.2, 1.06, -1.6, -0.359, 0.264, -1.127, 0.131],
  [Infinity, 0.678, -0.327, -0.25, 0.156, -1.377, 0.251]
]

const flat = (azimuth, tilt) => projection({ area: 1, azimuth, tilt })

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected)
}

/** F1 and F2 written out with the published three decimals. */
function evaluated(degrees, dni, dhi) {
  const z = degrees * rad
  const clear = ((dhi + dni) / dhi + 1.041 * z ** 3) / (1 + 1.041 * z ** 3)
  const [, a, b, c, d, e, f] = published.find(([end]) => clear < end)
  const bright = dhi / (Math.cos(z) + 0.50572 * (96.07995 - degrees) ** -1.6364) / 1353
  return { around: Math.max(0, a + b * bright + c * z), horizon: d + e * bright + f * z }
}

// The longer values of the EnergyPlus reference round to these except f11 of the sixth range, 1.1326077.
test('every coefficient lies within one unit in the last place of the published table', () => {
  assert.deepEqual(clearness, published.slice(0, 7).map(([end]) => end))
  assert.deepEqual(factors.map(row => row.length), new Array(6).fill(8))
  for (const [bin, [, ...row]] of published.entries()) {
    for (const [i, value] of row.entries()) near(factors[i][bin], value, 0.001)
  }
})

test('the brightening follows the published equations in every clearness range', () => {
  const met = new Set()
  for (const degrees of [5, 35, 60, 80, 88]) {
    for (const [dni, dhi] of [[0, 150], [15, 150], [60, 200], [120, 180], [250, 180], [450, 160], [650, 140],
      [900, 90]]) {
      const z = degrees * rad
      const clear = ((dhi + dni) / dhi + 1.041 * z ** 3) / (1 + 1.041 * z ** 3)
      met.add(published.findIndex(([end]) => clear < end))
      const light = brightening(Math.cos(z), { dni, dhi })
      const expected = evaluated(degrees, dni, dhi)
      near(light.around, expected.around, 0.002)
      near(light.horizon, expected.horizon, 0.002)
    }
  }
  assert.equal(met.size, 8)
})

test('a clearness at the edge of two ranges belongs to the upper one', () => {
  // With the sun overhead the clearness is (100 + dni) / 100 without rounding.
  for (const [i, dni] of [6.5, 23, 50, 95, 180, 350, 520].entries()) {
    assert.equal((100 + dni) / 100, clearness[i])
    const [, a, b, , d, e] = published[i + 1]
    const bright = 100 / (1 + 0.50572 * 96.07995 ** -1.6364) / 1353
    const light = brightening(1, { dni, dhi: 100 })
    near(light.around, a + b * bright, 0.002)
    near(light.horizon, d + e * bright, 0.002)
  }
})

test('a tilted plane adds dome, sun and horizon, and level ground keeps the measured light', () => {
  const s = { east: 0, north: -0.6, up: 0.8 }
  const light = { around: 0.3, horizon: 0.1 }
  near(skyShare(s, flat(180, 90), light), 0.7 / 2 + 0.3 * 0.6 / 0.8 + 0.1)
  near(skyShare(s, flat(0, 90), light), 0.7 / 2 + 0.1)
  near(skyShare(s, flat(0, 0), light), 1)
  const low = { east: 0, north: -Math.sqrt(1 - 0.05 ** 2), up: 0.05 }
  near(skyShare(low, flat(180, 90), light),
    0.35 + 0.3 * Math.sqrt(1 - 0.05 ** 2) / 0.087 + 0.1)
})

test('the year puts that light on the glass', () => {
  const input = building(1, 24)
  const z = input.zones[0]
  Object.assign(z, { dryKgPerS: 0, windKgPerM: 0, sensible: 0, latent: 0, initialMass: 24 })
  Object.assign(z.control, { heat: 24, cool: 24 })
  z.envelope.shift()
  Object.assign(z.envelope[0], { azimuth: 180, tilt: 60, shaded: 0 })
  const hour = 24 * 354 + 12
  const light = { dni: 500, dhi: 100 }
  Object.assign(input.weather[hour], light)
  const load = skyLight => year({ ...input, skyLight }).zones[0].sensible[hour]
  const s = sun(14, 12, solarHour(12.5, 12, 100, 7, 21), 21)
  const plane = z.envelope[0]
  const even = incident(s, plane, light, 0.2)
  const share = skyShare(s, projection(plane), brightening(s.up, light))
  const perez = even - incident(s, plane, { dni: 0, dhi: 100 }) + 100 * share
  near(load('perez') / load(undefined), perez / even)
  assert.ok(perez > even)
  assert.equal(load('even'), load(undefined))
  assert.deepEqual(year({ ...input, skyLight: 'bright' }), { status: 'not assessed', reason: 'skyLight' })
})
