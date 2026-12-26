// Figures of one room from its hours, and the stored hours of EnergyPlus.
import { readFileSync } from 'node:fs'
import { evening } from '../hours/rooms.mjs'
import { outputs, roomNames, start } from './cases.mjs'

const keys = Object.keys(outputs)

/** Hours of every room as reference.mjs stored them: heating, sensible, latent in W and air in °C. */
export function reference(results, one, schedule, films = 'TARP') {
  const bytes = readFileSync(`${results}/${one.id} ${schedule} ${films}.f32`)
  const all = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
  return roomNames(one).map((name, room) => ({ name, ...Object.fromEntries(keys.map((key, k) =>
    [key, all.subarray((room * keys.length + k) * 8760, (room * keys.length + k + 1) * 8760)])) }))
}

/** The rooms of an assessed result of `year` in the same form. */
export function roomsOf(result) {
  if (result.status !== 'assessed') throw new Error(result.reason)
  return result.zones.map(({ name, sensible, latent, air }) => ({ name, latent, air,
    heating: sensible.map(w => Math.max(0, w)), sensible: sensible.map(w => Math.max(0, -w)) }))
}

const settled = hour => evening(hour) && hour !== start

/** The highest hour among the hours of the day that `counts` picks: W and its index. */
export function peak(room, counts = () => true, dry = false) {
  let best = { watts: 0, at: -1 }
  for (let i = 0; i < 8760; i++) {
    if (!counts(i % 24)) continue
    const watts = room.sensible[i] + (dry ? 0 : room.latent[i])
    if (watts > best.watts) best = { watts, at: i }
  }
  return best
}

const kWh = list => list.reduce((sum, w) => sum + w, 0) / 1000

/** Peak after the first hour, that of sensible cooling alone, and yearly need in kWh. */
export function figures(room) {
  return { later: peak(room, settled).watts, dry: peak(room, settled, true).watts, any: peak(room).watts,
    cooling: kWh(room.sensible) + kWh(room.latent), heating: kWh(room.heating) }
}

/** Sensible cooling of the 13 hours from 18:00 of the evening that holds the hour `at`, W. */
export function course(room, at) {
  const from = 24 * Math.floor((at - start) / 24) + start
  return Array.from({ length: 13 }, (_, k) => room.sensible[from + k] ?? NaN)
}

export const settledPeak = room => peak(room, settled)

export function spread(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return [sorted[0], sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2, sorted.at(-1)]
}
export const spelled = values => spread(values).map(x => x.toFixed(2)).join(' / ')
