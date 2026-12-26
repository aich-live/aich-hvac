// `year` as it is beside EnergyPlus: peaks after the first hour, peaks of cooling in every hour, yearly need and the
// course of the evening of the peak. Usage: reproduce.mjs <folder of reference.mjs> <climate...>
import { year } from 'aich-hvac'
import { readWeather } from '../hours/weather.mjs'
import { soilMonths } from '../heating/weather.mjs'
import { casesOf, climates, yearInput } from './cases.mjs'
import { course, figures, reference, roomsOf, settledPeak, spelled, spread } from './figures.mjs'

const [results, ...chosen] = process.argv.slice(2)

/** Pairs of rooms, EnergyPlus and `year`, for one group of buildings, schedule and film of EnergyPlus. */
function pairs(cases, weather, ground, schedule, films, reach) {
  return cases.flatMap(one => {
    const mine = roomsOf(year(yearInput(one, weather, ground, schedule, reach)))
    return reference(results, one, schedule, films).map((plus, i) => [plus, mine[i], one])
  })
}

const over = (list, key) => spelled(list.map(([plus, mine]) => figures(mine)[key] / figures(plus)[key]))
const sum = (list, key) => {
  const [a, b] = [0, 1].map(side => list.reduce((all, pair) => all + figures(pair[side])[key], 0))
  return `${a.toFixed(0)} ${(100 * (b / a - 1)).toFixed(1)} %`
}

function middleCourse(list) {
  const ratios = list.map(([plus, mine]) => {
    const { at } = settledPeak(plus)
    const [a, b] = [course(plus, at), course(mine, at)]
    return a.map((watts, k) => b[k] / watts)
  })
  return Array.from({ length: 13 }, (_, k) => spread(ratios.map(one => one[k]).filter(Number.isFinite))[1].toFixed(2)).join(' ')
}

for (const climate of chosen) {
  const weather = readWeather(`${results}/${climate}.epw`)
  const ground = soilMonths(weather.hours)
  const all = casesOf(climate)
  const groups = climates.dwelling.includes(climate) ? { dwellings: all, ...Object.groupBy(all, one => one.building) }
    : Object.groupBy(all, one => one.shell)
  for (const [label, cases] of Object.entries(groups)) {
    const nights = pairs(cases, weather, ground, 'evening', 'TARP')
    const still = pairs(cases, weather, ground, 'evening', 'constant')
    const days = pairs(cases, weather, ground, 'all', 'TARP')
    console.log(`${climate} ${label}, ${nights.length} rooms`)
    console.log(`  evening peak ${over(nights, 'later')} | sensible ${over(nights, 'dry')} | constant film in EnergyPlus ` +
      `${over(still, 'later')} | sensible ${over(still, 'dry')} | every hour ${over(days, 'any')}`)
    console.log(`  evening need, kWh: cooling ${sum(nights, 'cooling')}, heating ${sum(nights, 'heating')} | every hour: ` +
      `cooling ${sum(days, 'cooling')}, heating ${sum(days, 'heating')}`)
    console.log(`  course, sensible: ${middleCourse(nights)}`)
    console.log(`  constant film:    ${middleCourse(still)}`)
  }
}
