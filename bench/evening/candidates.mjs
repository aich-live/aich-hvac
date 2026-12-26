// The changes under trial, each as a function from a building's input to a result in the form of `year`.
import { year } from 'aich-hvac'
import { engine } from './engine.mjs'
import { dwelling } from '../heating/dwellings.mjs'
import { buildings, partitionArea, shells } from '../hours/rooms.mjs'
import { chainOf, oneStore, twoStores } from './stores.mjs'

const thickness = layers => layers.reduce((sum, one) => sum + one.thickness, 0)
const inwards = layers => chainOf([...layers].reverse())
const half = layers => chainOf(layers, thickness(layers) / 2)

/** The faces of a room that hold heat: area in m² and the chain of its cells. */
function dwellingFaces({ building }, name) {
  const { layers, rooms, partitions } = dwelling(building, 'household')
  const room = rooms.find(one => one.name === name)
  return [
    ...room.walls.map(w => ({ area: w.gross - w.glass, chain: inwards(layers.wall) })),
    ...room.roofed ? [{ area: room.floor, chain: inwards(layers.roof) }] : [],
    ...room.grounded ? [{ area: room.floor, chain: inwards(layers.floor) }] : [],
    ...partitions.flatMap(({ a, b, kind, area }) => a === name ? [{ area, chain: half(layers[kind]) }]
      : b === name ? [{ area, chain: half([...layers[kind]].reverse()) }] : [])
  ]
}

function roomFaces({ building, shell }, name) {
  const layers = shells[shell]
  const { rooms, partitions } = buildings[building]
  const room = rooms.find(one => one.name === name)
  const between = partitions.filter(({ a, b }) => a === name || b === name).length * partitionArea
  return [
    ...room.walls.map(w => ({ area: w.gross - w.glass, chain: inwards(layers.wall) })),
    { area: room.floor, chain: inwards(layers.roof) }, { area: room.floor, chain: inwards(layers.floor) },
    ...between ? [{ area: between, chain: half(layers.partition) }] : []
  ]
}

export const facesOf = (one, name) => one.kind === 'dwelling' ? dwellingFaces(one, name) : roomFaces(one, name)

const layer = (thickness, conductivity, density, heat) => ({ thickness, conductivity, density, heat })
const board = thickness => layer(thickness, 0.16, 950, 840)
/** Inner layers of BESTEST 600 and 900, NREL/TP-472-6231 tables 1-3 and 1-14, on the areas of bestest.mjs. */
export const bestestFaces = heavy => [
  { area: 63.6, chain: chainOf([heavy ? layer(0.1, 0.51, 1400, 1000) : board(0.012)]) },
  { area: 48, chain: chainOf([board(0.01)]) },
  { area: 48, chain: chainOf([heavy ? layer(0.08, 1.13, 1400, 1000) : layer(0.025, 0.14, 650, 1200)]) }
]

const withOne = (input, facesFor) => ({ ...input, zones: input.zones.map(zone => {
  const { area, capacity } = oneStore(facesFor(zone.name))
  return { ...zone, massArea: area, capacity }
}) })

const withTwo = (input, facesFor) => ({ ...input, zones: input.zones.map(zone => {
  const [slow, fast] = twoStores(facesFor(zone.name)).sort((a, b) => b.capacity - a.capacity)
  return { ...zone, massArea: slow.area, capacity: slow.capacity, second: fast }
}) })

const two = await engine('trial second')
const films = await engine('trial films within')

/** `facesFor` gives the faces of a room by its name. */
export const candidates = {
  'today': input => year(input),
  'one store': (input, facesFor) => year(withOne(input, facesFor)),
  'two stores': (input, facesFor) => two(withTwo(input, facesFor)),
  'film by difference': input => films(input),
  'one store and film': (input, facesFor) => films(withOne(input, facesFor))
}
