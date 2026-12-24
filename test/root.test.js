// Cube roots against cubes that are exact, against the standard function and at the ends of the range.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cubeRoot } from '../dist/year/root.js'

const near = (value, expected) => assert.ok(Math.abs(value / expected - 1) < 1e-14, value + ' vs ' + expected)

test('the cube root of a cube is its side, from a picometre to the width of the solar system', () => {
  for (const side of [1, 2, 3, 5, 7, 10, 101, 1e-12, 1e13]) near(cubeRoot(side * side * side), side)
})

test('it follows the standard function over three octaves, where the first guess repeats, and far beyond', () => {
  for (let i = 0; i < 30000; i++) {
    const x = 1 + 7 * i / 30000
    near(cubeRoot(x), Math.cbrt(x))
    near(cubeRoot(x * 2 ** -300), Math.cbrt(x) * 2 ** -100)
    near(cubeRoot(x * 2 ** 300), Math.cbrt(x) * 2 ** 100)
  }
})

test('nothing has no root, and next to nothing has none either', () => {
  assert.equal(cubeRoot(0), 0)
  assert.equal(cubeRoot(Number.MIN_VALUE), 0)
  near(cubeRoot(1e-198), 1e-66)
  assert.ok(Number.isNaN(cubeRoot(NaN)))
})

test('it has the same bits on every processor', () => {
  const roots = Float64Array.from({ length: 20000 }, (_, i) => cubeRoot(i * i / 7e4 + i / 1e9))
  const bytes = new DataView(new ArrayBuffer(8 * roots.length))
  roots.forEach((root, i) => bytes.setFloat64(8 * i, root, true))
  assert.equal(createHash('sha256').update(new Uint8Array(bytes.buffer)).digest('hex'), '230133694e2f8e8581dd877d103a663dd140a560255e83fd94e5b8bfea3c9061')
})
