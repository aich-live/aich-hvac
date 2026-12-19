// Synthetic constant daytime radiation isolates solar geometry.
// Loads are watts, outdoor flow is L/s and geometry is in SI units.
import test from 'node:test'
import assert from 'node:assert/strict'
import { zone, size, ventilation } from '../dist/index.js'

const day = {
  dry: 35, wet: 26, pressure: 101325, dailyRange: 14, latitude: 30, month: 6, source: 'fixture',
  radiation: Array.from({ length: 24 }, () => ({ dni: 700, dhi: 100 }))
}
const wall = { area: 12, azimuth: 90, tilt: 90, absorptance: 0.7, u: 1, film: 20, lag: 2, decrement: 0.5 }
const glass = { area: 5, azimuth: 90, tilt: 90, shgc: 0.6, shading: 0.8, u: 2, clf: 0.9 }
const room = {
  name: 'east', source: 'fixture', dry: 24, rh: 0.5, walls: [wall], roofs: [{ ...wall, tilt: 0 }],
  glazing: [glass], infiltration: 8, ventilation: ventilation(50, { category: 'II' }),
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
  const west = { ...room, name: 'west', glazing: [{ ...glass, azimuth: 270 }] }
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
  const unit = (total, shr) => ({ id: String(total), total, shr, source: 'fixture' })
  const choices = [unit(1100, 0.8), unit(2000, 0.7), unit(1250, 0.64), unit(1300, 0.5)]
  const result = size(loads, choices)
  assert.equal(result.peakSHR, 0.8)
  assert.equal(result.recommendation, choices[2])
  assert.deepEqual(result.checks.map(c => c.fits), [false, true, true, false])
  assert.equal(size(loads, []).recommendation, null)
})

test('invalid weather and missing provenance fail before reporting', () => {
  assert.throws(() => zone({ ...day, radiation: [] }, [room]), RangeError)
  assert.throws(() => zone({ ...day, source: '' }, [room]), RangeError)
  assert.throws(() => zone(day, [{ ...room, source: '' }]), RangeError)
})
