// Results of 0.2.0 for inputs without any optional field, and of this version with all of them, as digests of
// every number they returned.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { incident, solarHour, sun, year } from 'aich-hvac'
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

test('tilted faces under a sun that is off their axes keep every bit of 0.2.0', () => {
  const input = building(3)
  Object.assign(input, { latitude: 47.3, longitude: 8.5, utcOffset: 1, groundReflectance: 0.37 })
  input.zones.forEach((z, i) => z.envelope.forEach((p, j) => {
    Object.assign(p, { azimuth: 37 + 71 * i + 113 * j, tilt: 23 + 29 * i + 41 * j })
  }))
  assert.equal(digest(input), 'a8270b504c33fa441c80714bf5cad3a894b8ece8753cf549dc7bfcb31428a21d')
})

test('constant set points with every optional input have the same bits on every processor', () => {
  const input = building(3)
  const outside = { roughness: 1.67, emittance: 0.9, wind: 0.8, sky: 1 }
  const incidence = [1, 1, 0.99, 0.98, 0.97, 0.94, 0.85, 0.66, 0.37, 0]
  input.skyLight = 'perez'
  input.weather.forEach((hour, i) => Object.assign(hour, { cloud: i % 7 / 10, windFrom: i * 37 % 360 }))
  for (const wall of input.walls) wall.join = 'mass'
  for (const z of input.zones) {
    Object.assign(z.envelope[0], { outside })
    Object.assign(z.envelope[1], { outside: { ...outside, roughness: 1 }, film: 25, incidence })
    z.envelope.push({ kind: 'ground', area: 30, u: 0.3, temperature: 22 })
    z.windows = { above: 24, dryKgPerS: 0.1 }
  }
  assert.equal(digest(input), '64d03646c647c099cb84c15c4a04bb53451fe46c2dd20998bc0c34cfe447fe89')
})

test('the sun and its light on tilted planes keep every bit of 0.2.0', () => {
  const values = []
  for (const latitude of [-67.3, -33.9, 0, 13.7, 40.4, 61.2]) {
    for (let i = 0; i < 12 * 24; i++) {
      const month = 1 + Math.floor(i / 24)
      const day = 1 + i * 7 % 28
      const s = sun(latitude, month, solarHour(i % 24, month, 8.5, 1, day), day)
      values.push(s.east, s.north, s.up)
      if (s.up < 0) continue
      for (const [azimuth, tilt] of [[0, 90], [37, 23], [123, 47], [211, 90], [289, 134], [10, 180]]) {
        const plane = { area: 1, azimuth, tilt }
        values.push(incident(s, plane, { dni: 512.3, dhi: 101.7 }))
        values.push(incident(s, plane, { dni: 87.1, dhi: 233.9 }, 0.23))
      }
    }
  }
  assert.equal(createHash('sha256').update(JSON.stringify(values)).digest('hex'), '56ae3cccfeea92d0b6acfea4f95529854e1b66de47b365f4e5f34606f039d048')
})
