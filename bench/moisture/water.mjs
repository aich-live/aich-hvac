// The water that EnergyPlus reports as taken out of one room beside the water that came in, for its solutions of the
// air. Singapore, evening cooling. Usage: water.mjs <EnergyPlus folder> <work folder>
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readWeather } from '../hours/weather.mjs'
import { dwelling } from '../heating/dwellings.mjs'
import { fetchCell, soilMonths } from '../heating/weather.mjs'
import { moistureOf } from './materials.mjs'
import { moistInput, outputs, states } from './plus.mjs'

const [home, work] = process.argv.slice(2)
mkdirSync(work, { recursive: true })
const epw = `${work}/Singapore.epw`
if (!existsSync(epw)) await fetchCell('Singapore', epw)
const weather = readWeather(epw)
const ground = soilMonths(weather.hours)
const house = dwelling('timber 60', 'household')
for (const room of house.rooms) {
  room.latent = moistureOf(house.people) / 86400 * (2501000 + 1860 * 24) * room.floor / house.area
}
const [{ name, latent: gain }] = house.rooms
const sum = list => list.reduce((total, x) => total + x, 0)

function solve(store, algorithm, steps) {
  const input = moistInput(house, weather, ground, 'evening', store)
  input.ZoneAirHeatBalanceAlgorithm = { all: { algorithm } }
  input.Timestep.step.number_of_timesteps_per_hour = steps
  const folder = `${work}/water ${store} ${algorithm} ${steps}`
  mkdirSync(folder)
  writeFileSync(`${folder}/in.epJSON`, JSON.stringify(input))
  execFileSync(`${home}/energyplus`, ['-w', epw, '-d', `${folder}/out`, `${folder}/in.epJSON`], { stdio: 'ignore' })
  const [head, ...rows] = readFileSync(`${folder}/out/eplusout.csv`, 'utf8').trim().split(/\r?\n/)
    .map(line => line.split(','))
  const names = head.map(text => text.trim().replace(/ \[.*$/, '').toUpperCase())
  return (owner, output) => {
    const at = names.indexOf(`${owner}:${output}`.toUpperCase())
    if (at < 0) throw new Error(`no column ${owner}:${output}`)
    return rows.map(row => Number(row[at]))
  }
}

console.log('| Air holds | Solution | Steps an hour | Reported, kWh | Came in, kWh | First hour, W |' +
  ' Less the excess, W |')
console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: |')
for (const [store, algorithm, steps] of [[1, 'ThirdOrderBackwardDifference', 6], [1, 'AnalyticalSolution', 6],
  [1, 'AnalyticalSolution', 60], [15, 'ThirdOrderBackwardDifference', 6], [15, 'AnalyticalSolution', 6],
  [15, 'EulerMethod', 6]]) {
  const series = solve(store, algorithm, steps)
  const out = series(`${name} unit`, outputs.latent)
  const net = (sum(series(name, states.leaksIn)) - sum(series(name, states.leaksOut))) / 3600 + gain * 8760
  const first = sum(out.filter((_, i) => i % 24 === 18)) / 365
  const cells = [sum(out) / 1000, net / 1000, first, first - (sum(out) - net) / 365].map(x => x.toFixed(0))
  console.log(`| ${[store, algorithm, steps, ...cells].join(' | ')} |`)
}
