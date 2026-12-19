// The ventilation entry resolves through package exports and loads no transcendental dependency.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ventilation } from 'aich-hvac/ventilation'
import { ventilation as root } from 'aich-hvac'

test('ventilation entry matches the root export', () => {
  assert.deepEqual(ventilation(80, { category: 'II' }), root(80, { category: 'II' }))
  assert.equal(ventilation(80, { category: 'II' }).lps, 80 * 0.42)
})

test('ventilation entry imports only arithmetic modules', () => {
  for (const file of ['ventilation', 'range', 'rules']) {
    const text = readFileSync(new URL(`../dist/${file}.js`, import.meta.url), 'utf8')
    assert.doesNotMatch(text, /^import .*@stdlib/m)
  }
})
