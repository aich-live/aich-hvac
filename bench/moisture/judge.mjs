// Holds the lines of run.mjs against the limits of bench/moisture.md. Usage: judge.mjs <file of lines> [file ...]
import { readFileSync } from 'node:fs'

const humid = ['Bangkok', 'Singapore', 'Miami']
const models = ['today', 'air only', 'bare', 'furnished', 'faces']
const cases = new Map()
for (const file of process.argv.slice(2)) {
  for (const line of readFileSync(file, 'utf8').split('\n').filter(text => text.startsWith('{"climate"'))) {
    const { climate, dwelling, schedule, store, mine, rooms, took } = JSON.parse(line)
    const key = [climate, dwelling, schedule].join(' | ')
    const found = cases.get(key) ?? { climate, dwelling, schedule, plus: {}, took: {} }
    if (mine) found.mine = mine
    else Object.assign(found, { plus: { ...found.plus, [store]: rooms }, took: { ...found.took, [store]: took } })
    cases.set(key, found)
  }
}
const all = [...cases.values()].filter(one => one.mine && one.plus[15] && one.plus.depth)

const sum = list => list.reduce((total, x) => total + x, 0)
const house = (rooms, key) => sum(rooms.map(room => room[key]))
/** Distance from the nearer end of the reference: 0 between the ends. */
const beyond = (x, a, b) => x > Math.max(a, b) ? x - Math.max(a, b) : x < Math.min(a, b) ? x - Math.min(a, b) : 0
const nearer = (x, a, b) => Math.abs(x - a) < Math.abs(x - b) ? a : b
const share = (x, a, b) => beyond(x, a, b) === 0 ? 0 : 100 * beyond(x, a, b) / Math.max(1, nearer(x, a, b))
const signed = x => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(0)}`
const span = list => list.length ? `${signed(Math.min(...list))} to ${signed(Math.max(...list))}` : 'none'
const table = (head, rows) => console.log([head, head.map(() => '---'), ...rows]
  .map(row => `| ${row.join(' | ')} |`).join('\n') + '\n')

console.log('Yearly latent cooling, kWh. In brackets the percent beyond the nearer end.\n')
table(['Case', '15 times', 'depth', '10', '30', '1', ...models], all.filter(one => one.schedule !== 'open').map(one => {
  const [a, b] = [house(one.plus[15], 'latent'), house(one.plus.depth, 'latent')]
  return [`${one.climate}, ${one.dwelling}, ${one.schedule}`,
    ...[15, 'depth', 10, 30, 1].map(k => one.plus[k] ? house(one.plus[k], 'latent').toFixed(0) : '-'),
    ...models.map(m => house(one.mine[m], 'latent')).map(x => `${x.toFixed(0)} (${signed(share(x, a, b))})`)]
}))

/** Percent beyond the nearer end for every room of the cases. */
const rooms = (list, model, key) => list.flatMap(one => one.mine[model].map((room, i) =>
  share(room[key], one.plus[15][i][key], one.plus.depth[i][key])))
const evenings = all.filter(one => one.schedule === 'evening')
for (const [key, title] of [['first', 'First hour, sensible and latent'], ['firstLatent', 'First hour, latent'],
  ['later', 'Evening peak from 19:00, sensible and latent']]) {
  console.log(`${title}: percent beyond the nearer end, least to most over the rooms.\n`)
  table(['Case', '15 times, kW', 'depth, kW', ...models], evenings.map(one => [`${one.climate}, ${one.dwelling}`,
    ...[15, 'depth'].map(k => (Math.max(...one.plus[k].map(r => r[key])) / 1000).toFixed(1)),
    ...models.map(m => span(rooms([one], m, key)))]))
}

const stored = models.slice(1)
for (const key of ['above60', 'above80']) {
  console.log(`Hours a year ${key.slice(5)} %: mean over the rooms, and the hours beyond the nearer end.\n`)
  table(['Case', '15 times', 'depth', '10', '30', ...stored], all.map(one => {
    const mean = list => house(list, key) / list.length
    return [`${one.climate}, ${one.dwelling}, ${one.schedule}`,
      ...[15, 'depth', 10, 30].map(k => one.plus[k] ? mean(one.plus[k]).toFixed(0) : '-'),
      ...stored.map(m => `${mean(one.mine[m]).toFixed(0)} (${span(one.mine[m].map((room, i) =>
        beyond(room[key], one.plus[15][i][key], one.plus.depth[i][key])))})`)]
  }))
}

/** Rooms of a list of cases that keep the limit on hours. */
const hoursKept = (limit, list) => m => m === 'today' ? [] : list.flatMap(one => one.mine[m].map((room, i) => {
  const [a, b] = [one.plus[15][i][`above${limit}`], one.plus.depth[i][`above${limit}`]]
  const x = room[`above${limit}`]
  return Math.abs(beyond(x, a, b)) <= Math.max(100, 0.1 * nearer(x, a, b))
}))
/** Houses or rooms of `list` within each limit, by model. */
function limits(list) {
  const cooled = list.filter(one => one.schedule === 'evening')
  const within = key => m => rooms(cooled, m, key).map(x => x >= -10 && x <= 15)
  const today = rooms(cooled, 'today', 'later')
  const latent = one => [15, 'depth'].map(store => house(one.plus[store], 'latent'))
  return {
    'Latent cooling within 10 %, humid climates, houses': m => list.filter(one => humid.includes(one.climate) &&
      one.schedule !== 'open').map(one => Math.abs(share(house(one.mine[m], 'latent'), ...latent(one))) <= 10),
    'First hour within −10 to +15 %, rooms': within('first'),
    'Its latent part alone': within('firstLatent'),
    'Later hours no farther off than today, rooms': m => rooms(cooled, m, 'later').map((x, i) =>
      Math.abs(x) <= Math.abs(today[i]) + 0.5),
    ...Object.fromEntries([60, 80].flatMap(limit => ['day', 'evening', 'open'].map(schedule =>
      [`Hours above ${limit} %, rooms, ${schedule}`, hoursKept(limit, list.filter(one => one.schedule === schedule))])))
  }
}
const verdict = (title, list, names) => table([title, ...models], Object.entries(limits(list))
  .filter(([name]) => names.test(name)).map(([name, test]) => [name, ...models.map(m => {
    const found = test(m)
    return found.length ? `${found.filter(Boolean).length} of ${found.length}` : '-'
  })]))
verdict('Limit', all, /./)

/** The same cases with the cooling that EnergyPlus reports, its excess water included. */
const reported = all.map(one => ({ ...one, plus: Object.fromEntries(Object.entries(one.plus).map(([store, list]) =>
  [store, list.map(room => ({ ...room, ...room.reported }))])) }))
verdict('Against the reported cooling', reported, /^Latent cooling|^First|^Its/)
