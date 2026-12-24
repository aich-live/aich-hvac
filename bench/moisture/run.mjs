// One climate: every dwelling and schedule in EnergyPlus with two or more stores, in `year` as it is and with a
// buffer. Prints one JSON line for each. Usage: run.mjs <EnergyPlus folder> <work folder> <climate> [programs at a time]
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { promisify } from 'node:util'
import { air, year } from 'aich-hvac'
import { readWeather } from '../hours/weather.mjs'
import { cool, dwelling, dwellingNames } from '../heating/dwellings.mjs'
import { yearInput } from '../heating/mine.mjs'
import { fetchCell, soilMonths } from '../heating/weather.mjs'
import { humidity } from './buffer.mjs'
import { buffersOf, measuredBuffer } from './faces.mjs'
import { moistureOf } from './materials.mjs'
import { moistInput, outputs, runs, states } from './plus.mjs'

const [home, work, climate, wide = '3'] = process.argv.slice(2)
const stores = [15, 'depth', 10, 30, 1]
const run = promisify(execFile)
const vapourHeat = 2501000 + 1860 * 24

const sum = list => list.reduce((total, x) => total + x, 0)
const round = (x, digits = 1) => Number(x.toFixed(digits))

/** Figures of one room. `hours` holds W and shares by the hour. */
function figures({ sensible, latent, relative, air }) {
  const total = sensible.map((w, i) => w + latent[i])
  const most = (list, counts) => round(list.reduce((top, w, i) => counts(i % 24) ? Math.max(top, w) : top, 0), 0)
  const above = limit => relative.reduce((count, x) => count + (x > limit ? 1 : 0), 0)
  const later = hour => runs.evening(hour) && hour !== 18
  const byHour = list => Array.from({ length: 24 }, (_, h) =>
    round(sum(list.filter((_, i) => i % 24 === h)) / 365, 3))
  return { sensible: round(sum(sensible) / 1000), latent: round(sum(latent) / 1000), peak: most(total, () => true),
    latentPeak: most(latent, () => true), first: most(total, h => h === 18), firstLatent: most(latent, h => h === 18),
    later: most(total, later), above60: above(0.6), above80: above(0.8),
    meanHumidity: round(sum(relative) / relative.length, 4), meanAir: round(sum(air) / air.length, 2),
    day: { air: byHour(air), relative: byHour(relative), latent: byHour(latent) } }
}

async function reference(folder, epw, input, rooms) {
  mkdirSync(folder, { recursive: true })
  writeFileSync(`${folder}/in.epJSON`, JSON.stringify(input))
  const from = performance.now()
  await run(`${home}/energyplus`, ['-w', epw, '-d', `${folder}/out`, `${folder}/in.epJSON`], { maxBuffer: 1e9 })
    .catch(cause => { throw new Error(readFileSync(`${folder}/out/eplusout.err`, 'utf8').slice(0, 3000), { cause }) })
  const took = round((performance.now() - from) / 1000)
  const csv = `${folder}/out/eplusout.csv`
  const [head, ...rows] = readFileSync(csv, 'utf8').trim().split(/\r?\n/).map(line => line.split(','))
  if (rows.length !== 8760) throw new Error(`${folder} has ${rows.length} hours`)
  const names = head.map(name => name.trim().replace(/ \[.*$/, '').toUpperCase())
  const series = (owner, name) => {
    const at = names.indexOf(`${owner}:${name}`.toUpperCase())
    if (at < 0) throw new Error(`no column ${owner}:${name}`)
    return rows.map(row => Number(row[at]))
  }
  const found = rooms.map(({ name }) => figures({ sensible: series(`${name} unit`, outputs.sensible),
    latent: series(`${name} unit`, outputs.latent), air: series(name, states.air),
    relative: series(name, states.humidity).map(x => x / 100) }))
  unlinkSync(csv)
  return { took, rooms: found }
}

/** `year` with the moisture of the household and the unit's hours. */
function solved(house, weather, ground, schedule) {
  const input = yearInput(house, weather, ground, new Set(schedule === 'open' ? ['cooling'] : []))
  const maxRatio = air(cool, 0.5, weather.site).humidityRatio
  const setPoint = schedule === 'evening' ? Array.from({ length: 24 }, (_, h) => runs.evening(h) ? cool : null)
    : schedule === 'open' ? null : cool
  for (const [i, zone] of input.zones.entries()) {
    zone.latent = house.rooms[i].latent
    Object.assign(zone.control, { maxRatio, cool: setPoint })
  }
  const result = year(input)
  if (result.status !== 'assessed') throw new Error(result.reason)
  return { input, zones: result.zones }
}

function stored({ input, zones }, house, weather, schedule, buffers) {
  const outside = weather.hours.map(h => air(h.dry, h.rh, weather.site).humidityRatio)
  return zones.map((zone, i) => {
    const room = house.rooms[i]
    const found = humidity(zone, { volume: room.volume, buffers: buffers(house, room), flow: input.zones[i].dryKgPerS,
      outside, gain: room.latent, cools: runs[schedule], cap: input.zones[i].control.maxRatio,
      pressure: weather.site.pressure, start: 0.5 })
    return { ...found, air: zone.air, sensible: zone.sensible.map(w => Math.max(0, -w)) }
  })
}

const models = { bare: measuredBuffer('bare'), furnished: measuredBuffer('furnished'), faces: buffersOf,
  'air only': () => [] }

function mine(house, weather, ground, schedule) {
  const base = solved(house, weather, ground, schedule)
  const plain = base.zones.map(z => figures({ sensible: z.sensible.map(w => Math.max(0, -w)), latent: z.latent,
    relative: z.air.map(() => 0), air: z.air }))
  return { today: plain, ...Object.fromEntries(Object.entries(models).map(([name, buffers]) =>
    [name, stored(base, house, weather, schedule, buffers).map(figures)])) }
}

async function main() {
  mkdirSync(work, { recursive: true })
  const epw = `${work}/${climate}.epw`
  if (!existsSync(epw)) await fetchCell(climate, epw)
  const weather = readWeather(epw)
  const ground = soilMonths(weather.hours)
  const tasks = dwellingNames.flatMap(name => Object.keys(runs).flatMap(schedule => {
    const house = dwelling(name, 'household')
    const kg = moistureOf(house.people) / 86400
    for (const room of house.rooms) room.latent = kg * vapourHeat * room.floor / house.area
    const line = { climate, dwelling: name, schedule }
    return [async () => console.log(JSON.stringify({ ...line, mine: mine(house, weather, ground, schedule) })),
      ...stores.map(kind => async () => console.log(JSON.stringify({ ...line, store: kind,
        ...await reference(`${work}/${climate} ${name} ${schedule} ${kind}`, epw,
          moistInput(house, weather, ground, schedule, kind), house.rooms) })))]
  }))
  const worker = async () => { for (let task = tasks.shift(); task; task = tasks.shift()) await task() }
  await Promise.all(Array.from({ length: Number(wide) }, worker))
}
await main()
