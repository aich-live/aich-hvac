#!/usr/bin/env bash
# Compare indoor moisture with EnergyPlus 26.2.0 on Linux x86_64 with glibc 2.39 or later.
# Run from the root of a checkout. Usage: run.sh <programs at a time> <climate...>
set -euo pipefail
wide=$1
shift
work=$(mktemp -d)
base=https://github.com/NatLabRockies/EnergyPlus/releases/download/v26.2.0
curl -fsSL -o "$work/plus.tar.gz" "$base/EnergyPlus-26.2.0-4bd7a1f26f-Linux-Ubuntu24.04-x86_64.tar.gz"
echo "b848da8236482a2171a67d7eab00c82162105b653ffab3ae3b6c2217c433a8a1  $work/plus.tar.gz" | sha256sum -c -
mkdir "$work/plus" "$work/cases"
tar xzf "$work/plus.tar.gz" -C "$work/plus" --strip-components=1
files=https://raw.githubusercontent.com/NatLabRockies/EnergyPlus/37a55e095704cdb4fd862b398e85e983e35a2764/weather
curl -fsSL -o "$work/cases/Miami.epw" "$files/USA_FL_Miami.Intl.AP.722020_TMY3.epw"
curl -fsSL -o "$work/cases/Phoenix.epw" "$files/USA_AZ_Phoenix-Sky.Harbor.Intl.AP.722780_TMY3.epw"
npm ci --ignore-scripts --no-audit --no-fund > /dev/null
npm run -s build
for climate in "$@"; do node bench/moisture/run.mjs "$work/plus" "$work/cases" "$climate" "$wide"; done
node bench/moisture/water.mjs "$work/plus" "$work/cases"
