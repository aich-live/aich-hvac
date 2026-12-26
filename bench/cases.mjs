// Inputs for the shared performance check of aich-live/.github. Synthetic rooms and weather only.
import { building } from './fixture.mjs'

const months = Array.from({ length: 12 }, (_, month) => 0.2 + month / 40)
const incidence = Array.from({ length: 10 }, (_, step) => 1 - step / 10)

/** A dwelling with eight outer surfaces a room, each with its shade by month and its view of the sky. */
function dwelling(rooms) {
  const input = building(rooms)
  const zones = input.zones.map((zone, at) => ({
    ...zone,
    envelope: Array.from({ length: 8 }, (_, i) => {
      const glass = i % 3 === 0
      const plane = { tilt: i % 4 ? 90 : 0, azimuth: 45 * i, area: 4 + i, shaded: months,
        outside: { roughness: 1.5, emittance: 0.9, wind: 0.6 + at / 100, sky: 0.7 } }
      return glass ? { ...plane, kind: 'glass', u: 2, shgc: 0.6, film: 20, incidence }
        : { ...plane, kind: 'opaque', u: 0.4, film: 20, absorptance: 0.6 }
    })
  }))
  const weather = input.weather.map(hour => ({ ...hour, cloud: 0.4 }))
  return { ...input, skyLight: 'perez', weather, zones }
}

function designDay(count) {
  const opaque = { absorptance: 0.6, film: 20, lag: 3, decrement: 0.6 }
  const rooms = Array.from({ length: count }, (_, i) => ({
    name: `Room ${i}`, source: 'Synthetic', dry: 24, rh: 0.5,
    walls: [0, 90].map(turn => ({ ...opaque, tilt: 90, azimuth: (turn + 90 * i) % 360, area: 10, u: 0.5 })),
    roofs: [{ ...opaque, tilt: 0, azimuth: 0, area: 20, u: 0.25 }],
    glazing: [{ tilt: 90, azimuth: 90 * i % 360, area: 3, u: 2.3, shgc: 0.55, clf: 0.9, unshadedFraction: 0.7 }],
    infiltration: 0, lighting: { sensible: 80, latent: 0 }, people: { sensible: 150, latent: 110 },
    equipment: { sensible: 200 + i, latent: 0 }
  }))
  const day = { source: 'Synthetic', altitude: 0, latitude: 32, month: 7, dry: 37, wet: 26, dailyRange: 11,
    radiation: Array.from({ length: 24 }, (_, hour) =>
      hour > 6 && hour < 18 ? { dni: 600, dhi: 100 } : { dni: 0, dhi: 0 }) }
  return { day, rooms }
}

export default [
  {
    name: 'year of a dwelling, by rooms',
    size: 8,
    prepare: ({ year }, size) => ({ year, input: dwelling(size) }),
    run({ year, input }) {
      const result = year(input)
      if (result.status !== 'assessed') throw new Error(result.reason)
      return result
    }
  },
  {
    name: 'design day, by rooms',
    size: 12,
    prepare({ zone, ventilation }, size) {
      const { day, rooms } = designDay(size)
      return { zone, day, rooms: rooms.map(room => ({ ...room, ventilation: ventilation(20, { category: 'II' }) })) }
    },
    run: ({ zone, day, rooms }) => zone(day, rooms)
  },
  {
    name: 'state of the air, by hours',
    size: 8760,
    prepare: ({ air }, size) => ({ air, dry: Float64Array.from({ length: size }, (_, i) => i % 40) }),
    run: ({ air, dry }) => dry.reduce((sum, value) => sum + air(value, 0.6, { pressure: 101325 }).enthalpy, 0)
  }
]
