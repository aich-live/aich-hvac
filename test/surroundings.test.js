// Optional descriptions of what lies outside each envelope path.
// Steady cases have a closed solution. Dynamic ones compare two descriptions of the same boundary.
import test from 'node:test'
import assert from 'node:assert/strict'
import { year } from 'aich-hvac'
import { forced, outsideFace, skyTemperatures } from '../dist/year/outside.js'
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
  for (const [temperature, reason] of [[undefined, 'temperature'], [null, 'temperature'], ['9', 'temperature'], [[1, 2, 3], 'temperature length'],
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

/** Film of an upright face in every hour of a steady wind from the north. */
function filmFacing(azimuth) {
  const weather = new Array(8760).fill({ dry: 10, rh: 0.5, wind: 6, dni: 0, dhi: 0, longwave: 300, windFrom: 0 })
  const { film } = outsideFace({ area: 1, azimuth, tilt: 90 }, { ...face, wind: 1 }, weather,
    { sky: skyTemperatures(weather, 101325), ...forced(weather) }, () => 0)
  return film.at(-1)
}

test('the film goes from windward to leeward without a jump as a face turns through the wind', () => {
  const [windward, leeward] = [filmFacing(0), filmFacing(180)]
  assert.ok(windward > leeward + 1)
  for (const side of [1, -1]) {
    const at = turn => filmFacing((360 + side * turn) % 360)
    assert.equal(at(79.9), windward)
    assert.equal(at(100.1), leeward)
    near(at(90), (windward + leeward) / 2, 0.05)
    for (const turn of [80, 90, 100]) near(at(turn - 1e-6), at(turn + 1e-6), 1e-5)
    let before = windward
    for (let turn = 80; turn <= 100; turn += 0.5) {
      assert.ok(at(turn) <= before && before - at(turn) < (windward - leeward) / 30)
      before = at(turn)
    }
  }
})

test('a house whose walls lie along the wind keeps its year when it turns by a millionth of a degree', () => {
  const heat = azimuth => {
    const input = outdoors(still(0), { wind: 8, longwave: 300, windFrom: 0 })
    Object.assign(input.zones[0].envelope[1], { azimuth, u: 5.8, film: 20 })
    return run(input)[0].heatingKWh
  }
  near(heat(90 - 1e-6) / heat(90 + 1e-6), 1, 1e-7)
})

test('the estimated sky meets the example of the EnergyPlus reference: 20 °C, dew point 10 °C, clear', () => {
  const rh = 0.52515
  const estimated = outdoors(still(20), { rh, cloud: 0 })
  const given = outdoors(still(20), { rh, longwave: 341.2 })
  near(run(estimated)[0].operative.at(-1), run(given)[0].operative.at(-1), 2e-3)
  assert.ok(run(outdoors(still(20), { rh, cloud: 1 }))[0].heatingKWh < run(given)[0].heatingKWh)
})

test('shelter from the sky lowers heating and sunlight on an opaque face lowers it as well', () => {
  const heat = (dni, change = {}, around = {}) => {
    const input = outdoors(building(1, 0), { longwave: 200, wind: 1, dhi: 0 })
    input.weather.forEach((w, i) => { w.dni = i % 24 === 12 ? dni : 0 })
    // Without the glass, sunlight reaches the room only through the opaque face.
    const [face] = input.zones[0].envelope.splice(0)
    input.zones[0].envelope.push(Object.assign(face, change))
    Object.assign(face.outside, around)
    return run(input)[0].heatingKWh
  }
  const dark = heat(0)
  assert.ok(heat(0, {}, { sky: 0 }) < dark)
  assert.ok(heat(500) < dark)
  assert.equal(heat(500, { absorptance: 0 }), dark)
})

/** How far a face is above the air at 10 °C, solved by bisection from the equations of the EnergyPlus reference. */
function balanced(tilt, { wind, longwave, heat, sky }) {
  const facing = Math.cos(tilt * Math.PI / 180)
  const t = 283.15
  const seen = ((1 + facing) / 2) ** 1.5 * sky
  const lost = warmer => {
    const cube = Math.abs(warmer) ** (1 / 3)
    // Warm faces that look up and cold ones that look down stir the air.
    const natural = tilt === 90 ? 1.31 * cube : (warmer > 0) === (tilt < 90)
      ? 9.482 * cube / (7.283 - Math.abs(facing)) : 1.81 * cube / (1.382 + Math.abs(facing))
    const convection = natural + 1.52 * (Math.hypot(natural, 3.26 * wind ** 0.89) - natural)
    const emitted = 0.9 * boltzmann * (t + warmer) ** 4
    const received = 0.9 * (seen * longwave + (1 - seen) * boltzmann * t ** 4)
    return convection * warmer + emitted - received
  }
  let [low, high] = [-60, 90]
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2
    if (lost(middle) < heat) low = middle
    else high = middle
  }
  return low
}

test('faces of every tilt take the temperature at which natural convection, wind and longwave balance', () => {
  for (const tilt of [0, 45, 90, 135, 180]) {
    for (const wind of [0, 3]) {
      for (const [heat, sky] of [[0, 1], [0, 0.5], [400, 1]]) {
        const weather = new Array(8760).fill({ dry: 10, rh: 0.5, wind, dni: 0, dhi: 0, longwave: 200, windFrom: 0 })
        const { outside } = outsideFace({ area: 1, azimuth: 0, tilt }, { ...face, wind: 1, sky }, weather,
          { sky: skyTemperatures(weather, 101325), ...forced(weather) }, () => heat)
        near(outside.at(-1) - 10, balanced(tilt, { wind, longwave: 200, heat, sky }), 0.02)
      }
    }
  }
})

test('sky values that no weather reaches are refused by name and hour', () => {
  for (const [fields, reason] of [[{ longwave: 9999 }, 'longwave'], [{ longwave: 0 }, 'longwave'],
    [{ longwave: undefined, cloud: 99 }, 'cloud'], [{ windFrom: 999 }, 'windFrom'],
    [{ longwave: undefined, cloud: 0.5, rh: 0 }, 'rh too low to estimate longwave']]) {
    const input = outdoors(building(1), { longwave: 300 })
    Object.assign(input.weather[7], fields)
    assert.deepEqual(year(input), { status: 'not assessed', reason: reason + ' in weather hour 7' })
  }
  run(outdoors(building(1), { longwave: 700 }))
  run(outdoors(building(1), { longwave: 300, rh: 0 }))
})

test('an outside face needs a sky, a film and values in range', () => {
  const refused = (change, reason) => {
    const input = outdoors(still(0), { longwave: 250 })
    change(input.zones[0].envelope[1], input)
    assert.deepEqual(year(input), { status: 'not assessed', reason })
  }
  refused((_, input) => { delete input.weather[5].longwave }, 'longwave or cloud in weather hour 5')
  refused(p => { delete p.film }, 'film')
  refused(p => { p.film = p.u }, 'resistance inside film')
  refused(p => { p.outside.sky = 2 }, 'outside sky')
  refused(p => { p.outside.roughness = 0.5 }, 'roughness')
  refused(p => { p.outside.wind = undefined }, 'outside wind')
  refused(p => { p.outside.emittance = 0 }, 'emittance')
})
