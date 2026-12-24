// Cube root by + − × ÷ alone, so that it has the same bits on every processor.

const number = new Float64Array(1)
const words = new Uint32Array(number.buffer)
const [low, high] = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1 ? [0, 1] as const : [1, 0] as const

/** Two thirds of the exponent bias, 715128832, which a third of the bits lacks. The guess would then be up to 6 %
 * high and never low. With a little less it is at most 3.2 % off either way. */
const offset = 715094000

/**
 * Cube root of a value from 0, to 1e-14 of itself. A third of the upper bits is a guess, and each of two steps
 * of Halley's method, r (r³ + 2x) / (2r³ + x), triples its correct digits. Values below 1e-200 count as 0.
 */
export function cubeRoot(x: number) {
  if (x < 1e-200) return 0
  number[0] = x
  words[high] = words[high]! / 3 + offset
  words[low] = 0
  const guess = number[0]
  const cube = guess * guess * guess
  const near = guess * (cube + 2 * x) / (2 * cube + x)
  const again = near * near * near
  return near * (again + 2 * x) / (2 * again + x)
}
