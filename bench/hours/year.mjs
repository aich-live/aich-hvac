// The rooms as an input of `year`, with every optional input that the EnergyPlus model has a counterpart for.
import { air } from 'aich-hvac'
import { airChanges, cool, evening, film, glazing, heat, height, incidence, partitionArea, resistance,
  shells } from './rooms.mjs'

/** Inside film of BESTEST, NREL/TP-472-6231. */
const inside = 8.29
/** Wind at a face over that at the station, both in open country. */
const wind = z => (z / 10) ** 0.14

/** Heat stored per m² in the layers within 0.1 m of the room or up to the first insulation. */
function stored(fromRoom, reach) {
  const insulation = fromRoom.findIndex(one => one.name === 'wool')
  let left = reach
  return fromRoom.slice(0, insulation < 0 ? undefined : insulation).reduce((sum, one) => {
    const part = Math.min(one.thickness, left)
    left -= part
    return sum + part * one.density * one.heat
  }, 0)
}

function opaque(layers, area, azimuth, tilt, z) {
  const path = { kind: 'opaque', area, azimuth, tilt, film, absorptance: 0.6, shaded: 0,
    u: 1 / (1 / inside + resistance(layers) + 1 / film) }
  if (tilt === 180) return { ...path, shaded: 1 }
  return { ...path, outside: { roughness: 1.67, emittance: 0.9, wind: wind(z), sky: 1 } }
}

function envelope(room, shell) {
  const walls = room.walls.flatMap(({ gross, glass, azimuth }) => [
    opaque(shell.wall, gross - glass, azimuth, 90, height / 2),
    ...glass ? [{ kind: 'glass', area: glass, azimuth, tilt: 90, ...glazing, shaded: 0, film, incidence,
      outside: { roughness: 1, emittance: 0.84, wind: wind(height / 2), sky: 1 } }] : []
  ])
  return [...walls, opaque(shell.roof, room.floor, 0, 0, height), opaque(shell.floor, room.floor, 0, 180, 0)]
}

function zone(room, building, shell, weather, control, reach) {
  const paths = envelope(room, shell)
  const between = partitionArea * building.partitions.filter(p => p.a === room.name || p.b === room.name).length
  const outer = room.walls.reduce((sum, w) => sum + w.gross - w.glass, 0)
  const glass = room.walls.reduce((sum, w) => sum + w.glass, 0)
  const mass = outer + 2 * room.floor + between
  const half = shell.partition.reduce((sum, one) => sum + one.thickness, 0) / 2
  const flow = room.volume * airChanges / 3600
  return {
    name: room.name, totalArea: mass + glass, massArea: mass, initialMass: heat, envelope: paths,
    capacity: outer * stored([...shell.wall].reverse(), reach) +
      room.floor * stored([...shell.roof].reverse(), reach) +
      room.floor * stored([...shell.floor].reverse(), reach) + between * stored(shell.partition, Math.min(reach, half)),
    dryKgPerS: weather.hours.map(h => flow * air(h.dry, h.rh, weather.site).dryDensity), windKgPerM: 0,
    sensible: room.sensible, latent: room.latent, limits: [], control
  }
}

/** `reach` is the depth of `capacity` in metres. */
export function yearInput(building, shell, weather, hourly, reach = 0.1) {
  const maxRatio = air(cool, 0.5, weather.site).humidityRatio
  const control = { kind: 'ideal', heat, maxRatio, heatCOP: 1, coolCOP: 1,
    cool: hourly ? Array.from({ length: 24 }, (_, h) => evening(h) ? cool : null) : cool }
  const { site, latitude, longitude, utcOffset, hours } = weather
  return {
    site, latitude, longitude, utcOffset, groundReflectance: 0.2, skyLight: 'perez', weather: hours,
    zones: building.rooms.map(room => zone(room, building, shell, weather, control, reach)),
    walls: building.partitions.map(({ a, b }) => ({ a, b, join: 'mass',
      ua: partitionArea / (2 / inside + resistance(shell.partition)) }))
  }
}
