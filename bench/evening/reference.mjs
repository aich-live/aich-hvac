// EnergyPlus once for each building, schedule and inside film of a climate. Keeps the hours of every room as
// 32-bit numbers, so that `year` and the trials can be compared without running EnergyPlus again.
// Usage: reference.mjs <EnergyPlus folder> <folder for results> <programs at a time> <climate...>
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { promisify } from 'node:util'
import { readWeather } from '../hours/weather.mjs'
import { fetchCell, released, soilMonths } from '../heating/weather.mjs'
import { casesOf, climates, outputs, plusInput, roomNames, schedules } from './cases.mjs'

const [home, results, wide, ...chosen] = process.argv.slice(2)
const run = promisify(execFile)

async function hoursOf(input, epw, rooms) {
  const folder = mkdtempSync(`${tmpdir()}/evening-`)
  writeFileSync(`${folder}/in.epJSON`, JSON.stringify(input))
  await run(`${home}/energyplus`, ['-w', epw, '-d', `${folder}/out`, `${folder}/in.epJSON`], { maxBuffer: 1e9 })
    .catch(cause => { throw new Error(readFileSync(`${folder}/out/eplusout.err`, 'utf8').slice(0, 3000), { cause }) })
  const [head, ...rows] = readFileSync(`${folder}/out/eplusout.csv`, 'utf8').trim().split(/\r?\n/)
    .map(line => line.split(','))
  if (rows.length !== 8760) throw new Error(`${rows.length} hours`)
  const names = head.map(name => name.trim().replace(/ \[.*$/, '').toUpperCase())
  const columns = rooms.flatMap(room => Object.entries(outputs).map(([key, output]) => {
    const at = names.indexOf(`${room}${key === 'air' ? '' : ' unit'}:${output}`.toUpperCase())
    if (at < 0) throw new Error(`no column for ${room}: ${output}`)
    return rows.map(row => Number(row[at]))
  }))
  rmSync(folder, { recursive: true })
  return Float32Array.from(columns.flat())
}

async function weatherOf(climate) {
  const file = `${results}/${climate}.epw`
  if (climates.dwelling.includes(climate)) await fetchCell(climate, file)
  else copyFileSync(`${home}/WeatherData/${released[climate]}.epw`, file)
  console.log(climate, createHash('sha256').update(readFileSync(file)).digest('hex'))
  return { file, weather: readWeather(file) }
}

mkdirSync(results, { recursive: true })
const tasks = []
for (const climate of chosen) {
  const { file, weather } = await weatherOf(climate)
  const ground = soilMonths(weather.hours)
  for (const one of casesOf(climate)) {
    for (const schedule of schedules) {
      for (const films of ['TARP', 'constant']) {
        tasks.push(async () => {
          const input = plusInput(one, weather, ground, schedule, films)
          writeFileSync(`${results}/${one.id} ${schedule} ${films}.f32`, await hoursOf(input, file, roomNames(one)))
          console.log('done', one.id, schedule, films)
        })
      }
    }
  }
}
const worker = async () => {
  for (let task = tasks.shift(); task; task = tasks.shift()) await task()
}
await Promise.all(Array.from({ length: Number(wide) }, worker))
