# Hourly year beside EnergyPlus 26.2.0

Acceptance for the optional inputs of `year`, fixed before the inputs were written.

Reference: three dwellings (one storey of 60 m² in 4 zones, one storey of 174 m² in 7 zones, two storeys of
294 m² in 10 zones), a Madrid weather year, set points 20 and 24 °C, the same areas, layers, gains, air
changes and shading polygons in both programs. EnergyPlus uses DOE-2 outside and TARP inside convection,
simple glazing, a sky from measured longwave radiation, monthly ground temperatures and 10-minute steps.

A result is the percentage by which `year` differs from EnergyPlus. The peak of a dwelling is the highest
hour of the sum of its zones. Cooling is sensible plus latent.

1. Heating peak, cooling peak, heating energy and cooling energy of each dwelling are within 10 %.
2. No zone has an absolute difference more than 5 points above that of 0.2.0 in any of the four. A zone value
   below 0.1 kW or 50 kWh in EnergyPlus is not compared.
3. BESTEST cases 600 and 900 stay in the published ranges, both as `bestest.mjs` states them and with the new
   inputs.
4. A call without the new inputs returns the same bits as 0.2.0.

No constant of the model is fitted to these results.
