# Changelog

## 0.4.2 (2026-12-26)

Results change only for inputs with hours in which the wind (`windFrom`) meets a face with `outside` at 80° to 100°
from its normal. The film changes only in such hours; stored heat carries the difference into later ones. Inputs without
such an hour keep their bits.

- Let the outside film go from windward to leeward between 80° and 100° from the wind. It jumped at 90°. In a dwelling
  of 294 m² with its walls along a steady wind, yearly cooling went from 9388 to 9443 kWh when the east and west walls
  turned by a millionth of a degree in opposite senses. With the whole house turned by as much either way it was 9413
  or 9417 kWh. It is now 9413 kWh in every case.
- One frozen digest in `test/unchanged.test.js` changes with it, that of every optional input. In 926 of its 8760 hours
  the wind meets a face within that band. With those hours moved out of the band the results have the bits of 0.4.1, as
  they have without `windFrom`.
- Correct the range stated for cooling in the evening only. Beside EnergyPlus, 2 % low to 7 % high holds for rooms
  without mass beyond the 10 cm that `capacity` counts. In dwellings with several rooms the evening peak of a room is 10
  to 44 % high.
- State the conditions of the range for cooling in every hour. Beside EnergyPlus the peak of a heavy dwelling is up to
  18 % high with household gains and up to 12 % high with 15 to 16 W/m², not within 10 %.
- Add a study of evening cooling beside EnergyPlus, `bench/evening.md`.

## 0.4.1 (2026-12-24)

Results with `outside` change in their last digits. All others are the same bits as in 0.4.0.

- Take less processor time for paths with `outside`: 20 % less for the eight zones with all optional inputs in
  `YEAR.md`, and up to 43 % less for whole houses with many outside faces. The cube root in natural convection is a function of its own,
  exact to 1e-14 of its value and made of additions, multiplications and divisions. The powers of the wind are
  taken once per hour for all faces.
- State that yearly latent cooling is too low in humid climates when a unit is off for hours of the day.
- Compare heating by mechanism and indoor moisture with EnergyPlus.

## 0.4.0 (2026-12-24)

Results for constant set points are the same bits as in 0.3.0.

- Accept `heat` and `cool` of an ideal control as 24 set points by hour of the day as well as one for the year.
  `null` turns the unit off, for an hour or for good: the zone gets no heat, or neither cooling nor moisture
  removal, and its temperature floats.
- Add BESTEST 640, 650, 940 and 950 and a comparison of evening cooling with EnergyPlus.

## 0.3.0 (2026-12-23)

Results for inputs without the additions below are the same bits as in 0.2.0, apart from the refused sunlight.

- Add `ground` envelope paths with their own temperature, constant, by month or by hour.
- Add `outside` to opaque and glass paths: longwave exchange with the sky, wind-dependent outside films and
  sunlight that warms the outer face. Weather hours take `longwave` or `cloud`, and optionally `windFrom`.
- Add `incidence` to glass: factors on the SHGC at ten angles from the normal.
- Accept `shaded` by month or by hour as well as one share for the year.
- Add `join: 'mass'` to partitions, which connects the mass behind the faces of two rooms instead of their air.
- Add `windows` to zones: outdoor air admitted while the room is warmer than a chosen temperature and than
  outdoors. Results gain `windowKgPerS`.
- Add `skyLight: 'perez'`, diffuse light that is brighter around the sun and along the horizon.
- Behaviour change in `year`: refuse `dni` or `dhi` above 2000 W/m². Sunlight outside the atmosphere stays below
  1420 W/m². EPW files write 9999 for a missing value, which 0.2.0 counted as sunlight.
- Name the hour, counted from 0, when `year` refuses a weather value: `dni in weather hour 12` instead of `dni`.
- Name the package in `NOTICE` without a version, which had stayed at 0.1.1.

## 0.2.0

- Add `year` for coupled hourly zones, ideal conditioning, energy, peaks and operative temperature limits.
- Count free-running comfort hours under ASHRAE 55-2010 Addendum c with explicit exclusions.
- Add ground-reflected radiation: required by `year`, optional in `incident` and absent from the design day.
- Accept a calendar day in solar geometry while retaining the design-day date.
- Add BESTEST 600 and 900 comparisons, hourly balance checks and an eight-zone benchmark.

## 0.1.1

- Document both entry points and check example output in CI.
- Add live ventilation and cooling-load calculators and a guide to the model.
- Add repository and homepage metadata and a tag workflow for release archives and npm staging.
- Keep calculation behavior unchanged.

## 0.1.0

- Introduce moist air, solar radiation, ventilation, hourly cooling loads and equipment selection.
