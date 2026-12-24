// Runs one climate: every dwelling, use and variant in both programs. Prints one JSON line for each pair.
// Usage: run.mjs <EnergyPlus folder> <work folder> <climate> [programs at a time] [mechanisms, choices, nodes or warm]
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { promisify } from 'node:util'
import { year } from 'aich-hvac'
import { readWeather } from '../hours/weather.mjs'
import { dwelling, dwellingNames, useNames } from './dwellings.mjs'
import { yearInput } from './mine.mjs'
import { energyPlusInput, outputs } from './plus.mjs'
import { trial } from './trial.mjs'
import * as studies from './variants.mjs'
import { changed, fetchCell, released, soilMonths } from './weather.mjs'

const [home, work, climate, wide = '2', study = 'mechanisms'] = process.argv.slice(2)
const variants = studies[study]
/** Changed engines and what `year` leaves out with each. */
const trials = {
  mechanisms: [['trial films'], ['trial films', '25 cm']], choices: [['trial films', '15 cm']],
  warm: [['trial films', 'cooling'], ['trial deep', 'cooling'], ['trial deep films', 'cooling'],
    ['trial films within', 'cooling']],
  nodes: [['trial deep'], ['trial deep films'], ['trial films'], ['trial films within']]
}[study]
const run = promisify(execFile)

function figures(heating, cooling, operative) {
  const total = zones => Array.from({ length: 8760 }, (_, i) => zones.reduce((sum, zone) => sum + zone[i], 0))
  const [heat, cool] = [total(heating), total(cooling)]
  const kWh = hours => Number((hours.reduce((sum, w) => sum + w, 0) / 1000).toFixed(1))
  const peak = hours => Number((hours.reduce((most, w) => Math.max(most, w), 0) / 1000).toFixed(4))
  return { heating: kWh(heat), heatingPeak: peak(heat), cooling: kWh(cool), coolingPeak: peak(cool),
    firstTenDays: kWh(heat.slice(0, 240)),
    warmHours: operative.map(zone => zone.reduce((count, t) => count + (t > 28 ? 1 : 0), 0)) }
}

async function reference(folder, epw, input, rooms) {
  mkdirSync(folder, { recursive: true })
  writeFileSync(`${folder}/in.epJSON`, JSON.stringify(input))
  await run(`${home}/energyplus`, ['-w', epw, '-d', `${folder}/out`, `${folder}/in.epJSON`], { maxBuffer: 1e9 })
  const csv = `${folder}/out/eplusout.csv`
  const [head, ...rows] = readFileSync(csv, 'utf8').trim().split(/\r?\n/).map(line => line.split(','))
  if (rows.length !== 8760) throw new Error(`${folder} has ${rows.length} hours`)
  const names = head.map(name => name.trim().replace(/ \[.*$/, '').toUpperCase())
  const series = (output, owner = ' unit') => rooms.map(({ name }) => {
    const at = names.indexOf(`${name}${owner}:${output}`.toUpperCase())
    if (at < 0) throw new Error(`no column for ${name}: ${output}`)
    return rows.map(row => Number(row[at]))
  })
  const found = figures(series(outputs.heating), series(outputs.cooling), series(outputs.operative, ''))
  unlinkSync(csv)
  return found
}

function own(solve, input) {
  const result = solve(input)
  if (result.status !== 'assessed') throw new Error(result.reason)
  return figures(result.zones.map(z => z.sensible.map(w => Math.max(0, w))),
    result.zones.map(z => z.sensible.map(w => Math.max(0, -w))), result.zones.map(z => z.operative))
}

const epws = new Map()
function weatherFor(source, off) {
  const kept = ['sun', 'sky'].filter(name => off.has(name))
  const key = kept.join(' ') || 'as it is'
  if (!epws.has(key)) {
    const file = `${work}/${climate} ${key}.epw`
    changed(source, file, new Set(kept))
    epws.set(key, { file, weather: readWeather(file) })
  }
  return epws.get(key)
}

/** EnergyPlus once for each set of things left out, `year` for every variant. */
function jobsOf(source, ground, name, use) {
  const house = dwelling(name, use)
  const done = new Map()
  const plus = off => {
    const key = [...off].sort().join(' ')
    if (!done.has(key)) {
      done.set(key, reference(`${work}/${climate} ${name} ${use} ${key}`, weatherFor(source, off).file,
        energyPlusInput(house, ground, off), house.rooms))
    }
    return done.get(key)
  }
  const mine = (off, solve) => own(solve, yearInput(house, weatherFor(source, off).weather, ground, off))
  const print = async (variant, off, solve, mineOff = off) => {
    const line = { climate, dwelling: name, use, variant, plus: await plus(off), mine: mine(mineOff, solve) }
    console.log(JSON.stringify(line))
  }
  return { print }
}

async function main() {
  mkdirSync(work, { recursive: true })
  const source = climate === 'Madrid' ? `${work}/madrid-source.epw` : `${home}/WeatherData/${released[climate]}.epw`
  if (climate === 'Madrid') await fetchCell('Madrid', source)
  const ground = soilMonths(readWeather(source).hours)
  const tasks = dwellingNames.flatMap(name => useNames.flatMap(use => {
    const { print } = jobsOf(source, ground, name, use)
    return [...Object.entries(variants).map(([variant, { plus, mine }]) =>
      () => print(variant, new Set(plus), year, new Set(mine))),
    ...trials.map(([one, ...extra]) => async () => print([one, ...extra].join(' '),
      new Set(extra.filter(name => name === 'cooling')), await trial(one), new Set(extra)))]
  }))
  const worker = async () => {
    for (let task = tasks.shift(); task; task = tasks.shift()) await task()
  }
  await Promise.all(Array.from({ length: Number(wide) }, worker))
}
await main()
