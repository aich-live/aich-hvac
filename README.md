# aich-hvac

Estimate residential cooling loads, continuous outdoor airflow and fixed-rating air conditioner capacity.

[![CI](https://github.com/aich-live/aich-hvac/actions/workflows/ci.yml/badge.svg)][ci]
[![License](https://img.shields.io/badge/license-MIT_OR_Apache--2.0-blue)](#license)

[![Room-by-room cooling loads of a six-room house over one day](https://raw.githubusercontent.com/aich-live/aich-hvac/main/docs/demo.webp)](https://hvac.aich.live)

**[Live demo](https://hvac.aich.live)** · [Guide](https://hvac.aich.live/guide) · [Examples](https://hvac.aich.live/examples) · [API](https://hvac.aich.live/api) · [Validation](https://hvac.aich.live/validation)

**Speed:** hourly loads, outdoor air and unit selection for six rooms in 0.66 ms. [Conditions and more figures](#performance)

## What it does

- Estimate [annual energy and free-running comfort](./YEAR.md) with `year(input)`, with set points that are constant
  or change by hour of the day.
- Compute moist air properties using [ASHRAE Fundamentals 2025, chapter 1][air].
- Calculate dwelling airflow by EN 16798-1:2019 Annex B, Table B.11 or ASHRAE 62.2-2013
  ([DOE §2.2, equation 2][us]).
- Project [NOAA solar positions][sun] onto walls, roofs and windows.
- Estimate hourly loads using a simplified [ASHRAE Fundamentals 2021, chapter 18][loads] sol-air model.
- Check catalogue units against coincident total demand and separate sensible and latent peaks.

Use SI units, including °C, m², L/s and W.

## Why use it

<!-- #region why -->
- **Find the house peak.** Sum rooms at the same hour so morning sun in an east bedroom
  and afternoon sun in a west living room count at their respective times.
- **Trace each load.** Inspect hourly heat and moisture gains by source, including windows,
  walls, ventilation, people and equipment.
- **Avoid counting outdoor air twice.** The model rejects extra infiltration when the
  ventilation rate already includes it.
- **Check equipment capacity.** Select the smallest unit that meets total demand and
  both the sensible and latent peaks at design conditions.

The design-day model assumes constant internal gains and omits schedules, ducts and heat recovery.
<!-- #endregion why -->

## Performance

<!-- #region performance -->
One thread on Intel Xeon Platinum 8255C at 2.50 GHz (Linux x64), Node.js v22.23.3. Each day uses the house example's default settings.

| Workload | Median ms/day | Median days/s |
| --- | ---: | ---: |
| Six rooms, hourly loads, outdoor air and AC selection | 0.66 | 1,511 |

After a three-second warmup, each of 57 one-second batches measures mean time per day.
The medians exclude drawing and message transfer.

The outdoor air check uses NREL 60675, p. 18. The other checks use ASHRAE Fundamentals
2025 IP, ch. 1, examples 1–3. Tolerances apply before rounding.

| Worked example | Calculated | Reference | Tolerance |
| --- | ---: | ---: | ---: |
| Outdoor air (L/s) | 42.475 | 42.475 | 1e-9 |
| Humidity ratio (kg/kg) | 0.00518 | 0.00523 | 0.0001 |
| Heating (kW) | 440.9 | 441.6 | 3 |
| Cooling (refrigeration tons) | 50.68 | 50.77 | 0.5 |

These checks cover airflow and moist air calculations. They do not establish house peak accuracy.
<!-- #endregion performance -->

## Install

<!-- #region install -->
Download the package ending in `.tgz` from the
[GitHub release](https://github.com/aich-live/aich-hvac/releases/latest).
Copy the archive into your project and run `npm install ./aich-hvac-*.tgz` with Node.js 22 or later.
Use ES modules.
<!-- #endregion install -->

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
<!-- #endregion api -->

See the [API reference](https://hvac.aich.live/api.html) for function signatures, ranges and return values.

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
The design-day model assumes constant internal loads and fixed equipment capacities.
It omits heat recovery, schedules, duct losses, ground reflections and detailed thermal storage.

`year` overestimates heating. Beside EnergyPlus 26.2.0 on [three dwellings in Madrid][beside], with all optional
inputs, its heating peaks are 28 to 39 % high and its yearly heating is 5 to 61 % high. Without the optional inputs
cooling is 16 to 26 % high and heating 43 to 153 % high. The ground in that comparison is itself an approximation.

With cooling in every hour, the peak of those three dwellings is 0 to 7 % high and their yearly cooling 3 % low to
equal. They need 93 to 145 kWh/m² of cooling a year. In three dwellings of the same floor areas with household gains of
2 to 10 W/m², in Bangkok, Madrid and Stockholm, the peak of the dwelling is [1 % low to 18 % high][evening] and yearly
cooling 2 to 13 % high. The excess comes from the way `year` stores heat and from its constant inside film. It hardly
changes with the gains, in kW: 0.7 to 0.8 in two heavy dwellings in Madrid. That is 12 and 18 % of the peak with gains
of 2 to 4 W/m² and still 7 and 12 % with 15 to 16 W/m².

With cooling from 18:00 to 7:00 only, the peak of a room after the first hour depends on how deep `capacity` counts
its layers. With the usual 10 cm it is 2 % low to 7 % high where no mass lies deeper, and [up to 44 % high in dwellings
with several rooms][evening]. Counting 25 cm, but no further than the insulation or the middle of a partition, fits
heavy rooms better beside EnergyPlus. It also undersizes units that cool all day beside EnergyPlus: by up to 20 % in
light rooms on a heavy floor slab and by up to 13 % in rooms with 20 cm of masonry.

| Peak of a room, percent from EnergyPlus, all optional inputs | Evening, 10 cm | Evening, 25 cm | All day, 10 cm | All day, 25 cm |
| --- | ---: | ---: | ---: | ---: |
| Simple, no mass beyond 10 cm: 8 rooms in 3 climates | −2 to +7 | the same | −4 to +10 | the same |
| Simple, 20 cm of masonry: 4 rooms in 3 climates | +15 to +30 | +2 to +10 | +2 to +12 | −13 to +6 |
| Masonry and concrete dwellings: 17 rooms in 3 climates | +10 to +44 | 0 to +23 | +1 to +27 | −9 to +12 |
| Timber dwelling on a concrete slab: 4 rooms in 3 climates | +15 to +42 | −11 to +16 | −2 to +9 | −20 to −5 |

In the simple rooms up to 10 cm the first hour itself comes out up to 43 % below the figure that EnergyPlus reports,
partly because `year` stores no moisture. That figure includes [more water than came into the room][moisture]. Its
sensible part alone is up to 18 % low. Set points repeat every day: weekends and holidays cannot differ.

With cooling from 18:00 to 6:00 only, the yearly latent cooling is 28 to 31 % low in humid climates (Bangkok,
Singapore and Miami, beside the lower of [two moisture models of EnergyPlus][moisture]). `year` leaves out the
moisture that a room takes up while the unit is off. Do not use it there to compare cooling in the evening with
cooling all day: it can overstate the saving.

Use project weather and sourced inputs. Allocate dwelling flows before summing rooms.
Check local exhaust and national requirements separately.
<!-- #endregion limits -->

## Determinism and platforms

Design days use the 15th. Annual runs use each calendar date. Equal design peaks use the earliest hour.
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
[beside]: https://github.com/aich-live/aich-hvac/blob/main/bench/energyplus.md
[moisture]: https://github.com/aich-live/aich-hvac/blob/main/bench/moisture.md
[evening]: https://github.com/aich-live/aich-hvac/blob/main/bench/evening.md
[reference]: https://github.com/aich-live/aich-hvac/blob/main/test/reference.test.js
[design]: https://github.com/aich-live/aich-hvac/blob/main/test/design.test.js
[entry]: https://github.com/aich-live/aich-hvac/blob/main/test/entry.test.js
[examples]: https://github.com/aich-live/aich-hvac/blob/main/test/examples.mjs
<!-- #endregion sources -->
