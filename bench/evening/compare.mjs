// The candidates beside EnergyPlus by the figures that decide, for the rooms of development or those held back.
// Usage: compare.mjs <folder of reference.mjs> <development or held> [constant, for EnergyPlus with a constant film]
import { year } from 'aich-hvac'
import { readWeather } from '../hours/weather.mjs'
import { soilMonths } from '../heating/weather.mjs'
import { candidates, facesOf } from './candidates.mjs'
import { casesOf, climates, yearInput } from './cases.mjs'
import { course, figures, reference, roomsOf, settledPeak, spread } from './figures.mjs'

const [results, set, films = 'TARP'] = process.argv.slice(2)
const developed = one => one.climate === 'Tampa' ||
  (one.climate !== 'Stockholm' && one.kind === 'dwelling' && !one.building.startsWith('concrete'))
const cases = Object.values(climates).flat().flatMap(casesOf).filter(one => developed(one) === (set === 'development'))

const runs = { ...Object.fromEntries(Object.entries(candidates).map(([name, solve]) => [name, { solve, reach: 10 }])),
  'capacity to 25 cm': { solve: year, reach: 25 } }

const mean = list => list.reduce((sum, x) => sum + x, 0) / list.length
const gap = (mine, plus) => 100 * (mine / plus - 1)
const signed = x => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(1)}`
const span = gaps => `${spread(gaps).map(signed).join(' / ')}, mean ${mean(gaps.map(Math.abs)).toFixed(1)}`
const outside = gaps => gaps.filter(x => x < -5 || x > 15).length

const weathers = new Map()
function weatherOf(climate) {
  if (!weathers.has(climate)) {
    const weather = readWeather(`${results}/${climate}.epw`)
    weathers.set(climate, { weather, ground: soilMonths(weather.hours) })
  }
  return weathers.get(climate)
}

/** Gaps of one run in every building: rooms for the peaks, buildings for the need. */
function gapsOf({ solve, reach }) {
  const found = { later: [], dry: [], any: [], cooling: [], heating: [], course: [], group: [] }
  const need = { cooling: [0, 0], heating: [0, 0] }
  for (const one of cases) {
    const { weather, ground } = weatherOf(one.climate)
    for (const schedule of ['evening', 'all']) {
      const mine = roomsOf(solve(yearInput(one, weather, ground, schedule, reach), name => facesOf(one, name)))
      const plus = reference(results, one, schedule, films)
      const [a, b] = [mine, plus].map(rooms => rooms.map(figures))
      a.forEach((room, i) => {
        if (schedule === 'all') return found.any.push(gap(room.any, b[i].any))
        found.later.push(gap(room.later, b[i].later))
        found.dry.push(gap(room.dry, b[i].dry))
        found.group.push(one.kind === 'dwelling' ? one.building.split(' ')[0] : `simple ${one.shell}`)
        const { at } = settledPeak(plus[i])
        const [x, y] = [course(mine[i], at), course(plus[i], at)]
        found.course.push(x.map((watts, k) => watts / y[k]))
      })
      for (const key of ['cooling', 'heating']) {
        const [x, y] = [a, b].map(rooms => rooms.reduce((sum, room) => sum + room[key], 0))
        need[key][0] += x
        need[key][1] += y
        found[key].push({ id: `${one.id} ${schedule}`, gap: y < 50 ? undefined : gap(x, y) })
      }
    }
  }
  return { ...found, need }
}

const known = list => list.map(one => one.gap).filter(x => x !== undefined)

const byGroup = (list, groups) => Object.entries(Object.groupBy(list, (_, i) => groups[i])).map(([key, gaps]) =>
  `${key} ${spread(gaps).map(signed).join('/')}`).join(' | ')

function print(name, g, today) {
  console.log(`## ${name}`)
  console.log(`evening peak: ${span(g.later)}, ${outside(g.later)} of ${g.later.length} outside | sensible ${span(g.dry)}`)
  console.log(`  ${byGroup(g.later, g.group)}`)
  console.log(`peak, every hour: ${span(g.any)}, ${outside(g.any)} outside`)
  console.log(`  ${byGroup(g.any, g.group)}`)
  for (const key of ['cooling', 'heating']) {
    const worse = g[key].map((one, i) => ({ ...one, by: Math.abs(one.gap) - Math.abs(today[key][i].gap) }))
      .filter(one => one.by > 3).map(one => `${one.id} ${signed(one.gap)} (${signed(one.by)})`)
    console.log(`${key}: ${span(known(g[key]))}, sum ${signed(gap(...g.need[key]))} | worse by over 3: ${worse.join('; ') || 'none'}`)
  }
  const hours = Array.from({ length: 13 }, (_, k) => spread(g.course.map(one => one[k]).filter(Number.isFinite))[1].toFixed(2))
  console.log(`course: ${hours.join(' ')}`)
}

console.log(`${set}: ${cases.length} buildings. Percent from EnergyPlus, ${films} film: least / middle / most, mean absolute gap`)
let today
for (const [name, run] of Object.entries(runs)) {
  const gaps = gapsOf(run)
  today ??= gaps
  print(name, gaps, today)
}
