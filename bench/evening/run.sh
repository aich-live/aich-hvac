#!/usr/bin/env bash
# EnergyPlus 26.2.0 for the study of evening cooling, on Linux x86_64 with glibc 2.39 or later.
# Run from the root of a checkout. Usage: run.sh <folder for results> <programs at a time> <climate...>
set -euo pipefail
results=$1
wide=$2
shift 2
work=$(mktemp -d)
base=https://github.com/NatLabRockies/EnergyPlus/releases/download/v26.2.0
curl -fsSL -o "$work/plus.tar.gz" "$base/EnergyPlus-26.2.0-4bd7a1f26f-Linux-Ubuntu24.04-x86_64.tar.gz"
echo "b848da8236482a2171a67d7eab00c82162105b653ffab3ae3b6c2217c433a8a1  $work/plus.tar.gz" | sha256sum -c -
mkdir "$work/plus"
tar xzf "$work/plus.tar.gz" -C "$work/plus" --strip-components=1
npm ci --ignore-scripts --no-audit --no-fund > /dev/null
npm run -s build
node bench/evening/reference.mjs "$work/plus" "$results" "$wide" "$@"
