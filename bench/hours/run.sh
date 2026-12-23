#!/usr/bin/env bash
# Compare set points by hour with EnergyPlus 26.2.0 on Linux x86_64 with glibc 2.39 or later.
# Run from the root of a built checkout. Usage: run.sh [work folder]
set -euo pipefail
work=${1:-$(mktemp -d)}
base=https://github.com/NatLabRockies/EnergyPlus/releases/download/v26.2.0
if [ ! -x "$work/plus/energyplus" ]; then
  curl -fsSL -o "$work/plus.tar.gz" "$base/EnergyPlus-26.2.0-4bd7a1f26f-Linux-Ubuntu24.04-x86_64.tar.gz"
  echo "b848da8236482a2171a67d7eab00c82162105b653ffab3ae3b6c2217c433a8a1  $work/plus.tar.gz" | sha256sum -c -
  mkdir -p "$work/plus"
  tar xzf "$work/plus.tar.gz" -C "$work/plus" --strip-components=1
fi
"$work/plus/energyplus" --version
node bench/hours/compare.mjs "$work/plus" "$work/cases"
