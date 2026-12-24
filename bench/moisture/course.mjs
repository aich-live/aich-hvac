// What evening cooling saves, and how far the relative humidity is off by the temperature and by the moisture of the
// first room. Usage: course.mjs <file of lines of run.mjs> [file ...]
import { readFileSync } from 'node:fs'
import { saturationPressure } from 'aich-hvac'

const lines = process.argv.slice(2).flatMap(file => readFileSync(file, 'utf8').split('\n'))
  .filter(text => text.startsWith('{"climate"')).map(text => JSON.parse(text))
const found = new Map(lines.map(line =>
  [[line.climate, line.dwelling, line.schedule, line.store ?? 'mine'].join('|'), line.rooms ?? line.mine]))
const cases = [...new Set(lines.map(line => [line.climate, line.dwelling].join('|')))]
const sum = list => list.reduce((total, x) => total + x, 0)
const heat = rooms => sum(rooms.map(room => room.latent + room.sensible))

console.log('Heat taken out, percent less with evening cooling than with cooling all day')
for (const one of cases) {
  const less = pick => (100 * (1 - heat(pick('evening')) / heat(pick('day')))).toFixed(0)
  console.log(one, ...[15, 'depth'].map(store => `${store}: ${less(when => found.get(`${one}|${when}|${store}`))}`),
    ...['today', 'bare', 'furnished'].map(m => `${m}: ${less(when => found.get(`${one}|${when}|mine`)[m])}`))
}

const pressure = 101000
const points = (t, grams) => 100 * grams * pressure / (621.945 + grams) / saturationPressure(t)
console.log('\nHouse B less penetration depth, points of relative humidity in the average day of the first room')
for (const one of cases) {
  for (const when of ['evening', 'open']) {
    const plus = found.get(`${one}|${when}|depth`)[0].day
    const mine = found.get(`${one}|${when}|mine`).furnished[0].day
    const hours = Array.from({ length: 24 }, (_, i) => {
      const is = points(plus.air[i], plus.ratio[i])
      const damp = points(plus.air[i], mine.ratio[i])
      return { is, moisture: damp - is, all: points(mine.air[i], mine.ratio[i]) - is,
        cooler: plus.air[i] - mine.air[i] }
    })
    const off = hours.slice(6, 18)
    const mean = key => (sum(off.map(hour => hour[key])) / off.length).toFixed(1)
    const dampest = hours.reduce((most, hour) => hour.is > most.is ? hour : most)
    console.log(one, when, `6:00 to 18:00: ${mean('all')}, by moisture ${mean('moisture')};`,
      `dampest hour: ${dampest.all.toFixed(1)}, by moisture ${dampest.moisture.toFixed(1)};`,
      `cooler before 18:00 by ${hours[17].cooler.toFixed(1)} °C`)
  }
}
