// One or two stores for a zone from the layers of its faces, by the theory of heat conduction. Nothing is fitted.
// Each face is a chain of cells from the room to the first insulation, or to the middle of a partition, where no
// heat passes. The surface node of the circuit meets it through 9.1 W/(m² K).
const film = 9.1
/** Angular frequency of the daily wave, 1/s. */
export const daily = 2 * Math.PI / 86400
const cell = 0.005

/** The store of a face as heat at the nodes in J/(m² K) and conductance between them in W/(m² K). */
export function chainOf(fromRoom, reach = Infinity) {
  const heat = [0]
  const ua = []
  let left = reach
  for (const { thickness, conductivity, density, heat: specific } of fromRoom) {
    if (density < 100 || left <= 1e-9) break
    const depth = Math.min(thickness, left)
    left -= depth
    const cells = Math.max(1, Math.ceil(depth / cell - 1e-9))
    const half = depth / cells * density * specific / 2
    for (let i = 0; i < cells; i++) {
      heat[heat.length - 1] += half
      heat.push(half)
      ua.push(conductivity * cells / depth)
    }
  }
  return { heat, ua }
}

const divide = ([a, b], [c, d]) => [(a * c + b * d) / (c * c + d * d), (b * c - a * d) / (c * c + d * d)]

/** Heat that a face takes up per kelvin of a wave of 24 h at the surface node, W/(m² K): real and imaginary part. */
function admittance({ heat, ua }) {
  let y = [0, daily * heat.at(-1)]
  const behind = (y, ua) => divide([y[0] * ua, y[1] * ua], [y[0] + ua, y[1]])
  for (let k = ua.length - 1; k >= 0; k--) {
    const [re, im] = behind(y, ua[k])
    y = [re, im + daily * heat[k]]
  }
  return behind(y, film)
}

/** The one store that takes up the daily wave as all faces together do, in size and in time. */
export function oneStore(faces) {
  const [re, im] = faces.reduce(([a, b], { area, chain }) => {
    const [c, d] = admittance(chain)
    return [a + area * c, b + area * d]
  }, [0, 0])
  const square = re * re + im * im
  return { area: square / re / film, capacity: square / im / daily }
}

/** Temperatures of a chain for one kelvin at the surface node that grows as e^(pt). */
function grown({ heat, ua }, p) {
  const n = heat.length
  const [stiff, share] = [new Float64Array(n), new Float64Array(n)]
  for (let k = n - 1; k >= 0; k--) {
    const back = k < n - 1 ? ua[k] * (1 - share[k + 1]) : 0
    const front = k ? ua[k - 1] : film
    stiff[k] = p * heat[k] + back + front
    share[k] = front / stiff[k]
  }
  const values = new Float64Array(n)
  for (let k = 0; k < n; k++) values[k] = share[k] * (k ? values[k - 1] : 1)
  return values
}

/** Two stores that hold as much heat as the faces, over as much area, and take up a temperature that grows as e^(pt)
 * at the same rate and slope over p, with p that of the daily wave. This is the projection of the conduction
 * equations on their solutions for p = 0 and p. */
export function twoStores(faces, p = daily) {
  let [c11, c12, c22, g22, b1, b2] = [0, 0, 0, 0, 0, 0]
  for (const { area, chain } of faces) {
    const { heat, ua } = chain
    const x = grown(chain, p).map(value => 1 - value)
    b1 += area * film
    b2 += area * film * x[0]
    g22 += area * film * x[0] * x[0]
    heat.forEach((each, k) => {
      c11 += area * each
      c12 += area * each * x[k]
      c22 += area * each * x[k] * x[k]
      if (k) g22 += area * ua[k - 1] * (x[k] - x[k - 1]) ** 2
    })
  }
  return branches({ c11, c12, c22, g11: b1, g12: b2, g22 }, [b1, b2])
}

/** Splits the pair of coupled equations into two stores side by side. */
function branches({ c11, c12, c22, g11, g12, g22 }, [b1, b2]) {
  // det(G − λC) = 0 gives the two rates λ in 1/s.
  const a = c11 * c22 - c12 * c12
  const b = -(g11 * c22 + g22 * c11 - 2 * g12 * c12)
  const c = g11 * g22 - g12 * g12
  const root = Math.sqrt(Math.max(0, b * b - 4 * a * c))
  return [(-b - root) / (2 * a), (-b + root) / (2 * a)].map(rate => {
    const [u, v] = [g12 - rate * c12, -(g11 - rate * c11)]
    const conducts = u * u * g11 + 2 * u * v * g12 + v * v * g22
    const area = (u * b1 + v * b2) ** 2 / conducts / film
    return { area, capacity: area * film / rate }
  })
}
