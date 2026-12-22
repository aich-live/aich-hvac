// Synthetic rooms for the annual gate. No project or measured building data.
// Loads are intentionally asymmetric to exercise interzone exchange.
export function zone(name) {
  return {
    name, totalArea: 120, massArea: 75, capacity: 4000000, initialMass: 25,
    dryKgPerS: 0.02, windKgPerM: 0.005, sensible: 150, latent: 50, limits: [24, 28],
    envelope: [
      { kind: 'opaque', tilt: 0, azimuth: 0, area: 30, u: 0.4, film: 20, absorptance: 0.6, shaded: 0 },
      { kind: 'glass', tilt: 90, azimuth: 90, area: 4, u: 2, shgc: 0.6, shaded: 0.3 }
    ],
    control: { kind: 'ideal', heat: 20, cool: 26, heatCOP: 3, coolCOP: 4, maxRatio: 0.01 }
  }
}

export function building(count, dry) {
  const zones = Array.from({ length: count }, (_, i) => ({ ...zone(String(i)), sensible: 100 + 50 * i }))
  const walls = zones.slice(1).map(({ name }, i) => ({ a: String(i), b: name, ua: 8 }))
  const weather = Array.from({ length: 8760 }, (_, i) => {
    const day = i % 24 >= 8 && i % 24 < 16
    if (dry !== undefined) return { dry, rh: 0.5, wind: 0, dni: 0, dhi: 0 }
    return { dry: day ? 32 : 18, rh: 0.7, wind: i % 5, dni: day ? 550 : 0, dhi: day ? 120 : 0 }
  })
  return { site: { pressure: 101325 }, latitude: 14, longitude: 100, utcOffset: 7, groundReflectance: 0.2, zones, walls, weather }
}
