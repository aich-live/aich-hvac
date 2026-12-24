#!/usr/bin/env bash
# Compare heating with EnergyPlus 26.2.0 on Linux x86_64 with glibc 2.39 or later, one mechanism at a time.
# Run from the root of a checkout. Usage: run.sh <programs at a time> <mechanisms, choices, nodes or warm> <climate> [climate ...]
set -euo pipefail
wide=$1
study=$2
shift 2
work=$(mktemp -d)
if ! command -v node > /dev/null; then
  curl -fsSL -o "$work/node.tar.xz" https://nodejs.org/dist/v22.20.0/node-v22.20.0-linux-x64.tar.xz
  (cd "$work" && curl -fsSL https://nodejs.org/dist/v22.20.0/SHASUMS256.txt | grep ' node-v22.20.0-linux-x64.tar.xz$' |
    sed 's| node-v.*| node.tar.xz|' | sha256sum -c -)
  mkdir "$work/node"
  tar xJf "$work/node.tar.xz" -C "$work/node" --strip-components=1
  export PATH=$work/node/bin:$PATH
fi
base=https://github.com/NatLabRockies/EnergyPlus/releases/download/v26.2.0
curl -fsSL -o "$work/plus.tar.gz" "$base/EnergyPlus-26.2.0-4bd7a1f26f-Linux-Ubuntu24.04-x86_64.tar.gz"
echo "b848da8236482a2171a67d7eab00c82162105b653ffab3ae3b6c2217c433a8a1  $work/plus.tar.gz" | sha256sum -c -
mkdir "$work/plus"
tar xzf "$work/plus.tar.gz" -C "$work/plus" --strip-components=1
npm ci --ignore-scripts --no-audit --no-fund > /dev/null
npm run -s build
for climate in "$@"; do node bench/heating/run.mjs "$work/plus" "$work/cases" "$climate" "$wide" "$study"; done
