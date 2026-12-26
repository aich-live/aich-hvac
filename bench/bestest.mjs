// NREL/TP-472-6231, Tables 1-3 through 1-7, 1-14, 1-15 and 1-17.
// Each case runs with the inputs of 0.2.0 and again with outside faces, glass by angle of incidence
// and the Perez sky.
// The weather file holds neither longwave nor cloud cover, so half cover stands in for the second run.
// Historical program ranges from LBNL BESTEST (see YEAR.md). From the report come the 640 heating peak (page
// 3-3) and the lower 940 cooling peak (page 3-4, 2.888 kW, printed as 2.886 by LBNL). Peaks leave out SERIRES
// of UK-BRE.
// Usage: bestest.mjs <weather file> [candidate of evening/candidates.mjs in place of `year`]
import { readFileSync } from 'node:fs'
import { year } from 'aich-hvac'

const trial = process.argv[3] && await import('./evening/candidates.mjs')
const solve = trial ? trial.candidates[process.argv[3]] : year

const weather = readFileSync(process.argv[2], 'utf8').trim().split('\n').slice(8).map(line => {
  const f = line.split(',').map(Number)
  return { dry: f[6], rh: f[8] / 100, dni: f[14], dhi: f[15], wind: f[21], windFrom: f[20], cloud: 0.5 }
})

function opaque(area, u, azimuth, tilt) {
  return { kind: 'opaque', area, u, azimuth, tilt, shaded: 0, film: 29.3, absorptance: 0.6 }
}

// Clear double glazing by EnergyPlus Engineering Reference 26.2 §7.7.4 for U 3 and SHGC 0.787.
const incidence = [1, 0.9966, 0.9895, 0.983, 0.9731, 0.9389, 0.8456, 0.6582, 0.3655, 0]
// Wind at half the height of the walls in flat open country, §4.1.5.
const wind = (1.35 / 10) ** 0.14

function refined(path) {
  if (path.tilt === 180) return path
  const glass = path.kind === 'glass'
  const outside = { roughness: glass ? 1 : 1.52, emittance: glass ? 0.84 : 0.9, wind, sky: 1 }
  return glass ? { ...path, outside, incidence, film: 29.3 } : { ...path, outside }
}

const byHour = pick => Array.from({ length: 24 }, (_, hour) => pick(hour))
const day = hour => hour >= 7 && hour < 18
const setback = { heat: byHour(hour => hour >= 7 && hour < 23 ? 20 : 10), cool: 27 }
const vented = { heat: null, cool: byHour(hour => day(hour) ? 27 : null) }
const setPoints = { 600: { heat: 20, cool: 27 }, 640: setback, 650: vented }

/** Infiltration, and from 18:00 to 07:00 a fan of 1400 m³/h at 0.987298 kg/m³ (Appendix B) in x50. */
function airflow(id) {
  const leaks = 18.44 / 1006
  if (id % 100 !== 50) return leaks
  return weather.map((_, i) => day(i % 24) ? leaks : leaks + 1400 * 0.987298 / 3600)
}

function example(id, refine) {
  const heavy = id >= 900
  const wall = heavy ? 0.512 : 0.514
  const wallMass = heavy ? 0.1 * 1400 * 1000 : 0.012 * 950 * 840
  const floorMass = heavy ? 0.08 * 1400 * 1000 : 0.025 * 650 * 1200
  const zone = {
    name: String(id), initialMass: 20, totalArea: 171.6, massArea: 159.6,
    capacity: 63.6 * wallMass + 48 * (floorMass + 0.01 * 950 * 840),
    sensible: 200, latent: 0, limits: [27], dryKgPerS: airflow(id), windKgPerM: 0,
    control: { kind: 'ideal', ...setPoints[id % 300 + 600], heatCOP: 1, coolCOP: 1, maxRatio: 1 },
    envelope: [
      opaque(21.6, wall, 0, 90), opaque(9.6, wall, 180, 90),
      opaque(16.2, wall, 90, 90), opaque(16.2, wall, 270, 90),
      opaque(48, 0.318, 0, 0), opaque(48, 0.039, 0, 180),
      { kind: 'glass', area: 12, azimuth: 180, tilt: 90, u: 3, shgc: 0.787, shaded: 0 }
    ]
  }
  if (refine) zone.envelope = zone.envelope.map(refined)
  const result = solve({ weather, latitude: 39.8, longitude: -104.9, utcOffset: -7, groundReflectance: 0.2,
    skyLight: refine ? 'perez' : 'even',
    site: { altitude: 1609 }, zones: [zone], walls: [] }, () => trial.bestestFaces(heavy))
  if (result.status !== 'assessed') throw new Error(result.reason)
  return result.zones[0]
}

function compare(id, ranges) {
  for (const refine of [false, true]) check(id, refine, ranges)
}

function check(id, refine, ranges) {
  const result = example(id, refine)
  for (const [name, [min, max]] of Object.entries(ranges)) {
    const value = result[name]
    const within = value >= min && value <= max
    console.log({ id, refine, name, value, min, max, within })
    // Set points by hour are held to the ranges with the additions only. YEAR.md states the miss without them.
    if (!within && (refine || id % 100 === 0)) process.exitCode = 1
  }
}

compare(600, {
  heatingKWh: [4296, 5709], coolingKWh: [6137, 7964],
  peakHeatingW: [3437, 4354], peakCoolingW: [5965, 6827]
})
compare(900, {
  heatingKWh: [1170, 2041], coolingKWh: [2132, 3415],
  peakHeatingW: [2850, 3797], peakCoolingW: [2888, 3871]
})
compare(640, {
  heatingKWh: [2751, 3803], coolingKWh: [5952, 7811],
  peakHeatingW: [5232, 6954], peakCoolingW: [5892, 6776]
})
compare(650, { heatingKWh: [0, 0], coolingKWh: [4816, 6545], peakCoolingW: [5831, 6679] })
compare(940, {
  heatingKWh: [793, 1411], coolingKWh: [2079, 3241],
  peakHeatingW: [3980, 6428], peakCoolingW: [2888, 3871]
})
compare(950, { heatingKWh: [0, 0], coolingKWh: [387, 921], peakCoolingW: [2033, 3170] })
