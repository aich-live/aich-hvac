// One EPW year, as EnergyPlus reads it, for `year`.
import { readFileSync } from 'node:fs'

export function readWeather(file) {
  const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/)
  const [latitude, longitude, utcOffset] = lines[0].split(',').slice(6, 9).map(Number)
  const rows = lines.slice(8).map(line => line.split(',').map(Number))
  if (rows.length !== 8760) throw new Error(`${file} has ${rows.length} hours`)
  const pressure = rows.reduce((sum, f) => sum + f[9], 0) / rows.length
  const hours = rows.map(f => ({ dry: f[6], rh: Math.min(1, f[8] / 100), longwave: f[12], dni: f[14],
    dhi: f[15], windFrom: f[20] % 360, wind: f[21] }))
  return { site: { pressure }, latitude, longitude, utcOffset, hours }
}
