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

## Results

Percent from EnergyPlus for the dwellings of 60 / 174 / 294 m². Each row keeps the inputs of the rows above.

| Inputs | Heating peak | Cooling peak | Heating | Cooling |
| --- | ---: | ---: | ---: | ---: |
| EnergyPlus, kW and kWh | 0.97 / 1.94 / 2.75 | 3.92 / 8.35 / 11.53 | 684 / 786 / 855 | 8679 / 19179 / 27399 |
| Those of 0.2.0 | +59 / +76 / +75 | +26 / +20 / +23 | +43 / +119 / +153 | +17 / +16 / +17 |
| `ground` paths | +28 / +34 / +52 | +17 / +12 / +18 | −1 / +18 / +78 | +12 / +10 / +14 |
| `outside` with measured longwave | +33 / +29 / +46 | +14 / +8 / +13 | −5 / +25 / +89 | +8 / +5 / +9 |
| `incidence`, monthly `shaded` | +32 / +30 / +42 | +5 / +2 / +6 | +3 / +40 / +101 | −1 / −3 / −1 |
| `join: 'mass'` | +30 / +31 / +44 | +5 / +2 / +6 | +4 / +38 / +94 | −1 / −3 / −1 |
| `skyLight: 'perez'` | +28 / +28 / +39 | +0 / +2 / +7 | +5 / +26 / +61 | −3 / −2 / +0 |

1. Cooling peak and cooling energy meet the 10 % in every dwelling. No zone differs by more than 5 % in cooling
   energy or 12 % in cooling peak. Heating peak misses it in all three and heating energy in two of them.
2. One zone of the largest dwelling misses the limit of 5 points: heating peak +29 % against +20 % (EnergyPlus
   0.25 kW).
3. BESTEST 600 and 900 stay in every range with and without the new inputs.
4. The digests in `test/unchanged.test.js` hold.

With heating at 20 °C, no cooling and windows of 5 air changes per hour above 24 °C, EnergyPlus counts
3171 / 3288 / 3424 hours in the adaptive band of ASHRAE 55-2010 Addendum c and `year` 3262 / 3455 / 3605. The
operative temperatures of a zone differ by 0.4 to 1.0 K (root mean square over the year).

The monthly `shaded` shares were found for an evenly bright sky and used in the last row as well.

## What to expect of `year`

With all optional inputs, for these dwellings:

- **Cooling is within 10 %**: peaks 0 to 7 % high, energy 3 % low to equal. In [other dwellings of the same floor
  areas](https://github.com/aich-live/aich-hvac/blob/main/bench/evening.md) the peak is up to 18 % high.
- **Heating is an overestimate**: peaks 28 to 39 % high, yearly energy 5 to 61 % high.

Without them, cooling is 16 to 26 % high and heating 43 to 153 % high.

EnergyPlus is a yardstick and not a measurement, and its ground is approximate here: a steady soil resistance
between the floor and the monthly mean outdoor air of three months earlier, checked neither against a detailed
ground model nor against a house. Both programs received that ground, so its error does not show in the
percentages. It matters most for heating: with outdoor air under the floor instead, EnergyPlus's own yearly
heating rises from 684 / 786 / 855 to 932 / 1481 / 1371 kWh. One climate and one weather year were compared.

## What remains in heating

Trials outside this library changed one thing at a time on top of `join: 'mass'`, heating peak and energy:

| Trial | Heating peak | Heating |
| --- | ---: | ---: |
| Inside convection that weakens with the temperature difference, as TARP has it | +17 / +12 / +22 | −20 / +1 / +43 |
| Heat stored 25 cm deep in the layers instead of 10 cm | +9 / +13 / +24 | −13 / +20 / +68 |

The first one takes the cooling peak of BESTEST 600 out of its range (7.14 kW against at most 6.83 kW). The
circuit's inside film and its single mass per zone are constants of the published model and stay as they are.

## Set points by hour

Cooling to 24 °C from 18:00 to 7:00 beside cooling in every hour, heating at 20 °C throughout. `bench/hours` holds
the rooms: 48 m² with 8 m² of glass, and three rooms of 24 m² in a row with 5, 3 and 5 m². Each comes with a light
shell (plasterboard on insulation) and a heavy one (10 cm of block or concrete inside the insulation), in the
Tampa, Chicago and Golden weather years that ship with EnergyPlus. Both programs hold the moisture of 24 °C at 50 %.
`year` has all optional inputs except windows, ground and monthly shade, which these rooms do not need.

The limit, set before the first run: the evening peak from 19:00, without the first hour after the start, lies
within −5 to +15 % of EnergyPlus in every room. No constant of the model is fitted to these results.

Percent from EnergyPlus, least to most over the four rooms of a row. The ratio is the evening peak over the peak
of cooling in every hour.

| Rooms | Peak, every hour | Evening peak from 19:00 | Ratio, EnergyPlus | Ratio, `year` | First hour |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tampa, light | +0 to +4 | +0 to +4 | 0.89 to 1.06 | 0.86 to 1.08 | −29 to −26 |
| Tampa, heavy | −1 to +7 | +5 to +7 | 1.32 to 1.46 | 1.39 to 1.49 | −43 to −38 |
| Chicago, light | +1 to +4 | +2 to +6 | 0.95 to 1.19 | 0.93 to 1.24 | −29 to −26 |
| Chicago, heavy | +0 to +8 | +5 to +7 | 1.34 to 1.50 | 1.39 to 1.47 | −39 to −34 |
| Golden, light | −4 to +3 | −2 to +6 | 0.83 to 1.13 | 0.79 to 1.24 | −15 to −11 |
| Golden, heavy | −4 to +10 | +4 to +7 | 1.36 to 1.53 | 1.44 to 1.49 | −6 to +6 |

- The evening peak without the first hour is 2 % low to 7 % high. All 24 rooms meet the limit.
- **The first hour is too low**, by up to 43 % in humid climates, against the figure that EnergyPlus reports. That
  figure [includes more water than came into the
  room](https://github.com/aich-live/aich-hvac/blob/main/bench/moisture.md) and is not corrected here. `year` stores
  no moisture, so it misses what gathers in the air while the unit is off. The sensible part alone is 18 % low to 6 %
  high, lower with the light shell. That remainder was not traced to a cause. Do not judge a cool-down time by this
  hour.
- Yearly cooling of the evening rooms is 15 % low to 15 % high: 1 to 15 % low with the light shell, 1 to 15 % high
  with the heavy one.
- Without the optional inputs the evening peak is 5 to 21 % high, and 16 % or more in 6 of the 24 rooms.

One schedule was compared, for cooling, in rooms without windows that open or floors on soil.
