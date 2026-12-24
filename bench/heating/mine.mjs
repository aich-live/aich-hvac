// A dwelling as an input of `year`, with every optional input that has a counterpart in EnergyPlus.
import { air } from 'aich-hvac'
import { airChanges, cool, glazing, heat, height, outerFilm, resistance, windowChanges } from './dwellings.mjs'
import { incidence, outerFilm as ratedFilm } from './glass.mjs'

/** Inside film of BESTEST, NREL/TP-472-6231. */
const inside = 8.29
/** Wind at a face over that at the station, both in open country. */
const wind = z => (z / 10) ** 0.14

/** Heat stored per m² within `reach` metres of the room or up to the first insulation. */
function stored(fromRoom, reach) {
  let left = reach
  let sum = 0
  for (const one of fromRoom) {
    if (one.density < 100) break
    const part = Math.min(one.thickness, left)
    left -= part
    sum += part * one.density * one.heat
  }
  return sum
}

const thickness = layers => layers.reduce((sum, one) => sum + one.thickness, 0)

/** What lies behind the first 10 cm, up to 30 cm or the first insulation: J/(m² K), and W/(m² K) between the middles
 * of the two parts. */
function behind(fromRoom, reach) {
  const front = 0.1
  let depth = 0
  const store = { heat: 0, resistance: 0, thick: 0 }
  let near = 0
  for (const one of fromRoom) {
    if (one.density < 100) break
    const end = Math.min(depth + one.thickness, reach)
    const past = Math.max(0, end - Math.max(depth, front))
    near += Math.max(0, Math.min(end, front) - Math.max(depth, front / 2)) / one.conductivity
    store.heat += past * one.density * one.heat
    store.resistance += past / one.conductivity
    depth = end
  }
  return store.heat ? { heat: store.heat, ua: 1 / (near + store.resistance / 2) } : { heat: 0, ua: 0 }
}

function deepOf(house, room) {
  const back = name => behind([...house.layers[name]].reverse(), 0.3)
  const own = [...room.walls.map(w => [w.gross - w.glass, back('wall')]),
    ...room.roofed ? [[room.floor, back('roof')]] : [], ...room.grounded ? [[room.floor, back('floor')]] : []]
  for (const { a, b, kind, area } of house.partitions) {
    const layers = house.layers[kind]
    const half = Math.min(0.3, thickness(layers) / 2)
    if (a === room.name) own.push([area, behind(layers, half)])
    if (b === room.name) own.push([area, behind([...layers].reverse(), half)])
  }
  const sum = key => own.reduce((total, [area, each]) => total + area * each[key], 0)
  return { capacity: sum('heat'), ua: sum('ua') }
}

/** Faces of a room that store heat: area and J/(m² K). */
function faces(house, room, reach) {
  const { layers } = house
  const back = name => stored([...layers[name]].reverse(), reach)
  const middle = name => Math.min(reach, thickness(layers[name]) / 2)
  const own = [
    ...room.walls.map(w => [w.gross - w.glass, back('wall')]),
    ...room.roofed ? [[room.floor, back('roof')]] : [], ...room.grounded ? [[room.floor, back('floor')]] : []
  ]
  for (const { a, b, kind, area } of house.partitions) {
    if (a === room.name) own.push([area, stored(layers[kind], middle(kind))])
    if (b === room.name) own.push([area, stored([...layers[kind]].reverse(), middle(kind))])
  }
  return own
}

function envelope(house, room, ground, off) {
  const { layers, soil } = house
  const base = room.storey * height
  const sky = z => off.has('outside') ? {} : { outside: { roughness: 1.52, emittance: 0.9, wind: wind(z), sky: 1 } }
  const opaque = (name, area, azimuth, tilt, z) => ({ kind: 'opaque', area, azimuth, tilt, film: outerFilm,
    absorptance: 0.6, shaded: 0, u: 1 / (1 / inside + resistance(layers[name]) + 1 / outerFilm), ...sky(z) })
  const glass = (area, azimuth, z) => ({ kind: 'glass', area, azimuth, tilt: 90, ...glazing, shaded: 0,
    film: ratedFilm(glazing.u), incidence: incidence(glazing),
    ...off.has('outside') ? {} : { outside: { ...sky(z).outside, roughness: 1, emittance: 0.84 } } })
  const middle = base + height / 2
  return [
    ...room.walls.flatMap(w => off.has('glass') ? [opaque('wall', w.gross, w.azimuth, 90, middle)]
      : [opaque('wall', w.gross - w.glass, w.azimuth, 90, middle), glass(w.glass, w.azimuth, base + 1.5)]),
    ...room.roofed ? [opaque('roof', room.floor, 0, 0, base + height)] : [],
    ...room.grounded && !off.has('ground') ? [{ kind: 'ground', area: room.floor, temperature: ground,
      u: 1 / (1 / inside + resistance(layers.floor) + soil + 1 / outerFilm) }] : []
  ]
}

/** Dry bulb as EnergyPlus reads it: the value at the end of each hour, with straight lines between. */
const meanOverHour = hours => hours.map((h, i) => ({ ...h, dry: (h.dry + hours.at(i - 1).dry) / 2 }))

export function yearInput(house, weather, ground, off) {
  const { site, latitude, longitude, utcOffset } = weather
  const hours = off.has('hour end') ? meanOverHour(weather.hours) : weather.hours
  const reach = parseFloat([...off].find(name => name.endsWith(' cm')) ?? '10') / 100
  const zones = house.rooms.map(room => {
    const own = faces(house, room, reach)
    const glass = off.has('glass') ? 0 : room.walls.reduce((sum, w) => sum + w.glass, 0)
    const massArea = own.reduce((sum, [area]) => sum + area, 0) +
      (off.has('glass') ? room.walls.reduce((sum, w) => sum + w.glass, 0) : 0)
    const density = hours.map(h => air(h.dry, h.rh, site).dryDensity)
    const flow = off.has('leakage') ? 0 : room.volume * airChanges / 3600
    const open = density.map(each => room.volume * windowChanges / 3600 * each)
    return { name: room.name, deep: deepOf(house, room), totalArea: massArea + glass, massArea, initialMass: heat,
      capacity: off.has('storage') ? 100 * massArea : own.reduce((sum, [area, each]) => sum + area * each, 0),
      envelope: envelope(house, room, ground, off), windKgPerM: 0, sensible: room.sensible, latent: 0, limits: [],
      dryKgPerS: density.map(each => flow * each),
      ...off.has('cooling') ? { windows: { above: cool, dryKgPerS: open } } : {},
      control: { kind: 'ideal', heat, cool: off.has('cooling') ? null : cool, maxRatio: 1, heatCOP: 1, coolCOP: 1 } }
  })
  const walls = off.has('partitions') ? [] : house.partitions.map(({ a, b, kind, area }) => ({ a, b, join: 'mass',
    ua: area / (2 / inside + resistance(house.layers[kind])) }))
  return { site, latitude, longitude, utcOffset, groundReflectance: 0.2, skyLight: 'perez', weather: hours, zones, walls }
}
