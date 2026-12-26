// Every face of a building as a chain of nodes from the room outwards, or from room to room, for resolved.mjs.
// A chain has `heat` in J/(m² K) at its nodes, `ua` in W/(m² K) between them, and what lies beyond the last one.
import { dwelling } from '../heating/dwellings.mjs'
import { buildings, partitionArea, shells } from '../hours/rooms.mjs'

const cell = 0.01
const total = (layers, key) => layers.reduce((sum, one) => sum + key(one), 0)
const resistance = layers => total(layers, one => one.thickness / one.conductivity)

/** Heat stored per m² within `reach` metres of the room or up to the first insulation. */
export function stored(fromRoom, reach) {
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

/** Cells of 1 cm or less with half of each at either end. */
function fine(layers) {
  const heat = [0]
  const ua = []
  for (const { thickness, conductivity, density, heat: specific } of layers) {
    const cells = Math.max(1, Math.ceil(thickness / cell - 1e-9))
    const half = thickness / cells * density * specific / 2
    for (let i = 0; i < cells; i++) {
      heat[heat.length - 1] += half
      heat.push(half)
      ua.push(conductivity * cells / thickness)
    }
  }
  return { heat, ua }
}

/** The faces' stores as `year` counts them, to `reach` metres and without any resistance inside the store. */
function lumped(layers, reach, inner) {
  return inner ? { heat: [stored(layers, reach), stored([...layers].reverse(), reach)], ua: [1 / resistance(layers)] }
    : { heat: [stored(layers, reach), 0], ua: [1 / resistance(layers)] }
}

const plans = {
  dwelling: ({ building }) => {
    const house = dwelling(building, 'household')
    return { layers: house.layers, volumes: house.rooms.map(room => room.volume), partitions: house.partitions }
  },
  room: ({ building, shell }) => {
    const { rooms, partitions } = buildings[building]
    return { layers: shells[shell], volumes: rooms.map(room => room.volume),
      partitions: partitions.map(({ a, b }) => ({ a, b, kind: 'partition', area: partitionArea })) }
  }
}

/** How a face looks from the room, for natural convection: 1 looks up like a floor, −1 down like a ceiling. */
const looks = { wall: 0, roof: -1, floor: 1 }

/** Faces of a building. `reach` in metres lumps the stores of each face, without it every layer is resolved. */
export function facesOf(one, input, reach) {
  const { layers, volumes, partitions } = plans[one.kind](one)
  const names = input.zones.map(zone => zone.name)
  const thickness = kind => total(layers[kind], each => each.thickness)
  const chain = (list, inner, depth) => reach === undefined ? fine(list) : lumped(list, depth, inner)
  const outer = input.zones.flatMap((zone, room) => zone.envelope.map(path => {
    if (path.kind === 'glass') return { room, path, area: path.area, looks: 0 }
    const kind = path.kind === 'ground' || path.tilt === 180 ? 'floor' : path.tilt === 0 ? 'roof' : 'wall'
    const fromRoom = [...layers[kind]].reverse()
    return { room, path, area: path.area, looks: looks[kind], inside: resistance(fromRoom),
      ...chain(fromRoom, false, reach) }
  }))
  const inner = partitions.map(({ a, b, kind, area }) => ({ rooms: [names.indexOf(a), names.indexOf(b)], area,
    looks: kind === 'between' ? [-1, 1] : [0, 0],
    ...chain(layers[kind], true, Math.min(reach ?? 0, thickness(kind) / 2)) }))
  return { outer, inner, volumes }
}
