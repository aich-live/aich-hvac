// ASHRAE Handbook Fundamentals 2025, IP chapter 1, examples 1–3 and Table 2.
// Chart numbers from ASHRAE Fundamentals ch. 1 examples (subscription source).
// Convert inlet cfm to dry mass at inlet density. Compare against rounded chart readings.
import test from 'node:test'
import assert from 'node:assert/strict'
import { air, enthalpy, fromWetBulb, saturationPressure } from '../dist/index.js'

const sea = { pressure: 101325 }
const c = f => (f - 32) / 1.8
const cfm = 0.0004719474432
const btuPerLb = 2.326
const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, a + ' vs ' + b)

test('Example 1, chart state from dry and thermodynamic wet bulb', () => {
  const inlet = fromWetBulb(c(100), c(65), sea)
  near(inlet.humidityRatio, 0.00523, 0.0001)
  near(inlet.rh, 0.13, 0.005)
  near(inlet.dewPoint, c(40), 0.4)
  near(inlet.enthalpy, 51.45, 0.3)
  near(air(c(100), 0.13, sea).wetBulb, c(65), 0.2)
  near(1 / inlet.dryDensity, 14.22 * 0.062428, 0.005)
})

test('Example 2, constant moisture heating coil duty in kW', () => {
  const inlet = air(c(35), 1, sea)
  const mass = 20000 * cfm * inlet.dryDensity
  const duty = mass * (enthalpy(c(100), inlet.humidityRatio) - inlet.enthalpy)
  near(duty, 20000 / 12.55 / 60 * (28.77 - 13.01) * btuPerLb * 0.45359237, 3)
})

test('Example 3, cooling coil duty in refrigeration tons with condensate drain', () => {
  const inlet = air(c(85), 0.5, sea)
  const outlet = air(c(50), 1, sea)
  const mass = 10000 * cfm * inlet.dryDensity
  const drain = (inlet.humidityRatio - outlet.humidityRatio) * 4.186 * outlet.dry
  const tons = mass * (inlet.enthalpy - outlet.enthalpy - drain) / 3.51685
  const chart = 10000 / 14.01 * (34.62 - 20.30 - (0.01292 - 0.00766) * 18.07) / 200
  near(tons, chart, 0.5)
})

test('sea level saturated air, real gas table vs ideal approximation', () => {
  for (const [dry, w, density] of [[0, 0.00379, 0.08054], [10, 0.0076627, 0.07751],
    [20, 0.014761, 0.07455]]) {
    const state = air(dry, 1, { altitude: 0 })
    near(state.humidityRatio, w, 0.00008)
    near(state.density, density * 16.01846, 0.002)
    near(state.dewPoint, dry, 1e-8)
  }
})

test('ice, elevation, dry limit and invalid states', () => {
  near(saturationPressure(-20), 103.26, 0.1)
  near(air(20, 0, { altitude: 1000 }).pressure, 89875, 5)
  assert.equal(air(25, 0, sea).dewPoint, null)
  assert.throws(() => air(20, 50, sea), RangeError)
  assert.throws(() => fromWetBulb(25, 26, sea), RangeError)
  assert.throws(() => air(25, 0.5, { ...sea, altitude: 0 }), RangeError)
})
