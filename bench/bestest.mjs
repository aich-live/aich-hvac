// NREL/TP-472-6231, Tables 1-3 through 1-7, 1-14, 1-15 and 1-17.
// Historical program ranges from LBNL BESTEST Case600 and Case900 (see YEAR.md).
import { readFileSync } from 'node:fs'
import { year } from 'aich-hvac'

const weather = readFileSync(process.argv[2], 'utf8').trim().split('\n').slice(8).map(line => {
  const f = line.split(',').map(Number)
  return { dry: f[6], rh: f[8] / 100, dni: f[14], dhi: f[15], wind: f[21] }
})

function opaque(area, u, azimuth, tilt) {
  return { kind: 'opaque', area, u, azimuth, tilt, shaded: 0, film: 29.3, absorptance: 0.6 }
}

function example(id) {
  const heavy = id === 900
  const wall = heavy ? 0.512 : 0.514
  const wallMass = heavy ? 0.1 * 1400 * 1000 : 0.012 * 950 * 840
  const floorMass = heavy ? 0.08 * 1400 * 1000 : 0.025 * 650 * 1200
  const zone = {
    name: String(id), initialMass: 20, totalArea: 171.6, massArea: 159.6,
    capacity: 63.6 * wallMass + 48 * (floorMass + 0.01 * 950 * 840),
    sensible: 200, latent: 0, limits: [27], dryKgPerS: 18.44 / 1006, windKgPerM: 0,
    control: { kind: 'ideal', heat: 20, cool: 27, heatCOP: 1, coolCOP: 1, maxRatio: 1 },
    envelope: [
      opaque(21.6, wall, 0, 90), opaque(9.6, wall, 180, 90),
      opaque(16.2, wall, 90, 90), opaque(16.2, wall, 270, 90),
      opaque(48, 0.318, 0, 0), opaque(48, 0.039, 0, 180),
      { kind: 'glass', area: 12, azimuth: 180, tilt: 90, u: 3, shgc: 0.787, shaded: 0 }
    ]
  }
  const result = year({ weather, latitude: 39.8, longitude: -104.9, utcOffset: -7, groundReflectance: 0.2,
    site: { altitude: 1609 }, zones: [zone], walls: [] })
  if (result.status !== 'assessed') throw new Error(result.reason)
  return result.zones[0]
}

function compare(id, ranges) {
  const result = example(id)
  for (const [name, [min, max]] of Object.entries(ranges)) {
    const value = result[name]
    const within = value >= min && value <= max
    console.log({ id, name, value, min, max, within })
    if (!within) process.exitCode = 1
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
