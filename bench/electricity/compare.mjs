// Two questions, answered on measured units: how well do four points give the others, and how far is the yearly
// electricity of a room from that of its rated COP. Usage: compare.mjs <EPW file> [EPW file ...]
import { year } from 'aich-hvac'
import { readWeather } from '../hours/weather.mjs'
import { dwelling, dwellingNames, heat, cool } from '../heating/dwellings.mjs'
import { yearInput } from '../heating/mine.mjs'
import { soilMonths } from '../heating/weather.mjs'
import { electricity, fit } from './lift.mjs'
import { celsius, indoor, units, watts } from './units.mjs'

const point = ([f, btu, cop]) => ({ outdoors: celsius(f), load: watts(btu), cop })
const percent = x => `${x < 0 ? '−' : '+'}${Math.abs(100 * x).toFixed(0)}`

function errors(points, power) {
  const all = points.map(p => power(p.outdoors, p.load) * p.cop / p.load - 1)
  const mean = all.reduce((sum, x) => sum + x, 0) / all.length
  return `${percent(mean)} | ${(100 * Math.sqrt(all.reduce((sum, x) => sum + x * x, 0) / all.length)).toFixed(0)}`
}

console.log('| Unit | | Mean % of four points | rms | Mean % of the rated COP | rms | rms of a fit to all |')
console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: |')
for (const [name, unit] of Object.entries(units)) {
  for (const kind of ['cooling', 'heating']) {
    const { points, declared, rated } = unit[kind]
    const all = points.map(point)
    const rest = all.filter((_, i) => !declared.includes(i))
    const [load, cop] = [watts(rated[1]), rated[2]]
    const few = fit(kind, indoor[kind], load, declared.map(i => all[i]))
    const every = fit(kind, indoor[kind], load, all)
    console.log(`| ${name} | ${kind} | ${errors(rest, few)} | ${errors(rest, (_, q) => q / cop)} | ` +
      `${errors(all, every).split(' | ')[1]} |`)
  }
}

console.log('\n| Weather | Room | Unit | | Heat, kWh | Largest W | kWh by rated COP | by SEER or HSPF | by four points | by all points | hours cycling % |')
console.log('| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
for (const file of process.argv.slice(2)) {
  const weather = readWeather(file)
  const place = file.split('/').at(-1).split('.')[0]
  for (const name of dwellingNames) {
    const result = year(yearInput(dwelling(name, 'household'), weather, soilMonths(weather.hours), new Set()))
    if (result.status !== 'assessed') throw new Error(result.reason)
    const [{ sensible }] = result.zones
    for (const kind of ['cooling', 'heating']) {
      const loads = Array.from(sensible, w => Math.max(0, kind === 'cooling' ? -w : w))
      const total = loads.reduce((sum, w) => sum + w, 0) / 1000
      if (total < 50) continue
      for (const [model, unit] of Object.entries(units)) {
        const { points, declared, rated, seasonal, least, cd } = unit[kind]
        const room = kind === 'cooling' ? cool : heat
        const all = points.map(point)
        const run = chosen => {
          const power = electricity(fit(kind, indoor[kind], watts(rated[1]), chosen), { least: watts(least), cd })
          return loads.reduce((sum, w, i) => sum + power(weather.hours[i].dry + indoor[kind] - room, w), 0) / 1000
        }
        const on = loads.filter(w => w > 0)
        console.log(`| ${place} | ${name} | ${model} | ${kind} | ${total.toFixed(0)} | ${Math.max(...loads).toFixed(0)} | ` +
          `${(total / rated[2]).toFixed(0)} | ${(total * 1000 / watts(1000) / seasonal).toFixed(0)} | ${run(declared.map(i => all[i])).toFixed(0)} | ${run(all).toFixed(0)} | ` +
          `${(100 * on.filter(w => w < watts(least)).length / on.length).toFixed(0)} |`)
      }
    }
  }
}
