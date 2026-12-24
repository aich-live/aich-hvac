// What each run leaves out. `both` changes the two inputs alike, `plus` only that of EnergyPlus and `mine` only that
// of `year`. A mechanism that costs nothing when it is left out explains nothing.
//
// films       inside convection held at the 2.5 W/(m² K) of the circuit in place of TARP
// storage     no layer stores heat
// sky         longwave from the sky as from a black body at outdoor air temperature
// outside     one constant outside film to outdoor air, without sky or wind (EnergyPlus SimpleCombined)
// sun         no sunlight
// glass       wall in place of windows
// ground      adiabatic ground floor
// partitions  adiabatic faces between rooms
// leakage     no air change
// hour end    `year` gets the mean of each hour as EnergyPlus interpolates it
// 25 cm       `year` stores heat to that depth in place of 10 cm
// air control EnergyPlus holds the operative temperature: no counterpart in `year`
const both = (...names) => ({ plus: names, mine: names })
const everything = ['films', 'storage', 'outside', 'sun', 'partitions', 'ground']
const split = names => ({ plus: names, mine: names.filter(name => name !== 'films') })

/** One mechanism at a time, together, and all but one. */
export const mechanisms = {
  'base': both(),
  'films': split(['films']),
  'storage': both('storage'),
  'sky': both('sky'),
  'outside': both('outside'),
  'sun': both('sun'),
  'glass': both('glass'),
  'ground': both('ground'),
  'partitions': both('partitions'),
  'leakage': both('leakage'),
  'hour end': { plus: [], mine: ['hour end'] },
  '25 cm': { plus: [], mine: ['25 cm'] },
  'air control': { plus: ['air control'], mine: [] },
  ...Object.fromEntries(everything.slice(1).map((_, i) =>
    [`ladder ${everything.slice(0, i + 2).join(' ')}`, split(everything.slice(0, i + 2))])),
  ...Object.fromEntries(everything.map(name =>
    [`all but ${name}`, split(everything.filter(one => one !== name))]))
}

/** Choices that both programs leave to their user: inside convection of EnergyPlus and depths of `year`. */
export const choices = {
  'base': both(),
  ...Object.fromEntries(['Simple', 'CeilingDiffuser', 'AdaptiveConvectionAlgorithm', 'ASTMC1340'].map(name =>
    [`inside ${name}`, { plus: [`inside ${name}`], mine: [] }])),
  ...Object.fromEntries([15, 20, 30, 50].map(depth => [`${depth} cm`, { plus: [], mine: [`${depth} cm`] }]))
}

/** Nothing is cooled, and windows open above 24 °C while it is cooler outside. Counts operative hours above 28 °C. */
export const warm = {
  'aired': both('cooling'),
  'aired films': { plus: ['cooling', 'films'], mine: ['cooling'] },
  ...Object.fromEntries([15, 25].map(depth =>
    [`aired ${depth} cm`, { plus: ['cooling'], mine: ['cooling', `${depth} cm`] }]))
}

/** The base beside engines with a second store. */
export const nodes = { 'base': both() }
