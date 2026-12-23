// Simple zones for the comparison of set points by hour, described once for both programs.
// One room of 48 m² or three in a row of 24 m² each, with a light or a heavy shell. No project data.
const layer = (name, thickness, conductivity, density, heat) =>
  ({ name, thickness, conductivity, density, heat })
const siding = layer('siding', 0.009, 0.14, 530, 900)
const board = layer('plasterboard', 0.012, 0.16, 950, 840)
const block = layer('block', 0.1, 0.51, 1400, 1000)
const slab = layer('slab', 0.1, 1.13, 1400, 1000)
const wool = thickness => layer('wool', thickness, 0.04, 12, 840)

/** Layers from outside to inside. Partitions are symmetric. */
export const shells = {
  light: {
    wall: [siding, wool(0.066), board], roof: [siding, wool(0.112), board],
    floor: [wool(0.2), layer('timber', 0.025, 0.14, 650, 1200)], partition: [board, wool(0.05), board]
  },
  heavy: {
    wall: [siding, wool(0.0615), block], roof: [siding, wool(0.112), slab],
    floor: [wool(0.2), slab], partition: [block]
  }
}

export const glazing = { u: 3, shgc: 0.787 }
/** Clear double glazing by EnergyPlus Engineering Reference 26.2 §7.7.4 for that U and SHGC. */
export const incidence = [1, 0.9966, 0.9895, 0.983, 0.9731, 0.9389, 0.8456, 0.6582, 0.3655, 0]
export const film = 29.3
export const airChanges = 0.5
export const height = 2.7
const depth = 6

const facing = { north: 0, east: 90, south: 180, west: 270 }

/** A wall runs from `from` to `to`, left to right as seen from outside. Its window is centred. */
function wall(side, west, east, glass) {
  const ends = {
    south: [[west, 0], [east, 0]], east: [[east, 0], [east, depth]],
    north: [[east, depth], [west, depth]], west: [[west, depth], [west, 0]]
  }[side]
  const width = side === 'south' || side === 'north' ? east - west : depth
  return { side, ends, azimuth: facing[side], width, gross: width * height, glass }
}

function room(name, west, east, glass) {
  const floor = (east - west) * depth
  return {
    name, west, east, depth, floor, volume: floor * height, sensible: 5 * floor, latent: 1.5 * floor,
    walls: Object.entries(glass).map(([side, area]) => wall(side, west, east, area))
  }
}

export const buildings = {
  one: { rooms: [room('room', 0, 8, { south: 4, east: 0, north: 0, west: 4 })], partitions: [] },
  three: {
    rooms: [
      room('west', 0, 4, { south: 2, north: 0, west: 3 }),
      room('middle', 4, 8, { south: 3, north: 0 }),
      room('east', 8, 12, { south: 2, east: 3, north: 0 })
    ],
    partitions: [{ a: 'west', b: 'middle', at: 4 }, { a: 'middle', b: 'east', at: 8 }]
  }
}
export const partitionArea = depth * height

export const resistance = layers => layers.reduce((sum, one) => sum + one.thickness / one.conductivity, 0)

/** Conditioned in every hour, or from 18:00 to 07:00. */
export const evening = hour => hour >= 18 || hour < 7
export const heat = 20
export const cool = 24
