// Hourly first-law, controls and adaptive eligibility regressions.
// Synthetic boundary cases use constant forcing where an analytical solution exists.
import test from 'node:test'
import assert from 'node:assert/strict'
import { humidityRatio, incident, year } from 'aich-hvac'
import { building } from '../bench/fixture.mjs'

function run(input) {
  const result = year(input)
  assert.equal(result.status, 'assessed', result.reason)
  for (const z of result.zones) {
    assert.equal(z.balance.length, 8760)
    assert.ok(z.balance.every(r => Math.abs(r) < 1e-6))
  }
  return result.zones
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' vs ' + expected)
}

test('steady opaque UA between outside and surface, including inside series film to air', () => {
  const input = building(1, 0)
  const z = input.zones[0]
  z.envelope.pop()
  z.dryKgPerS = 0
  z.sensible = 0
  z.latent = 0
  const [o] = run(input)
  const ua = 30 * 0.4
  const surface = (o.operative.at(-1) - 0.3 * o.air.at(-1)) / 0.7
  near(o.sensible.at(-1), ua * surface)
  near(o.sensible.at(-1), 20 / (1 / ua + 1 / (3.45 * z.totalArea)))
  near(o.heatingKWh, o.sensible.reduce((a, b) => a + b, 0) / 1000)
  near(o.electricityKWh, o.heatingKWh / 3)
})

test('opposing thermostats transfer exactly wall UA times air difference', () => {
  const input = building(2, 24)
  for (const [i, z] of input.zones.entries()) {
    z.envelope = []
    z.sensible = 0
    z.dryKgPerS = 0
    z.initialMass = 20 + 10 * i
    z.control.heat = z.initialMass
    z.control.cool = z.initialMass
  }
  const [a, b] = run(input)
  for (let i = 0; i < 8760; i++) {
    near(a.wallGain[i], 80)
    near(b.wallGain[i], -80)
    near(a.sensible[i], -80)
    near(b.sensible[i], 80)
  }
  near(a.peakCoolingW, 130)
  near(a.latentKWh, 438)
  near(a.electricityKWh, a.coolingKWh / 4)
})

test('free room counts eligible and excluded hours without extrapolation', () => {
  for (const dry of [9, 10, 25, 33.5, 34]) {
    const input = building(1, dry)
    Object.assign(input.zones[0], {
      initialMass: dry, sensible: 0, control: { kind: 'free', adaptiveEligible: true }
    })
    const [z] = run(input)
    const eligible = dry >= 10 && dry <= 33.5
    assert.equal(z.adaptive.assessed, eligible ? 8592 : 0)
    assert.equal(z.adaptive.outsideRange, eligible ? 0 : 8592)
    assert.equal(z.adaptive.missingHistory, 168)
    assert.equal(z.adaptive.comfortable, dry === 25 ? 8592 : 0)
    assert.equal(z.above[0].hours, dry > 24 ? 8760 : 0)
    assert.equal(z.electricityKWh, 0)
  }
})

test('dynamic shared walls conserve heat and solar shading changes demand', () => {
  const input = building(3)
  const first = run(input)
  assert.deepEqual(first, run(input))
  for (let i = 0; i < 8760; i++) near(first.reduce((sum, z) => sum + z.wallGain[i], 0), 0)
  for (const z of input.zones) z.envelope[1].shaded = 1
  assert.ok(run(input)[0].coolingKWh < first[0].coolingKWh)
  assert.equal(first[0].adaptive.status, 'not assessed')
})

test('operative temperature weighs the mixed surface node, not a pure radiant one', () => {
  const input = building(1, 40)
  const [o] = run(input)
  const z = input.zones[0]
  // Recover the radiant temperature from the film constants: 9.1 = 2.5 convective + 6.6 radiant.
  const air = o.air.at(-1)
  const surface = (o.operative.at(-1) - 0.3 * air) / 0.7
  const radiant = (surface - 2.5 / 9.1 * air) * 9.1 / 6.6
  assert.equal(air, z.control.cool)
  assert.ok(Math.abs((air + radiant) / 2 - o.operative.at(-1)) < 0.02 * (surface - air) + 1e-9)
  assert.ok(o.operative.at(-1) > (air + surface) / 2)
})

test('a partition listed from both sides is refused', () => {
  const input = building(2)
  input.walls.push({ a: input.walls[0].b, b: input.walls[0].a, ua: 1 })
  assert.deepEqual(year(input), { status: 'not assessed', reason: 'duplicate wall' })
})

test('ground reflection reaches walls and never an upward roof', () => {
  const s = { east: 0, north: -0.6, up: 0.8 }
  const light = { dni: 500, dhi: 100 }
  const south = { area: 1, azimuth: 180, tilt: 90 }
  near(incident(s, south, light, 0.2) - incident(s, south, light), 0.2 * (100 + 500 * 0.8) / 2)
  const roof = { ...south, tilt: 0 }
  assert.equal(incident(s, roof, light, 0.2), incident(s, roof, light))
  const input = building(1)
  delete input.groundReflectance
  assert.deepEqual(year(input), { status: 'not assessed', reason: 'groundReflectance' })
})

test('missing data never earns a result', () => {
  for (const key of ['dry', 'rh', 'wind', 'dni', 'dhi']) {
    const input = building(1)
    delete input.weather[1][key]
    assert.deepEqual(year(input), { status: 'not assessed', reason: key + ' in weather hour 1' })
  }
  for (const key of ['dni', 'dhi']) {
    const input = building(1)
    input.weather[8759][key] = 9999
    assert.deepEqual(year(input), { status: 'not assessed', reason: key + ' in weather hour 8759' })
    input.weather[8759][key] = 1420
    assert.equal(year(input).status, 'assessed')
  }
  for (const shaded of [undefined, null, '0.3', NaN]) {
    const input = building(1)
    input.zones[0].envelope[1].shaded = shaded
    assert.deepEqual(year(input), { status: 'not assessed', reason: 'shaded' })
  }
  const input = building(1)
  input.zones[0].latent = []
  assert.deepEqual(year(input), { status: 'not assessed', reason: 'latent length' })
  input.weather.pop()
  assert.deepEqual(year(input), { status: 'not assessed', reason: 'weather length' })
})

test('a scheduled gain leaves stored heat after the pulse', () => {
  const input = building(1, 25)
  const z = input.zones[0]
  z.control = { kind: 'free', adaptiveEligible: false }
  z.sensible = new Float64Array(8760)
  z.sensible[1] = 1000
  const [o] = run(input)
  near(o.operative[0], 25)
  assert.ok(o.operative[1] > o.operative[2])
  assert.ok(o.operative[2] > 25)
  assert.equal(o.adaptive.ineligible, 8760)
})

test('wind and outdoor humidity drive sensible and latent load independently', () => {
  const input = building(1, 30)
  const z = input.zones[0]
  z.dryKgPerS = 0
  z.sensible = 0
  z.latent = 0
  z.initialMass = 26
  z.envelope = []
  input.weather[1].wind = 2
  z.control.maxRatio = 0
  const [o] = run(input)
  const ratio = humidityRatio(30, 0.5, input.site)
  near(o.latent[0], 0)
  near(o.sensible[1], -0.01 * (1006 + 1860 * ratio) * 4)
  near(o.latent[1], 0.01 * ratio * (2501000 + 1860 * 26))
})
