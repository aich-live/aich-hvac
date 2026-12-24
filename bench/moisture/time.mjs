// Run time of `year` with and without the trial buffer, for one dwelling. Usage: time.mjs <weather file>
import { air, year } from 'aich-hvac'
import { readWeather } from '../hours/weather.mjs'
import { dwelling, dwellingNames } from '../heating/dwellings.mjs'
import { yearInput } from '../heating/mine.mjs'
import { soilMonths } from '../heating/weather.mjs'
import { humidity } from './buffer.mjs'
import { buffersOf, measuredBuffer } from './faces.mjs'

const weather = readWeather(process.argv[2])
const ground = soilMonths(weather.hours)
const outside = weather.hours.map(h => air(h.dry, h.rh, weather.site).humidityRatio)
const median = list => [...list].sort((a, b) => a - b)[list.length >> 1]

function timed(work) {
  work()
  return median(Array.from({ length: 9 }, () => {
    const from = performance.now()
    work()
    return performance.now() - from
  }))
}

for (const name of dwellingNames) {
  const house = dwelling(name, 'household')
  const input = yearInput(house, weather, ground, new Set())
  const { zones } = year(input)
  const extra = buffers => timed(() => zones.map((zone, i) => humidity(zone, { volume: house.rooms[i].volume,
    buffers: buffers(house, house.rooms[i]), flow: input.zones[i].dryKgPerS, outside, gain: 100, cools: () => true,
    cap: 0.0093, pressure: weather.site.pressure, start: 0.5 })))
  const base = timed(() => year(input))
  const [one, faces] = [extra(measuredBuffer('furnished')), extra(buffersOf)]
  console.log(`${name}: ${zones.length} rooms, year ${base.toFixed(0)} ms, one buffer +${one.toFixed(0)} ms ` +
    `(${(100 * one / base).toFixed(0)} %), every face +${faces.toFixed(0)} ms (${(100 * faces / base).toFixed(0)} %)`)
}
