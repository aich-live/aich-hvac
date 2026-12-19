// Continuous whole-dwelling rates. References and units apply to each entry.
// EN area method only. US coefficients are in customary units.
export const en = Object.freeze({
  source: 'EN 16798-1 Annex B, B.11 via JRC Level(s) indicator 4.1 v1.0 table 10, L/s per m²',
  area: Object.freeze({ I: 0.49, II: 0.42, III: 0.35, IV: 0.23 })
})

export const us = Object.freeze({
  source: 'ASHRAE 62.2-2013 via DOE Selecting Ventilation Systems for Existing Homes §2.2 Eq 2',
  cfmPerFt2: 0.03,
  cfmPerPerson: 7.5,
  extraOccupants: 1
})
