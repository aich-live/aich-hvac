#!/usr/bin/env bash
# Electricity of two measured split units over a year. Linux x86_64. Run from the root of a checkout.
set -euo pipefail
work=$(mktemp -d)
if ! command -v node > /dev/null; then
  curl -fsSL -o "$work/node.tar.xz" https://nodejs.org/dist/v22.20.0/node-v22.20.0-linux-x64.tar.xz
  mkdir "$work/node"
  tar xJf "$work/node.tar.xz" -C "$work/node" --strip-components=1
  export PATH=$work/node/bin:$PATH
fi
npm ci --ignore-scripts --no-audit --no-fund > /dev/null
npm run -s build
base=https://raw.githubusercontent.com/NatLabRockies/EnergyPlus/develop/weather
files=()
for name in USA_IL_Chicago-OHare.Intl.AP.725300_TMY3 USA_CO_Golden-NREL.724666_TMY3 \
  USA_FL_Tampa.Intl.AP.722110_TMY3 USA_CA_San.Francisco.Intl.AP.724940_TMY3; do
  curl -fsSL "$base/$name.epw" -o "$work/$name.epw"
  files+=("$work/$name.epw")
done
node bench/electricity/compare.mjs "${files[@]}"
