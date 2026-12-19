// Finite range guard shared by every module. It has no imports, so arithmetic entries stay dependency free.
export function range(x: number, name: string, low = 0, high = Infinity) {
  if (!Number.isFinite(x) || x < low || x > high) throw new RangeError(name)
  return x
}
