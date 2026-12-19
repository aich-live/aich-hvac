// Synthetic constant daytime radiation isolates solar geometry.
// Loads are watts, outdoor flow is L/s and geometry is in SI units.
import test from 'node:test'
import assert from 'node:assert/strict'
import { zone, size, ventilation } from '../dist/index.js'

const day = {
  dry: 35, wet: 26, pressure: 101325, dailyRange: 14, latitude: 30, month: 6, source: 'fixture',
  radiation: Array.from({ length: 24 }, (_, h) =>
    h >= 6 && h <= 18 ? { dni: 700, dhi: 100 } : { dni: 0, dhi: 0 })
}
const wall = { area: 12, azimuth: 90, tilt: 90, absorptance: 0.7, u: 1, film: 20, lag: 2, decrement: 0.5 }
const glass = { area: 5, azimuth: 90, tilt: 90, shgc: 0.6, unshadedFraction: 0.8, u: 2, clf: 0.9 }
const room = {
  name: 'east', source: 'fixture', dry: 24, rh: 0.5, walls: [wall], roofs: [{ ...wall, tilt: 0 }],
  glazing: [glass], infiltration: 8, ventilation: ventilation(50, { bedrooms: 2 }),
  people: { sensible: 75, latent: 55 }, lighting: { sensible: 30, latent: 0 },
  equipment: { sensible: 150, latent: 20 }
}

test('NREL 60675 p.18, three bedrooms and 2000 ft², plus EN area rules', () => {
  assert.ok(Math.abs(ventilation(185.80608, { bedrooms: 3 }).lps - 90 * 0.4719474432) < 1e-9)
  for (const [category, flow] of Object.entries({ I: 49, II: 42, III: 35, IV: 23 })) {
    assert.equal(ventilation(100, { category }).lps, flow)
  }
})

test('coincident peak, full breakdown, outdoor latent and source snapshot', () => {
  const west = { ...room, name: 'west', infiltration: 0, ventilation: ventilation(50, { category: 'II' }),
    glazing: [{ ...glass, azimuth: 270 }] }
  const result = zone(day, [room, west])
  const [a, b] = result.rooms
  assert.ok(a.peak.hour < 12 && b.peak.hour > 12)
  assert.ok(result.peak.total < a.peak.total + b.peak.total)
  assert.equal(result.peak.total, Math.max(...result.hourly.map(h => h.total)))
  const parts = result.hourly[15].components
  assert.equal(parts.people.total, 260)
  assert.ok(parts.ventilation.latent > parts.infiltration.latent)
  assert.ok(parts.infiltration.sensible > 0 && parts.roofs.sensible > 0)
  assert.equal(result.hourly[3].components.glazing.total, 0)
  west.glazing[0].area = 0
  assert.equal(b.room.glazing[0].area, 5)
  assert.match(b.room.ventilation.source, /B.11/)
})

test('more glazing and lower U are monotone across all hours and orientations', () => {
  for (let azimuth = 0; azimuth < 360; azimuth += 15) {
    const run = (area, u) => zone(day, [{ ...room, glazing: [{ ...glass, area, azimuth }],
      walls: [{ ...wall, u, azimuth }], roofs: [{ ...wall, tilt: 20, u, azimuth }] }])
    const base = run(4, 1)
    const larger = run(6, 1)
    const insulated = run(4, 0.4)
    assert.ok(larger.peak.total >= base.peak.total)
    for (const h of base.hourly) {
      assert.ok(larger.hourly[h.hour].total >= h.total)
      for (const key of ['walls', 'roofs']) {
        assert.ok(insulated.hourly[h.hour].components[key].total <= h.components[key].total)
      }
    }
  }
})

test('all-hour sensible and latent constraints and smallest passing rating', () => {
  const loads = [{ sensible: 800, latent: 200 }, { sensible: 500, latent: 400 }]
  const unit = (total, shr) => ({ id: String(total), total, shr, rating: design, source: 'fixture' })
  const choices = [unit(1100, 0.8), unit(2000, 0.7), unit(1250, 0.64), unit(1300, 0.5)]
  const result = size(loads, choices, design)
  assert.equal(result.peakSHR, 0.8)
  assert.equal(result.recommendation, choices[2])
  assert.deepEqual(result.checks.map(c => c.fits), [false, true, true, false])
  assert.equal(size(loads, [], design).recommendation, null)
})

test('invalid weather and missing provenance fail before reporting', () => {
  assert.throws(() => zone({ ...day, radiation: [] }, [room]), RangeError)
  assert.throws(() => zone({ ...day, source: '' }, [room]), RangeError)
  assert.throws(() => zone(day, [{ ...room, source: '' }]), RangeError)
})

