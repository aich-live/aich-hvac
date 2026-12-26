// Time of the candidates for the eight zones of YEAR.md, without and with every optional input. One run of each in
// turn, median and least of 19 after six warm-ups. On a shared machine the least is the steadier one. Usage: time.mjs
import { building } from '../fixture.mjs'
import { candidates } from './candidates.mjs'
import { chainOf } from './stores.mjs'

function complete() {
  const input = building(8)
  const outside = { roughness: 1.67, emittance: 0.9, wind: 0.8, sky: 1 }
  const incidence = [1, 1, 0.99, 0.98, 0.97, 0.94, 0.85, 0.66, 0.37, 0]
  input.skyLight = 'perez'
  input.weather.forEach((hour, i) => Object.assign(hour, { cloud: i % 7 / 10, windFrom: i * 37 % 360 }))
  for (const wall of input.walls) wall.join = 'mass'
  for (const zone of input.zones) {
    Object.assign(zone.envelope[0], { outside })
    Object.assign(zone.envelope[1], { outside: { ...outside, roughness: 1 }, film: 25, incidence })
    zone.envelope.push({ kind: 'ground', area: 30, u: 0.3, temperature: 22 })
    zone.windows = { above: 24, dryKgPerS: 0.1 }
  }
  return input
}

/** Masonry with the area and heat that the zones of the fixture state. */
const faces = () => [{ area: 75, chain: chainOf([{ thickness: 0.04, conductivity: 0.5, density: 1400, heat: 952 }]) }]
const median = list => [...list].sort((a, b) => a - b)[list.length >> 1]

for (const [label, input] of [['plain', building(8)], ['every optional input', complete()]]) {
  const times = Object.fromEntries(Object.keys(candidates).map(name => [name, []]))
  for (let round = 0; round < 25; round++) {
    for (const [name, solve] of Object.entries(candidates)) {
      const from = performance.now()
      const result = solve(input, faces)
      const took = performance.now() - from
      if (result.status !== 'assessed') throw new Error(`${name}: ${result.reason}`)
      if (round >= 6) times[name].push(took)
    }
  }
  for (const [kind, pick] of [['median', median], ['least', list => Math.min(...list)]]) {
    const base = pick(times.today)
    console.log(`${label}, ${kind}: ` + Object.entries(times).map(([name, list]) =>
      `${name} ${pick(list).toFixed(0)} ms (${(pick(list) / base).toFixed(2)})`).join(', '))
  }
}
