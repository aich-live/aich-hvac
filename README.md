# aich-hvac

Estimate residential cooling loads, continuous outdoor airflow and fixed-rating air conditioner capacity.

[![CI](https://github.com/aich-live/aich-hvac/actions/workflows/ci.yml/badge.svg)][ci]
[![npm](https://img.shields.io/npm/v/aich-hvac)](https://www.npmjs.com/package/aich-hvac)
[![License](https://img.shields.io/badge/license-MIT_OR_Apache--2.0-blue)](#license)

## What it does

- Estimate [annual energy and free-running comfort](./YEAR.md) with `year(input)`.
- Compute moist air properties using [ASHRAE Fundamentals 2025, chapter 1][air].
- Calculate dwelling airflow by EN 16798-1:2019 Annex B, Table B.11 or ASHRAE 62.2-2013
  ([DOE §2.2, equation 2][us]).
- Project [NOAA solar positions][sun] onto walls, roofs and windows.
- Estimate hourly loads using a simplified [ASHRAE Fundamentals 2021, chapter 18][loads] sol-air model.
- Check catalogue units against coincident total demand and separate sensible and latent peaks.

Use SI units, including °C, m², L/s and W.

## Install

Run `npm install aich-hvac`. Use ES modules on Node.js 22+ on Linux, macOS or Windows.

## Quick start
<!-- #region quick -->
Allocate outdoor air to a 40 m² studio using the category II floor-area rate.

```js
import { ventilation } from 'aich-hvac/ventilation'

const area = 40
const rule = { category: 'II' }
const flow = ventilation(area, rule)
console.log(flow.lps, 'L/s')
console.log('Includes infiltration:', flow.includesInfiltration)
```

```text
16.8 L/s
Includes infiltration: true
```
<!-- #endregion quick -->

## API
<!-- #region api -->
Import all values and types from `aich-hvac`. For ventilation alone, `aich-hvac/ventilation`
exports `ventilation` and the type `Rule` without the numerical dependencies.
Numeric range checks reject nonfinite values with `RangeError`. Fractions run from 0 to 1.
### Inputs by task

| Type | Fields and meaning |
| --- | --- |
| `Rule` | EN category I–IV or bedroom count with optional extra occupants |
| `Site` | Exactly one of pressure or altitude |
| `Plane` | Net area, azimuth and tilt |
| `Radiation` | Direct normal irradiance (dni) and diffuse horizontal irradiance (dhi) |
| `DesignDay` | Site, source, dry, wet, dailyRange, latitude, month, radiation and optional overcast |
| `Opaque` | Plane with u, absorptance, film, lag and decrement |
| `Glass` | Plane with u, shgc, unshadedFraction and clf |
| `Room` | name, source, dry, rh, walls, roofs, glazing, infiltration, ventilation and three internal loads |
| `Load` | sensible and latent gains, both nonnegative |
| `Conditions` | indoorDry, indoorWet and outdoorDry at rating or design |
| `Unit` | id, source, total, shr, rating and optional designCapacity (total and shr) |

See the [guide](https://hvac.aich.live/guide.html) for units and model equations.
### ventilation
    ventilation(area: number, rule: Rule)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| area | m² | Nonnegative floor area |
| rule | — | category or bedrooms and optional extraOccupants |

Returns lps, source, area and rule. EN adds includesInfiltration.
Invalid categories or negative or fractional counts throw RangeError.

The frozen `en` and `us` exports hold sources and coefficients.
`en.area` gives 0.49, 0.42, 0.35 and 0.23 L/s per m² for I through IV.
`us` supplies cfmPerFt2, cfmPerPerson and the one-person offset extraOccupants.

EN flows include infiltration. US flows count at least one bedroom plus one occupant,
then add extraOccupants (default zero).
### pressureAt
    pressureAt(site: Site)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| site | Pa or m | Pressure 25000–110000 or altitude −500 to 10000 |

Returns absolute Pa. Rejects both inputs together or out-of-range values.
### saturationPressure
    saturationPressure(c: number)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| c | °C | Temperature −100 to 200 |

Returns Pa over ice below 0.01 °C and over water otherwise. Rejects temperatures outside the range.
### humidityRatio
    humidityRatio(dry: number, rh: number, site: Site)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| dry | °C | Dry bulb −100 to 200 |
| rh | fraction | Relative humidity |
| site | Pa or m | Pressure 25000–110000 or altitude −500 to 10000 |

Returns kg water per kg dry air. Rejects invalid inputs or vapor pressure at or above site pressure.
### enthalpy
    enthalpy(dry: number, w: number)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| dry | °C | Dry bulb −100 to 200 |
| w | kg/kg | Nonnegative humidity ratio |

Returns kJ per kg dry air. Rejects temperatures outside the range or negative moisture.
### air
    air(dry: number, rh: number, site: Site)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| dry | °C | Dry bulb −50 to 60 |
| rh | fraction | Relative humidity |
| site | Pa or m | Pressure 25000–110000 or altitude −500 to 10000 |

Returns dry, rh, pressure, humidityRatio, enthalpy, dewPoint, wetBulb, dryDensity and density.
Rejects invalid temperature, humidity or site. Dew point is null below −100 °C.
### fromWetBulb
    fromWetBulb(dry: number, wet: number, site: Site)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| dry | °C | Dry bulb −50 to 60 |
| wet | °C | Wet bulb −100 to dry |
| site | Pa or m | Pressure 25000–110000 or altitude −500 to 10000 |

Returns the same fields as air. Rejects invalid sites, temperatures and negative inferred moisture.
### solarHour
    solarHour(clockHour: number, month: number, longitude: number, utcOffset: number, day = 15)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| clockHour | h | Local time 0–24 |
| month | — | Calendar month 1–12 |
| longitude | ° | East positive, −180 to 180 |
| utcOffset | h | East positive, −12 to 14 |

Returns apparent solar time from 0 up to but excluding 24. Rejects inputs outside these ranges.
### sun
    sun(latitude: number, month: number, hour: number, day = 15)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| latitude | ° | North positive, −90 to 90 |
| month | — | Calendar month 1–12 |
| hour | h | Solar time 0–24 |

Returns east, north and up components of the solar unit vector. Rejects out-of-range inputs.
### checkRadiation
    checkRadiation(up: number, radiation: Radiation)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| up | — | Vertical component from sun |
| radiation | W/m² | Nonnegative dni and dhi |

Returns void. Rejects invalid irradiance and positive radiation below the horizon.
### incident
    incident(s: ReturnType<typeof sun>, plane: Plane, radiation: Radiation)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| s | — | Solar vector |
| plane | m², ° | Surface orientation |
| radiation | W/m² | Nonnegative dni and dhi |

Returns W/m², zero when up is nonpositive. Applies checkRadiation.
Rejects azimuth outside 0–360° or tilt outside 0–180°.
### zone
    zone(day: DesignDay, rooms: readonly Room[])
| Parameter | Unit | Meaning |
| --- | --- | --- |
| day | mixed | Weather and 24 solar-hour records |
| rooms | mixed | One or more rooms |

Returns the day snapshot, conditions, assumptions, rooms, hourly totals and first combined peak.
Each room has its own indoor state, profile and peak. The envelope uses sol-air with decrement and lag.
Supply people, lighting and equipment as Load values. Ventilation needs lps and source.
Invalid ranges, blank sources, empty rooms, invalid weather and double-counted infiltration throw.
Use positive film coefficients and whole-hour lag.

Exposed glazing needs radiation or an explicit overcast day.
### size
    size(hours: readonly Load[], catalogue: readonly Unit[], design: Conditions)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| hours | W | Hourly demand |
| catalogue | W, fraction, °C | Rated units |
| design | °C | Common design point |

Returns sensible, latent and total maxima, peakSHR, checks and recommendation.
Rejects empty hours, blank identifiers or sources, invalid temperatures, nonpositive capacity and invalid SHR.

A rating mismatch above 0.5 °C requires designCapacity (total and shr), which overrides the rating.
The smallest passing capacity wins. Zero demand or no match returns a null recommendation.
<!-- #endregion api -->

## Worked examples
<!-- #region worked -->
### Three-bedroom dwelling

The [NREL example, page 18][nrel] uses 2000 ft² (185.80608 m²).
The floor area contributes 60 cfm and four people add 30 cfm.

```js
import { ventilation } from 'aich-hvac'

const flow = ventilation(185.80608, { bedrooms: 3 })
console.log(flow.lps.toFixed(2), 'L/s')
```

```text
42.48 L/s
```
### Studio on an overcast day

Isolate conduction and internal gains with zero outdoor flow. At 15 solar time,
20 m² × 0.5 W/(m² K) × 10 K adds 100 W to 300 W of sensible gains.
The occupant adds another 50 W of latent load.

```js
import { zone } from 'aich-hvac'

const day = {
  altitude: 0, latitude: 32, month: 7, dry: 34, wet: 24, dailyRange: 8,
  source: 'Synthetic overcast day', overcast: true,
  radiation: Array.from({ length: 24 }, () => ({ dni: 0, dhi: 0 }))
}
const room = {
  name: 'Studio', source: 'Synthetic conduction case', dry: 24, rh: 0.5,
  walls: [{ area: 20, tilt: 90, azimuth: 270, u: 0.5, absorptance: 0.6,
    film: 20, lag: 0, decrement: 1 }],
  roofs: [], glazing: [], infiltration: 0, ventilation: { lps: 0, source: 'Sealed case' },
  people: { sensible: 100, latent: 50 }, lighting: { sensible: 80, latent: 0 },
  equipment: { sensible: 120, latent: 0 }
}
const { peak } = zone(day, [room])
console.log(peak.hour, peak.sensible, peak.latent, peak.total)
```

```text
15 400 50 450
```
<!-- #endregion worked -->

## Validation
<!-- #region validation -->
The [reference tests][reference] check air properties. The [design tests][design] check
ventilation, solar time, load components and selection. The [entry tests][entry] check both imports.
Together these cover 22 cases. Three [example tests][examples] compare exact printed output.

* [Fundamentals 2025 IP ch. 1][air] examples 1–3 cover chart properties, heating
  and cooling with condensate. Tests use the published rounded intermediate values
  for reference duties (3 kW and 0.5 refrigeration ton tolerances). Saturated points
  at 32, 50 and 68 °F allow 0.00008 kg/kg and 0.002 kg/m³ for ideal-gas approximations.
* [NREL report 60675][nrel] gives the three-bedroom 2000 ft² ventilation example.
* Synthetic tests check coincident loads, orientation, glazing area and U-value monotonicity.
  These checks do not establish whole-building peak prediction accuracy.
<!-- #endregion validation -->

## Limits
<!-- #region limits -->
This screening model assumes constant internal loads and fixed equipment capacities.
It omits heat recovery, schedules, duct losses, ground reflections and detailed thermal storage.
Use project weather and sourced inputs. Allocate dwelling flows before summing rooms.
Check local exhaust and national requirements separately.
<!-- #endregion limits -->

## Determinism and platforms

Design days use the 15th. Annual calculations use each calendar date. Equal design peaks use the earliest hour.
Equal passing capacities use catalogue order. Browsers need structuredClone and a bundler
that resolves @stdlib dependencies.

## Development

Run `npm ci`, then `npm run build` for ESM and declarations. Run `npm test` for type checks,
numerical lint, the build and all tests. After building, run `node --test test/examples.mjs`
for the examples alone. Use `npm run site:dev` to preview and `npm run site:build` for static output.

## License

[MIT](./LICENSE-MIT) OR [Apache-2.0](./LICENSE-APACHE). See [NOTICE](./NOTICE).
The standards belong to their respective owners. The @stdlib numerical dependencies use Apache-2.0.
<!-- #region sources -->
[air]: https://handbook.ashrae.org/Handbooks/F25/IP/F25_Ch01/F25_Ch01_ip.aspx
[loads]: https://handbook.ashrae.org/Handbooks/F21/SI/f21_ch18/f21_ch18_si.aspx
[sun]: https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF
[en]: https://susproc.jrc.ec.europa.eu/product-bureau/sites/default/files/2020-10/20201013%20New%20Level%28s%29%20documentation_Indicator%204.1_Publication%20v1.0.pdf#page=29
[us]: https://www1.eere.energy.gov/buildings/publications/pdfs/building_america/measure_guide_ventilation_systems.pdf#page=15
[nrel]: https://www.nrel.gov/docs/fy14osti/60675.pdf#page=18
[ci]: https://github.com/aich-live/aich-hvac/actions/workflows/ci.yml
[reference]: https://github.com/aich-live/aich-hvac/blob/main/test/reference.test.js
[design]: https://github.com/aich-live/aich-hvac/blob/main/test/design.test.js
[entry]: https://github.com/aich-live/aich-hvac/blob/main/test/entry.test.js
[examples]: https://github.com/aich-live/aich-hvac/blob/main/test/examples.mjs
<!-- #endregion sources -->
