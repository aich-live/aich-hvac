// Peaks of `year` by kind of room, with `capacity` to 10 and to 25 cm: percent from EnergyPlus, least to most.
// Then each dwelling as a whole with cooling in every hour: EnergyPlus and the percent by which `year` differs.
// Usage: kinds.mjs <folder of reference.mjs>
import { year } from 'aich-hvac'
import { soilMonths } from '../heating/weather.mjs'
import { readWeather } from '../hours/weather.mjs'
import { casesOf, climates, yearInput } from './cases.mjs'
import { figures, reference, roomsOf, spread } from './figures.mjs'

const [results] = process.argv.slice(2)
const kindOf = ({ kind, building, shell }) => kind === 'dwelling'
  ? building.startsWith('timber') ? 'timber dwelling' : 'masonry and concrete dwellings'
  : shell === 'thick' ? 'simple, 20 cm of masonry' : 'simple, no mass beyond 10 cm'

/** The rooms of a dwelling as one. */
const whole = rooms => Object.fromEntries(['heating', 'sensible', 'latent'].map(key =>
  [key, rooms[0][key].map((_, i) => rooms.reduce((sum, room) => sum + room[key][i], 0))]))

const over = (mine, plus) => `${(100 * (mine / plus - 1)).toFixed(1)} %`
function dwellingLine(id, plus, mine) {
  const [a, b] = [plus, mine].map(rooms => figures(whole(rooms)))
  return `${id}: peak ${(a.any / 1000).toFixed(2)} kW ${over(b.any, a.any)}, a year ${a.cooling.toFixed(0)} kWh ` +
    over(b.cooling, a.cooling)
}

const found = {}
const dwellings = []
function add(label, column, mine, plus) {
  const list = (found[label] ??= {})[column] ??= []
  list.push(100 * (mine / plus - 1))
}

for (const climate of Object.values(climates).flat()) {
  const weather = readWeather(`${results}/${climate}.epw`)
  const ground = soilMonths(weather.hours)
  for (const one of casesOf(climate)) {
    for (const [schedule, key] of [['evening', 'later'], ['all', 'any']]) {
      const plus = reference(results, one, schedule)
      for (const reach of [10, 25]) {
        const column = `${schedule} ${reach} cm`
        const mine = roomsOf(year(yearInput(one, weather, ground, schedule, reach)))
        mine.forEach((room, i) => add(kindOf(one), column, figures(room)[key], figures(plus[i])[key]))
        if (one.kind === 'dwelling' && column === 'all 10 cm') dwellings.push(dwellingLine(one.id, plus, mine))
      }
    }
  }
}
for (const [label, columns] of Object.entries(found)) {
  console.log(label, Object.values(columns)[0].length)
  for (const [column, list] of Object.entries(columns)) {
    console.log(`  ${column}: ${spread(list).map(x => x.toFixed(1)).join(' / ')}`)
  }
}
console.log(dwellings.join('\n'))