test('unshaded fraction controls solar gain and the old field is rejected', () => {
  const gain = unshadedFraction => zone(day, [{ ...room,
    glazing: [{ ...glass, unshadedFraction, u: 0 }] }]).peak.components.glazing.total
  assert.ok(gain(1) > 0)
  assert.equal(gain(0), 0)
  assert.throws(() => gain(1.1), RangeError)
  const { unshadedFraction, ...rest } = glass
  const legacy = { ...rest, shading: unshadedFraction }
  assert.throws(() => zone(day, [{ ...room, glazing: [legacy] }]), RangeError)
})

const design = { indoorDry: 24, indoorWet: 17, outdoorDry: 35 }
const rated = { id: 'a', source: 'fixture', total: 2000, shr: 0.7, rating: design }
const demand = [{ sensible: 800, latent: 200 }]

test('each rating temperature must match within half a degree', () => {
  for (const key of Object.keys(design)) {
    const unit = difference => ({ ...rated, rating: { ...design, [key]: design[key] + difference } })
    assert.throws(() => size(demand, [unit(-0.51)], design), RangeError)
    assert.ok(size(demand, [unit(0.5)], design).recommendation)
  }
  assert.throws(() => size(demand, [{ ...rated, rating: undefined }], design), RangeError)
  assert.throws(() => size(demand, [rated]), RangeError)
})

test('explicit design capacity replaces both catalogue total and SHR', () => {
  const unit = { ...rated, rating: { ...design, indoorDry: 27 },
    designCapacity: { total: 1000, shr: 0.6 } }
  assert.equal(size(demand, [unit], design).recommendation, null)
  assert.equal(size(demand, [unit], design).checks[0].sensible, 600)
  const smaller = { ...unit, total: 3000, designCapacity: { total: 1500, shr: 0.7 } }
  assert.equal(size(demand, [rated, smaller], design).recommendation, smaller)
})

test('EN B.11 already includes infiltration', () => {
  const enRoom = { ...room, ventilation: ventilation(50, { category: 'II' }), infiltration: 5 }
  assert.throws(() => zone(day, [enRoom]), /infiltration/)
  const allocated = { lps: 10, source: enRoom.ventilation.source }
  assert.throws(() => zone(day, [{ ...enRoom, ventilation: allocated }]), /infiltration/)
  assert.ok(zone(day, [{ ...enRoom, infiltration: 0 }]).peak.total > 0)
})

test('night beam and diffuse records are invalid even without surfaces', () => {
  for (const field of ['dni', 'dhi']) {
    const radiation = day.radiation.with(0, { dni: 0, dhi: 0, [field]: 1 })
    assert.throws(() => zone({ ...day, radiation }, [{ ...room, glazing: [], walls: [], roofs: [] }]),
      /horizon/)
  }
})

test('exposed glazing requires radiation or explicit overcast', () => {
  const dark = { ...day, radiation: Array(24).fill({ dni: 0, dhi: 0 }) }
  assert.throws(() => zone(dark, [room]), /overcast/)
  zone({ ...dark, overcast: true }, [room])
  zone(dark, [{ ...room, glazing: [{ ...glass, unshadedFraction: 0 }] }])
})

test('Chiang Mai solar noon offset, date dependence and midnight wrap', async () => {
  const { solarHour } = await import('../dist/index.js')
  assert.ok(Math.abs((solarHour(12, 6, 99, 7) - 12) * 60 + 24) < 1)
  assert.ok(Math.abs((solarHour(12, 2, 99, 7) - 12) * 60 + 38) < 1)
  assert.ok(Math.abs(solarHour(0, 6, 99, 7) - 23.6) < 0.03)
})

test('studios use one bedroom for ventilation', () => {
  assert.equal(ventilation(50, { bedrooms: 0 }).lps, ventilation(50, { bedrooms: 1 }).lps)
})

test('additional occupants increase continuous ventilation', () => {
  const extra = ventilation(50, { bedrooms: 2, extraOccupants: 2 }).lps
  assert.ok(Math.abs(extra - ventilation(50, { bedrooms: 2 }).lps - 15 * 0.4719474432) < 1e-9)
  assert.throws(() => ventilation(50, { bedrooms: 2, extraOccupants: -1 }), RangeError)
})

test('documentation and report identify the sol-air method and flow units', async () => {
  const { readFile } = await import('node:fs/promises')
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8')
  assert.doesNotMatch(readme, /CLTD|kg\/s/)
  assert.match(zone(day, [room]).assumptions.envelope, /sol-air.*decrement.*lag/i)
})
