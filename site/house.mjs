// Synthetic single-storey house shared by the browser and throughput measurement.
// Coordinates are metres from the top left, before rotating the building.
import { size, sun, ventilation, zone } from '../dist/index.js'

export const defaults = { bearing: 0, glass: 25, shade: 30, insulation: 2 }

const day = {
  source: 'Synthetic July design day', altitude: 0, latitude: 32, month: 7,
  dry: 37, wet: 26, dailyRange: 11,
  radiation: Array.from({ length: 24 }, (_, hour) => {
    const elevation = Math.max(0, sun(32, 7, hour).up)
    return { dni: 830 * Math.sqrt(elevation), dhi: 140 * elevation }
  })
}

const plan = [
  { name: 'Main bed', x: 0, y: 0, w: 5, h: 4, people: 2, watts: 80 },
  { name: 'Study', x: 5, y: 0, w: 3, h: 4, people: 1, watts: 190 },
  { name: 'Bed 2', x: 8, y: 0, w: 4, h: 4, people: 1, watts: 60 },
  { name: 'Living', x: 0, y: 4, w: 5, h: 5, people: 2, watts: 220 },
  { name: 'Dining', x: 5, y: 4, w: 3, h: 5, people: 0, watts: 40 },
  { name: 'Kitchen', x: 8, y: 4, w: 4, h: 5, people: 1, watts: 620 }
]

/** @param {typeof plan[number]} box @param {typeof defaults} settings */
function room(box, { bearing, glass, shade, insulation }) {
  const { name, x, y, w, h, people, watts } = box
  const area = w * h
  const faces = [{ length: w, direction: y === 0 ? 0 : 180 }]
  if (x === 0) faces.push({ length: h, direction: 270 })
  if (x + w === 12) faces.push({ length: h, direction: 90 })
  const planes = faces.map(({ length, direction }) => ({
    tilt: 90, azimuth: (bearing + direction) % 360, area: length * 2.8
  }))
  const opaque = { absorptance: 0.6, film: 20, lag: 3, decrement: 0.6 }
  const u = 1 / insulation
  return {
    name, source: 'Synthetic house', dry: 24, rh: 0.5,
    walls: planes.map(p => ({ ...p, ...opaque, u, area: p.area * (1 - glass / 100) })),
    roofs: [{ ...opaque, tilt: 0, azimuth: 0, area, u: u / 2 }],
    glazing: planes.map(p => ({
      ...p, area: p.area * glass / 100, u: 2.3, shgc: 0.55, clf: 0.9, unshadedFraction: 1 - shade / 100
    })),
    infiltration: 0, ventilation: ventilation(area, { category: 'II' }),
    lighting: { sensible: area * 4, latent: 0 },
    people: { sensible: people * 75, latent: people * 55 },
    equipment: { sensible: watts, latent: name === 'Kitchen' ? 120 : 0 }
  }
}

export function calculate(settings = defaults) {
  const result = zone(day, plan.map(box => room(box, settings)))
  const rooms = result.rooms.map(({ indoor, hourly, peak, room }, index) => {
    const rating = { indoorDry: indoor.dry, indoorWet: indoor.wetBulb, outdoorDry: day.dry }
    const units = [1500, 2000, 2500, 3500, 5000, 6000, 7100, 9000].map(total => ({
      id: String(total), total, rating, shr: 0.8, source: 'Synthetic design capacities'
    }))
    const match = size(hourly, units, rating).recommendation
    return {
      ...plan[index], flow: room.ventilation.lps, capacity: match?.total ?? null,
      loads: hourly.map(h => h.total), peak: peak.total
    }
  })
  return {
    rooms, loads: result.hourly.map(h => h.total), peak: result.peak.total, hour: result.peak.hour,
    scale: Math.max(...rooms.map(r => r.peak)), settings
  }
}
