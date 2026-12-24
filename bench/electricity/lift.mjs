// Electricity of a split unit from a few of its points: Carnot's work between indoor and outdoor air, moved apart by
// the coils in proportion to the output, over one constant efficiency. A trial for the bench, no part of the library.
const kelvin = 273.15
/** Kelvins between air and refrigerant that stay at the smallest output. */
const base = 7.5

function terms(kind, room, outdoors, load, rated) {
  const lift = Math.max(base + (kind === 'cooling' ? outdoors - room : room - outdoors), 1)
  return [load * lift / (room + kelvin), load * load / rated * 30 / (room + kelvin)]
}

/** Least squares of the relative error with both factors nonnegative. Points are { outdoors, load, cop }. */
export function fit(kind, room, rated, points) {
  const rows = points.map(({ outdoors, load, cop }) => terms(kind, room, outdoors, load, rated).map(x => x * cop / load))
  const sum = f => rows.reduce((total, row) => total + f(row), 0)
  const [aa, bb, ab, a, b] = [sum(r => r[0] ** 2), sum(r => r[1] ** 2), sum(r => r[0] * r[1]), sum(r => r[0]), sum(r => r[1])]
  const det = aa * bb - ab * ab
  const pair = [(a * bb - b * ab) / det, (b * aa - a * ab) / det]
  const factors = pair[0] < 0 ? [0, b / bb] : pair[1] < 0 ? [a / aa, 0] : pair
  return (outdoors, load) => {
    const [x, y] = terms(kind, room, outdoors, load, rated)
    return factors[0] * x + factors[1] * y
  }
}

/** Below its least output the unit switches on and off. */
export function electricity(power, { least, cd }) {
  return (outdoors, load) => {
    if (load <= 0) return 0
    if (load >= least) return power(outdoors, load)
    const share = load / least
    return power(outdoors, least) * share / (1 - cd * (1 - share))
  }
}
