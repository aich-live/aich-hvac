// After npm run build, run node bench/site.mjs from the repository root.
// Use the same default inputs and result projection as the browser worker.
import assert from 'node:assert/strict'
import { cpus, arch, platform } from 'node:os'
import { performance } from 'node:perf_hooks'
import { air, enthalpy, fromWetBulb, ventilation } from '../dist/index.js'
import { calculate } from '../site/house.mjs'

function agreement() {
  const sea = { pressure: 101325 }
  const c = f => (f - 32) / 1.8
  const cfm = 0.0004719474432
  const flow = ventilation(185.80608, { bedrooms: 3 }).lps
  const humidity = fromWetBulb(c(100), c(65), sea).humidityRatio
  const cold = air(c(35), 1, sea)
  const heating = 20000 * cfm * cold.dryDensity * (enthalpy(c(100), cold.humidityRatio) - cold.enthalpy)
  const inlet = air(c(85), 0.5, sea)
  const outlet = air(c(50), 1, sea)
  const drain = (inlet.humidityRatio - outlet.humidityRatio) * 4.186 * outlet.dry
  const cooling = 10000 * cfm * inlet.dryDensity * (inlet.enthalpy - outlet.enthalpy - drain) / 3.51685
  const checks = [
    ['Outdoor air (L/s)', flow, 90 * 0.4719474432, 1e-9, 5],
    ['Humidity ratio (kg/kg)', humidity, 0.00523, 0.0001, 6],
    ['Heating (kW)', heating, 20000 / 12.55 / 60 * (28.77 - 13.01) * 2.326 * 0.45359237, 3, 2],
    ['Cooling (refrigeration tons)', cooling,
      10000 / 14.01 * (34.62 - 20.30 - (0.01292 - 0.00766) * 18.07) / 200, 0.5, 2]
  ]
  return checks.map(([name, value, target, tolerance, digits]) => {
    assert.ok(Math.abs(value - target) <= tolerance, name)
    return `| ${name} | ${value.toFixed(digits)} | ${target.toFixed(digits)} | ${tolerance} |`
  })
}

function sample(duration) {
  const start = performance.now()
  let elapsed = 0
  let count = 0
  do {
    const result = calculate()
    assert.ok(Number.isFinite(result.peak) && result.peak > 0)
    count++
    elapsed = performance.now() - start
  } while (elapsed < duration)
  return elapsed / count
}

const rows = agreement()
sample(3000)
const batches = Array.from({ length: 57 }, () => sample(1000)).sort((a, b) => a - b)
const median = batches[28]
const workload = "Six rooms, hourly loads, outdoor air and AC selection"
console.log(`One thread on ${cpus()[0].model.trim()} (${platform()} ${arch()}), Node.js ${process.version}.

| Workload | Median ms/day | Median days/s |
| --- | ---: | ---: |
| ${workload} | ${median.toFixed(4)} | ${(1000 / median).toFixed(2)} |

| Worked example | Calculated | Reference | Tolerance |
| --- | ---: | ---: | ---: |
${rows.join('\n')}`)
