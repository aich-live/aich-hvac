// Weather years of the study: files of the EnergyPlus release, and cells of NASA POWER for 2025, written as EPW so
// that both programs read the same file. "These data were obtained from the NASA Langley Research Center (LaRC)
// POWER Project funded through the NASA Earth Science/Applied Science Program."
import { readFileSync, writeFileSync } from 'node:fs'

export const released = { Chicago: 'USA_IL_Chicago-OHare.Intl.AP.725300_TMY3',
  Golden: 'USA_CO_Golden-NREL.724666_TMY3', Tampa: 'USA_FL_Tampa.Intl.AP.722110_TMY3',
  SanFrancisco: 'USA_CA_San.Francisco.Intl.AP.724940_TMY3' }

const cells = { Madrid: [40.25, -3.75], Bangkok: [13.75, 100.5], Singapore: [1.35, 103.8], London: [51.5, -0.1],
  Stockholm: [59.25, 18] }
const year = 2025
const names = ['T2M', 'RH2M', 'PS', 'WS10M', 'WD10M', 'ALLSKY_SFC_SW_DNI', 'ALLSKY_SFC_SW_DIFF', 'ALLSKY_SFC_SW_DWN',
  'ALLSKY_SFC_LW_DWN']

/** Hours of local solar time, which POWER counts in whole hours from UTC. */
export async function fetchCell(name, file) {
  const [latitude, longitude] = cells[name]
  const url = 'https://power.larc.nasa.gov/api/temporal/hourly/point?community=RE&format=JSON&time-standard=LST' +
    `&parameters=${names.join(',')}&latitude=${latitude}&longitude=${longitude}&start=${year}0101&end=${year}1231`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`POWER answered ${response.status}`)
  const { properties: { parameter }, geometry } = await response.json()
  const keys = Object.keys(parameter.T2M).sort()
  if (keys.length !== 8760) throw new Error(`${keys.length} hours`)
  const rows = keys.map(key => {
    const [dry, rh, pressure, wind, from, dni, dhi, ghi, longwave] = names.map(name => {
      const value = parameter[name][key]
      if (!Number.isFinite(value) || value < -900) throw new Error(`${name} misses ${key}`)
      return value
    })
    const date = [key.slice(0, 4), +key.slice(4, 6), +key.slice(6, 8), +key.slice(8, 10) + 1, 0]
    const bounded = Math.min(100, rh)
    const dew = 243.04 * (Math.log(bounded / 100) + 17.625 * dry / (243.04 + dry)) /
      (17.625 - Math.log(bounded / 100) - 17.625 * dry / (243.04 + dry))
    return [...date, '?9?9?9', dry, dew.toFixed(2), bounded, Math.round(pressure * 1000), 9999, 9999, longwave, ghi, dni, dhi,
      999999, 999999, 999999, 9999, from, wind, 5, 5, 9999, 99999, 9, 999999999, 999, 0.999, 999, 99, 999, 0, 99].join(',')
  })
  const head = [`LOCATION,${name} cell,-,-,NASA POWER,000000,${latitude},${longitude},` +
    `${Math.round(longitude / 15)},${geometry.coordinates[2]}`,
    'DESIGN CONDITIONS,0', 'TYPICAL/EXTREME PERIODS,0', 'GROUND TEMPERATURES,0',
    'HOLIDAYS/DAYLIGHT SAVINGS,No,0,0,0', 'COMMENTS 1,NASA POWER', 'COMMENTS 2,none',
    'DATA PERIODS,1,1,Data,Wednesday, 1/ 1,12/31']
  writeFileSync(file, [...head, ...rows].join('\n') + '\n')
}

/** The file with the mechanisms `off` taken out of its hours. */
export function changed(file, target, off) {
  const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/)
  const rows = lines.slice(8).map(line => {
    const fields = line.split(',')
    if (off.has('sun')) for (const k of [10, 11, 13, 14, 15]) fields[k] = '0'
    if (off.has('sky')) fields[12] = (5.6697e-8 * (Number(fields[6]) + 273.15) ** 4).toFixed(3)
    return fields.join(',')
  })
  writeFileSync(target, [...lines.slice(0, 8), ...rows].join('\n') + '\n')
}

const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/** Monthly mean outdoor air of three months earlier. */
export function soilMonths(hours) {
  let at = 0
  const means = monthDays.map(days => {
    const part = hours.slice(at, at += days * 24)
    return part.reduce((sum, { dry }) => sum + dry, 0) / part.length
  })
  return means.map((_, month) => means[(month + 9) % 12])
}
