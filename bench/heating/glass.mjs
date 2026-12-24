// SHGC by angle of incidence for glazing known by its U-value and SHGC only: the simple window model of the
// EnergyPlus 26.2 Engineering Reference, section 7.7.4. Bins for U from 1.7 to 3.41 and SHGC from 0.3 to 0.5.

/** Coefficients of 1, c, c² … of the cosine c, tables 7.5 and 7.6, curves F to I. */
const transmittance = [[0, 1.21, 3.14, -6.37, 3.03], [0, 1.09, 3.54, -6.84, 3.23], [0, 0.98, 3.83, -7.13, 3.33],
  [0, 0.79, 3.93, -6.86, 3.15]]
const reflectance = [[1, -3.15, 10.98, -13.14, 5.32], [1, -3.25, 11.32, -13.54, 5.49], [1, -3.39, 11.7, -13.94, 5.64],
  [1, -4.06, 13.55, -15.74, 6.27]]

const value = (factors, c) => factors.reduceRight((sum, factor) => sum * c + factor, 0)
const mean = (curves, c) => curves.reduce((sum, one) => sum + value(one, c), 0) / curves.length

/** Films in W/(m² K) at the winter rating of the U-value. */
export const innerFilm = u => 0.359073 * Math.log(u) + 6.949915
export const outerFilm = u => 0.025342 * u + 29.163853

export function incidence({ u, shgc }) {
  const through = 0.085775 * shgc * shgc + 0.963954 * shgc - 0.084958
  const kept = shgc - through
  const between = 1 / u - 1 / innerFilm(u) - 1 / outerFilm(u)
  const inside = 1 / (199.8208128 * kept ** 3 - 90.639733 * kept ** 2 + 19.737055 * kept + 6.766575)
  const outside = 1 / (5.763355 * kept + 20.541528)
  const inward = (outside + between / 2) / (outside + between + inside)
  const back = 1 - through - kept / inward
  const admitted = degrees => {
    const c = Math.cos(degrees * Math.PI / 180)
    const share = mean(transmittance, c)
    const passed = Math.min(1, Math.max(0, through * share))
    const reflected = Math.min(1 - passed, back + (1 - back) * (mean(reflectance, c) - share))
    return passed + inward * (1 - passed - reflected)
  }
  return Array.from({ length: 10 }, (_, i) => i === 9 ? 0 : Math.min(1, admitted(i * 10) / admitted(0)))
}
