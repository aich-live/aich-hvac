// Three synthetic dwellings for the study of heating, described once for both programs. Rectangular rooms on a
// closed rectangular plan. No project data. Lengths in metres, layers from outside to inside.
const layer = (name, thickness, conductivity, density, heat) =>
  ({ name, thickness, conductivity, density, heat })
const stucco = layer('stucco', 0.02, 0.72, 1856, 840)
const siding = layer('siding', 0.025, 0.114, 425, 1630)
const foam = thickness => layer('foam', thickness, 0.036, 20, 1210)
const batt = thickness => layer('batt', thickness, 0.05, 19, 960)
const gypsum = layer('gypsum', 0.016, 0.16, 800, 1090)
const mortar = thickness => layer('mortar', thickness, 1.4, 1920, 900)
const brick = thickness => layer('brick', thickness, 0.895, 1920, 790)
const concrete = thickness => layer('concrete', thickness, 1.95, 2240, 900)
const slab = [foam(0.05), concrete(0.15), mortar(0.05)]
const terrace = [mortar(0.03), foam(0.1), concrete(0.18), mortar(0.015)]

/** `between` runs from the lower room to the upper one. */
const shells = {
  timber: {
    wall: [siding, batt(0.1), gypsum], roof: [siding, batt(0.2), gypsum], floor: slab,
    partition: [gypsum, batt(0.07), gypsum], between: [gypsum, batt(0.15), layer('timber', 0.025, 0.129, 496, 1630)]
  },
  masonry: {
    wall: [stucco, foam(0.05), brick(0.15), mortar(0.015)], roof: terrace, floor: slab,
    partition: [mortar(0.015), brick(0.09), mortar(0.015)], between: [mortar(0.015), concrete(0.18), mortar(0.05)]
  },
  concrete: {
    wall: [stucco, foam(0.05), concrete(0.15), mortar(0.015)], roof: terrace, floor: slab,
    partition: [mortar(0.015), brick(0.09), mortar(0.015)], between: [mortar(0.015), concrete(0.18), mortar(0.05)]
  }
}

/** Low-emissivity double glazing with its frame, and a share of each facade by the way it faces. */
export const glazing = { u: 2, shgc: 0.5 }
const glassShare = { north: 0.08, east: 0.12, south: 0.25, west: 0.12 }

export const height = 2.7
export const airChanges = 0.5
/** Of open windows. */
export const windowChanges = 5
export const heat = 20
export const cool = 24
export const outerFilm = 29.3
const soil = 1.5

/** Plans: storeys from the ground up, rooms as [west, south, east, north]. */
const plans = {
  'timber 60': { shell: 'timber', bedrooms: 2, storeys: [[[0, 0, 5, 6], [5, 0, 10, 3], [5, 3, 8, 6], [8, 3, 10, 6]]] },
  'masonry 174': { shell: 'masonry', bedrooms: 4, storeys: [[[0, 0, 8, 7], [8, 0, 14.5, 7], [0, 7, 4, 12],
    [4, 7, 8, 12], [8, 7, 10, 12], [10, 7, 12, 12], [12, 7, 14.5, 12]]] },
  'concrete 294': { shell: 'concrete', bedrooms: 5, storeys: [
    [[0, 0, 9, 6], [9, 0, 14, 6], [0, 6, 6, 10.5], [6, 6, 14, 10.5]],
    [[0, 0, 5, 6], [5, 0, 10, 6], [10, 0, 14, 6], [0, 6, 5, 10.5], [5, 6, 9, 10.5], [9, 6, 14, 10.5]]] }
}

const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c))

function outerWalls([w, s, e, n], [west, south, east, north]) {
  const wall = (side, azimuth, from, to) => {
    const gross = Math.hypot(to[0] - from[0], to[1] - from[1]) * height
    return { side, azimuth, ends: [from, to], gross, glass: gross * glassShare[side] }
  }
  return [
    ...s === south ? [wall('south', 180, [w, s], [e, s])] : [], ...e === east ? [wall('east', 90, [e, s], [e, n])] : [],
    ...n === north ? [wall('north', 0, [e, n], [w, n])] : [], ...w === west ? [wall('west', 270, [w, n], [w, s])] : []
  ]
}

function neighbours(rooms) {
  const found = []
  for (const [i, a] of rooms.entries()) {
    for (const b of rooms.slice(i + 1)) {
      const [p, q] = [a.at, b.at]
      const same = a.storey === b.storey
      const alongY = p[2] === q[0] || q[2] === p[0] ? overlap(p[1], p[3], q[1], q[3]) : 0
      const alongX = p[3] === q[1] || q[3] === p[1] ? overlap(p[0], p[2], q[0], q[2]) : 0
      const plan = overlap(p[0], p[2], q[0], q[2]) * overlap(p[1], p[3], q[1], q[3])
      if (same && alongX + alongY > 0) {
        found.push({ a: a.name, b: b.name, kind: 'partition', area: (alongX + alongY) * height, turned: alongX > 0 })
      } else if (b.storey === a.storey + 1 && plan > 0) {
        found.push({ a: a.name, b: b.name, kind: 'between', area: plan })
      }
    }
  }
  return found
}

/** Rooms full in every hour, 2 people in each and 10 W/m², or a household always at home. NREL/TP-550-49426,
 * equation 28 and table 44, gives its people and their heat. 4000 kWh of electricity a year is a round figure. */
const uses = {
  full: ({ floor }) => 2 * 70 + 10 * floor,
  household: ({ floor }, { area, bedrooms }) => floor / area * ((0.59 * bedrooms + 0.87) * 64.5 + 4e6 / 8760)
}
export const useNames = Object.keys(uses)
export const dwellingNames = Object.keys(plans)

export const resistance = layers => layers.reduce((sum, one) => sum + one.thickness / one.conductivity, 0)

/** Soil under a floor of area A and perimeter P: heat leaves along arcs from the floor to its edge. */
function soilResistance(area, perimeter, own) {
  const reach = area / perimeter
  return 1 / (soil / Math.PI / reach * Math.log(1 + Math.PI * reach / (soil * own))) - own
}

export function dwelling(name, use) {
  const { shell, bedrooms, storeys } = plans[name]
  const bounds = [0, 1, 2, 3].map(k => Math[k < 2 ? 'min' : 'max'](...storeys[0].map(room => room[k])))
  const rooms = storeys.flatMap((list, storey) => list.map((at, i) => {
    const floor = (at[2] - at[0]) * (at[3] - at[1])
    return { name: `s${storey}r${i}`, storey, at, floor, volume: floor * height, walls: outerWalls(at, bounds),
      grounded: storey === 0, roofed: storey === storeys.length - 1 }
  }))
  const area = rooms.reduce((sum, room) => sum + room.floor, 0)
  for (const room of rooms) room.sensible = uses[use](room, { area, bedrooms })
  const [across, along] = [bounds[2] - bounds[0], bounds[3] - bounds[1]]
  const layers = shells[shell]
  return { name, layers, rooms, partitions: neighbours(rooms), area, people: 0.59 * bedrooms + 0.87,
    soil: soilResistance(across * along, 2 * (across + along), 1 / 8.29 + resistance(layers.floor) + 1 / outerFilm) }
}
