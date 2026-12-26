// From `year` to EnergyPlus one step at a time, by the hour of the evening of the peak. Sensible cooling only.
// Usage: mechanism.mjs <folder of reference.mjs> <case id, such as "Madrid timber 60"...>
import { year } from 'aich-hvac'
import { readWeather } from '../hours/weather.mjs'
import { soilMonths } from '../heating/weather.mjs'
import { casesOf, yearInput } from './cases.mjs'
import { course, peak, reference, roomsOf, spread } from './figures.mjs'
import { resolved } from './resolved.mjs'
import { evening } from '../hours/rooms.mjs'

const [results, ...ids] = process.argv.slice(2)
const later = hour => evening(hour) && hour !== 18

/** What changes from one line to the next. */
const ladder = {
  'a store for each face, 10 cm, steps of ten minutes': { reach: 0.1 },
  '+ every layer resolved': {},
  '+ heat of the room air': { airHeat: true },
  '+ film by temperature difference': { airHeat: true, tarp: true }
}

const asRooms = list => list.map(({ sensible }) => ({ sensible: sensible.map(w => Math.max(0, -w)) }))
const middle = (rooms, plus) => {
  const ratios = rooms.map((room, i) => {
    const { at } = peak(plus[i], later, true)
    const [a, b] = [course(plus[i], at), course(room, at)]
    return a.map((w, k) => b[k] / w)
  })
  const top = rooms.map((room, i) => peak(room, later, true).watts / peak(plus[i], later, true).watts)
  const need = rooms.reduce((sum, r) => sum + r.sensible.reduce((a, b) => a + b, 0), 0) /
    plus.reduce((sum, r) => sum + r.sensible.reduce((a, b) => a + b, 0), 0)
  const hours = Array.from({ length: 13 }, (_, k) => spread(ratios.map(one => one[k]))[1].toFixed(2)).join(' ')
  return `${spread(top).map(x => x.toFixed(2)).join('/')} | need ${need.toFixed(2)} | ${hours}`
}

for (const id of ids) {
  const climate = id.split(' ')[0]
  const weather = readWeather(`${results}/${climate}.epw`)
  const one = casesOf(climate).find(each => each.id === id)
  const input = yearInput(one, weather, soilMonths(weather.hours), 'evening')
  const plus = reference(results, one, 'evening')
  const still = reference(results, one, 'evening', 'constant')
  console.log(`${id}: peak least/middle/most over EnergyPlus with TARP | middle room by hour from 18:00`)
  console.log(`  ${middle(roomsOf(year(input)), plus)} | year`)
  for (const [name, options] of Object.entries(ladder)) {
    const rooms = asRooms(resolved(one, input, options))
    console.log(`  ${middle(rooms, plus)} | ${name}`)
    if (name.endsWith('air')) console.log(`  ${middle(rooms, still)} |   the same over EnergyPlus with a constant film`)
  }
}
