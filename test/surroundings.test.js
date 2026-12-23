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
  Object.assign(input.zones[0], { dryKgPerS: 0, windKgPerM: 0, sensible: 0, latent: 0 })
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

const face = { roughness: 1.52, emittance: 0.9, wind: 0.5, sky: 1 }
const boltzmann = 5.6697e-8

function outdoors(input, fields) {
  for (const w of input.weather) Object.assign(w, fields)
  for (const p of input.zones[0].envelope) Object.assign(p, { film: 20, outside: { ...face } })
  return input
}

test('under a sky at air temperature the film is wind over a rough face plus blackbody exchange', () => {
  const t = 283.15
  const input = outdoors(still(10), { wind: 4, windFrom: 0, longwave: boltzmann * t ** 4 })
  const z = input.zones[0]
  z.envelope.pop()
  const film = 1.52 * 3.26 * 2 ** 0.89 + 4 * 0.9 * boltzmann * t ** 3
  const ua = 30 / (1 / 0.4 - 1 / 20 + 1 / film)
  near(run(input)[0].sensible.at(-1), 10 / (1 / ua + 1 / (3.45 * z.totalArea)), 1e-3)
})

test('a leeward face loses less than a windward one and an unknown direction lies between', () => {
  const heat = windFrom => {
    const input = outdoors(still(0), { wind: 8, longwave: 300, windFrom })
    Object.assign(input.zones[0].envelope[1], { azimuth: 0, u: 5.8, film: 20 })
    return run(input)[0].heatingKWh
  }
  assert.ok(heat(180) < heat(undefined) && heat(undefined) < heat(0))
})

test('the estimated sky meets the example of the EnergyPlus reference: 20 °C, dew point 10 °C, clear', () => {
  const rh = 0.52515
  const estimated = outdoors(still(20), { rh, cloud: 0 })
  const given = outdoors(still(20), { rh, longwave: 341.2 })
  near(run(estimated)[0].operative.at(-1), run(given)[0].operative.at(-1), 2e-3)
  assert.ok(run(outdoors(still(20), { rh, cloud: 1 }))[0].heatingKWh < run(given)[0].heatingKWh)
})

test('shelter from the sky lowers heating and sunlight on an opaque face lowers it as well', () => {
  const heat = change => {
    const input = outdoors(building(1, 0), { longwave: 200, wind: 1, dhi: 0 })
    change(input.zones[0].envelope[0], input)
    return run(input)[0].heatingKWh
  }
  const open = heat(() => {})
  assert.ok(heat(p => { p.outside.sky = 0 }) < open)
  assert.ok(heat((_, input) => input.weather.forEach((w, i) => { w.dni = i % 24 === 12 ? 500 : 0 })) < open)
})

test('an outside face needs a sky, a film and values in range', () => {
  const refused = (change, reason) => {
    const input = outdoors(still(0), { longwave: 250 })
    change(input.zones[0].envelope[1], input)
    assert.deepEqual(year(input), { status: 'not assessed', reason })
  }
  refused((_, input) => { delete input.weather[5].longwave }, 'longwave or cloud')
  refused(p => { delete p.film }, 'film')
  refused(p => { p.film = p.u }, 'resistance inside film')
  refused(p => { p.outside.sky = 2 }, 'outside sky')
  refused(p => { p.outside.roughness = 0.5 }, 'roughness')
  refused(p => { p.outside.wind = undefined }, 'outside wind')
})
