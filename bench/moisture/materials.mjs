// Moisture properties of the inside faces, and the buffer of whole houses as measured. Every number has a public source.
// NREL/JA-5500-68907 is https://www.osti.gov/servlets/purl/1422029, table 2 and equations 14 and 15.
// NREL/JA-5500-65149 is https://www.osti.gov/servlets/purl/1239643, table 2.
// BYG-DTU R-126 is https://backend.orbit.dtu.dk/ws/portalfiles/portal/2415500/byg-r126.pdf, table 3-1 of appendix 3.

/** Saturation pressure at 24 °C, for which the depths are stated, in Pa. */
const saturation = 2985
const day = 86400
const depth = ({ density, permeability, curve: [a, b, c, d] }, period) => {
  const slope = a * b * 0.5 ** (b - 1) + c * d * 0.5 ** (d - 1)
  return Math.sqrt(permeability * saturation * period / (density * slope * Math.PI))
}
/** Depths for a period of a day and of three weeks. */
const deep = material => ({ ...material, first: depth(material, day), second: depth(material, 21 * day) })

/** Density in kg/m³, permeability in kg/(m s Pa), moisture content a φ^b + c φ^d in kg/kg. */
export const materials = {
  drywall: deep({ density: 850, permeability: 2.23e-11, curve: [0.0069, 0.9066, 0.0404, 22.112] }),
  wood: deep({ density: 512, permeability: 2.05e-12, curve: [0.15, 8.511, 0.167, 0.965] }),
  /** From 33 to 75 %: 28 to 74 kg/m³, and a Kirchhoff potential of 2 to 12.5 e-10 kg/(m s) at 20 °C (2339 Pa). */
  cement: deep({ density: 2250, permeability: 10.5e-10 / 0.42 / 2339, curve: [46 / 0.42 / 2250, 1, 0, 1] })
}
/** 5 perms of paint in kg/(m² s Pa), as on the drywall and wood of the houses in NREL/JA-5500-68907. */
export const paint = 2.9e-10
export const furniturePerFloor = 0.75

/** What the inside layers of the dwellings are made of. Screed carries no paint. */
export const faces = {
  'gypsum 0.016': ['drywall', paint], 'timber 0.025': ['wood', paint],
  'mortar 0.015': ['cement', paint], 'mortar 0.05': ['cement', 0]
}

const measured = (area, floor, first, second) =>
  ({ perFloor: area / floor, permeability: 2.5e-11, slope: 10, first, second })
/** Whole houses: the area that buffers per m² of floor and the depths. `slope` is in kg/m³ from dry to saturated. */
export const houses = { furnished: measured(504, 195, 0.020, 0.176), bare: measured(162, 143, 0.019, 0.113) }

/** Moisture from a household by the number of its people, kg a day for 1 to 5. NREL/JA-5500-70268, table 3. */
const perDay = [3.42, 5.46, 7.19, 8.85, 10.36]
export function moistureOf(people) {
  const low = Math.min(perDay.length - 1, Math.floor(people))
  return perDay[low - 1] + (people - low) * (perDay[low] - perDay[low - 1])
}
