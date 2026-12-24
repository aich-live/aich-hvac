// Buffers of a room for `humidity`: one as measured in a whole house, or one for each kind of inside face.
import { faces, furniturePerFloor, houses, materials } from './materials.mjs'

export const measuredBuffer = name => (_, room) => {
  const { perFloor, permeability, slope, first, second } = houses[name]
  return [{ area: perFloor * room.floor, permeability, first, second, slope: () => slope }]
}

function buffer([name, permeance], area) {
  const { density, permeability, curve: [a, b, c, d], first, second } = materials[name]
  const slope = c === 0 ? () => density * a
    : x => density * (a * b * x ** (b - 1) + c * d * x ** (d - 1))
  return { area, permeability, permeance, first, second, slope: x => slope(Math.min(1, Math.max(0.05, x))) }
}

/** Inside faces by their material, painted as listed, and furniture of bare wood. */
export function buffersOf({ layers, partitions }, room) {
  const areas = new Map()
  const add = (layer, area) => {
    const key = `${layer.name} ${layer.thickness}`
    areas.set(key, (areas.get(key) ?? 0) + area)
  }
  for (const wall of room.walls) add(layers.wall.at(-1), wall.gross - wall.glass)
  if (room.roofed) add(layers.roof.at(-1), room.floor)
  if (room.grounded) add(layers.floor.at(-1), room.floor)
  for (const { a, b, kind, area } of partitions) {
    if (a === room.name) add(layers[kind][0], area)
    if (b === room.name) add(layers[kind].at(-1), area)
  }
  return [...[...areas].map(([key, area]) => buffer(faces[key], area)),
    buffer(['wood', 0], furniturePerFloor * room.floor)]
}
