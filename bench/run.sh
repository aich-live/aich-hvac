#!/usr/bin/env bash
# Dispatcher gate for Linux, Node 22+. Run from the checkout root.
# The only weather download is this checksum-pinned public validation input.
set -euo pipefail
git rev-parse HEAD
npm ci
npm test
npm run site:build

baseline=9f21b0ab2740ee819dd1c944b1d15cccc4d1db1c
dir=$(mktemp -d)
git archive "$baseline" src tsconfig.json package.json | tar -x -C "$dir"
ln -s "$PWD/node_modules" "$dir/node_modules"
node_modules/.bin/tsc -p "$dir"
sed '/^test(/,$d' test/design.test.js > "$dir/compare.mjs"
cat >> "$dir/compare.mjs" <<'JS'
import * as old from './dist/index.js'
import * as current from 'aich-hvac'
const snapshot = api => JSON.stringify({
  design: api.zone(day, [room]),
  solar: Array.from({ length: 288 }, (_, i) => {
    const month = 1 + Math.floor(i / 24)
    const hour = api.solarHour(i % 24, month, 100, 7)
    return api.sun(14, month, hour)
  })
})
assert.equal(snapshot(old), snapshot(current))
console.log('Legacy snapshots byte-identical')
JS
sed -i "s|from '../dist/index.js'|from './dist/index.js'|;s|from 'aich-hvac'|from '$PWD/dist/index.js'|" \
  "$dir/compare.mjs"
node "$dir/compare.mjs"

status=0
node bench/year.mjs || status=1
base=https://raw.githubusercontent.com/NatLabRockies/EnergyPlus/develop/weather
curl -fsSL "$base/Drycold_blast.epw" -o "$dir/weather.epw"
echo "962204c689f9bb2512f576507124b64af535423ef46c9106e96df25d49793eb9  $dir/weather.epw" | sha256sum -c -
node bench/bestest.mjs "$dir/weather.epw" || status=1
exit "$status"
