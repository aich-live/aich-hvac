// Cooling from 18:00 to 07:00 beside cooling in every hour, in EnergyPlus and in `year`.
// Usage: compare.mjs <EnergyPlus folder> <work folder>
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { year } from 'aich-hvac'
import { energyPlusInput, outputs } from './energyplus.mjs'
import { buildings, evening, shells } from './rooms.mjs'
import { readWeather } from './weather.mjs'
import { yearInput } from './year.mjs'

const [home, work] = process.argv.slice(2)
if (!home || !work) throw new Error('Usage: compare.mjs <EnergyPlus folder> <work folder>')
const climates = { Tampa: 'USA_FL_Tampa.Intl.AP.722110_TMY3',
  Chicago: 'USA_IL_Chicago-OHare.Intl.AP.725300_TMY3', Golden: 'USA_CO_Golden-NREL.724666_TMY3' }
const start = 18

function reference(folder, epw, input, rooms) {
  mkdirSync(folder, { recursive: true })
  writeFileSync(`${folder}/in.epJSON`, JSON.stringify(input, null, 1))
  execFileSync(`${home}/energyplus`, ['-w', epw, '-d', `${folder}/out`, `${folder}/in.epJSON`],
    { stdio: 'ignore' })
  const [head, ...rows] = readFileSync(`${folder}/out/eplusout.csv`, 'utf8').trim().split(/\r?\n/)
    .map(line => line.split(','))
  if (rows.length !== 8760) throw new Error(`${folder} has ${rows.length} hours`)
  const names = head.map(name => name.trim().replace(/ \[.*$/, '').toUpperCase())
  const series = (owner, name) => {
    const at = names.indexOf(`${owner}:${name}`.toUpperCase())
    if (at < 0) throw new Error(`no column ${owner}:${name}`)
    return rows.map(row => Number(row[at]))
  }
  return rooms.map(({ name }) => ({ name, air: series(name, outputs.air),
    sensible: series(`${name} unit`, outputs.sensible), latent: series(`${name} unit`, outputs.latent) }))
}

function own(input) {
  const result = year(input)
  if (result.status !== 'assessed') throw new Error(result.reason)
  return result.zones.map(({ name, air, sensible, latent }) => ({ name, air, latent,
    sensible: sensible.map(watts => Math.max(0, -watts)) }))
}

/** The same input with none of the optional ones. */
function plain(input) {
  const zones = input.zones.map(zone => ({ ...zone,
    envelope: zone.envelope.map(({ outside, incidence, ...path }) => path) }))
  return { ...input, skyLight: 'even', zones, walls: input.walls.map(({ a, b, ua }) => ({ a, b, ua })) }
}

const total = (zone, i) => zone.sensible[i] + zone.latent[i]

/** The highest hour among the hours of the day that `counts` picks, in watts, with its index. */
function peak(zone, counts, load = total) {
  let best = { watts: 0, at: -1 }
  for (let i = 0; i < 8760; i++) {
    const watts = counts(i % 24) ? load(zone, i) : 0
    if (watts > best.watts) best = { watts, at: i }
  }
  return best
}

const percent = (a, b) => `${a >= b ? '+' : '−'}${Math.abs(100 * (a / b - 1)).toFixed(0)}`

/** `days` holds the zone cooled all day, `nights` the zone cooled in the evening: EnergyPlus, `year` and
 * `year` without its optional inputs. */
function row(label, days, nights) {
  const settled = hour => evening(hour) && hour !== start
  const find = (zones, counts, load) => zones.map(zone => peak(zone, counts, load))
  const all = find(days, () => true)
  const later = find(nights, settled)
  const first = find(nights, hour => hour === start)
  const dry = find(nights, hour => hour === start, (zone, i) => zone.sensible[i])
  const energy = nights.map(zone => zone.sensible.reduce((sum, _, i) => sum + total(zone, i), 0))
  const over = (found, k = 1) => percent(found[k].watts, found[0].watts)
  const ratio = k => (later[k].watts / all[k].watts).toFixed(2)
  const cells = [label, all[0].watts.toFixed(0), over(all), over(all, 2), later[0].watts.toFixed(0),
    over(later), over(later, 2), ratio(0), ratio(1), first[0].watts.toFixed(0), over(first), over(dry),
    percent(energy[1], energy[0])]
  console.log(`| ${cells.join(' | ')} |`)
  return Number(((later[1].watts / later[0].watts - 1) * 100).toFixed(2))
}

function compare(climate, building, shell) {
  const epw = `${home}/WeatherData/${climates[climate]}.epw`
  const weather = readWeather(epw)
  const { rooms } = buildings[building]
  const solve = hourly => {
    const folder = `${work}/${climate}.${building}.${shell}.${hourly ? 'evening' : 'all'}`
    const plus = reference(folder, epw, energyPlusInput(buildings[building], shell, weather, hourly), rooms)
    const input = yearInput(buildings[building], shells[shell], weather, hourly)
    const mine = own(input)
    const bare = own(plain(input))
    return rooms.map((_, i) => [plus[i], mine[i], bare[i]])
  }
  const all = solve(false)
  const nights = solve(true)
  for (const zone of nights.flat()) {
    if (peak(zone, hour => !evening(hour)).watts > 0) throw new Error(`${zone.name} is cooled while off`)
  }
  return rooms.map(({ name }, i) => row(`${climate} ${shell} ${name}`, all[i], nights[i]))
}

console.log('Watts of EnergyPlus, percent by which `year` differs, and the evening peak over the all-day one.')
console.log('| Zone | All day, W | % | % plain | Evening from 19:00, W | % | % plain | Ratio | `year` |' +
  ' First hour, W | % | % sensible | Evening energy % |')
console.log('| --- |' + ' ---: |'.repeat(12))
const misses = Object.keys(climates).flatMap(climate => Object.keys(shells).flatMap(shell =>
  Object.keys(buildings).flatMap(building => compare(climate, building, shell))))
const outside = misses.filter(value => value < -5 || value > 15)
console.log(`${misses.length} zones, ${outside.length} outside −5 to +15 %`)
if (outside.length) process.exitCode = 1
