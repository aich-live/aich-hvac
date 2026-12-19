# aich-hvac

Residential design-day cooling, continuous ventilation and fixed-rating unit selection.
Version 0.1.0 uses TypeScript and ESM. Node 22+ runs the build and tests.
Browser use requires structuredClone and a bundler that resolves @stdlib dependencies.

## Example

The numbers below are synthetic. Supply site weather, project gains and construction data
with sources. Allocate dwelling ventilation to rooms before aggregating a multi-room zone.

```js
import { air, ventilation, zone, size } from 'aich-hvac'

const state = air(24, 0.5, { altitude: 100 })
const day = {
  altitude: 100, latitude: 32, month: 7, dry: 35, wet: 25, dailyRange: 12,
  source: 'Illustrative day with constant daylight irradiance',
  radiation: Array.from({ length: 24 }, () => ({ dni: 600, dhi: 100 }))
}
const wall = {
  area: 20, tilt: 90, azimuth: 270, u: 0.45, absorptance: 0.65,
  film: 20, lag: 3, decrement: 0.6
}
const room = {
  name: 'Studio', source: 'Illustrative geometry, setpoints and continuous gains',
  dry: state.dry, rh: state.rh, infiltration: 5, ventilation: ventilation(40, { category: 'II' }),
  walls: [wall], roofs: [{ ...wall, area: 40, tilt: 0, u: 0.3 }],
  glazing: [{ area: 4, tilt: 90, azimuth: 270, u: 2, shgc: 0.5, shading: 0.8, clf: 1 }],
  people: { sensible: 140, latent: 100 }, lighting: { sensible: 100, latent: 0 },
  equipment: { sensible: 200, latent: 0 }
}
const report = zone(day, [room])
const requirements = size(report.hourly, [])
```

Read `report.peak.hour`, `report.peak.components` and `report.rooms[i].peak`.
The report snapshots the day, room inputs, ventilation provenance and method assumptions.
Each room source covers all its inputs except the separately sourced ventilation.
Supply a combined citation when inputs come from multiple documents.

## Units

| Fields | Units |
| --- | --- |
| dry, wet, dewPoint, wetBulb | °C |
| dailyRange | K, maximum minus minimum |
| pressure, saturationPressure | Pa absolute |
| altitude | m above sea level |
| humidityRatio, enthalpy | kg water/kg dry air, kJ/kg dry air |
| density, dryDensity | kg moist air or dry air per m³ of mixture |
| area, u, film | m² net, W/(m² K), exterior W/(m² K) |
| latitude, azimuth, tilt | degrees north, clockwise from north, from horizontal facing up |
| radiation[].dni, radiation[].dhi | direct normal and diffuse horizontal W/m² |
| month, hour, lag | 1–12, local apparent solar hour 0–23, whole hours 0–23 |
| infiltration, ventilation.lps | L/s at indoor conditions |
| sensible, latent, total | W per room, zone or unit |
| rh, absorptance, decrement, shgc, shading, clf, shr | fractions 0–1 |

## Model

[ASHRAE Fundamentals ch. 1][air] gives the Hyland–Wexler saturation equations and
ideal-gas psychrometric relations. Pass either pressure (25–110 kPa expressed in Pa)
or altitude (−500 to 10,000 m, standard atmosphere). The state functions accept
−50 to 60 °C dry bulb. Saturation pressure spans −100 to 200 °C.
`air(dry, rh, site)` bisects saturation and adiabatic saturation balances for dew and wet bulbs.
Below freezing the dew point represents frost point. Values below −100 °C return null.
`fromWetBulb(dry, wet, site)` uses the liquid or ice energy balance. Enthalpy uses the SI datum.

The simplified CLTD/CLF model estimates hourly cooling load temperature differences from
sol-air temperatures. It needs a lag and decrement per construction and a cooling load
factor per window, avoiding a full set of response coefficients for early design.
It is an approximation based on [ASHRAE Fundamentals ch. 18][loads] sol-air concepts.
The following reductions are specific to this model.

* Evaluate 24 solar hours on the 15th of a non-leap month. The outdoor dry bulb follows
  a cosine with its maximum at 15 and minimum at 03. The coincident design wet bulb fixes
  the humidity ratio, capped at saturation at cooler hours.
* [NOAA declination][sun] and hour angle give the sun vector. Project direct radiation
  onto each outward normal, adding isotropic diffuse times (1 + cos tilt)/2.
  Radiation is zero below the horizon. Supply 24 radiation records in solar time.
  Ground reflections, longwave sky exchange and adjacent obstructions are omitted.
* Sol-air equals outdoor dry bulb plus absorptance times incident irradiance divided by film.
  Shift the repeating profile by lag, scale its deviation from the daily mean by decrement
  and subtract indoor dry bulb. Multiply the positive result by U and net area.
* Glass adds positive conductive gain UA ΔT and incident irradiance times area, SHGC,
  unblocked fraction and CLF. The constant CLF represents same-hour load conversion.
  Extra glazing assumes unchanged opaque area.
* Infiltration and ventilation add independently. Multiply indoor dry-air mass flow by
  (1.006 + 1.86 Wout) ΔT for sensible and (2501 + 1.86 Tin) ΔW for latent kW, using kg/s.
  Clip each difference at zero. No heat recovery, free cooling or drying credit applies.
  People, lighting and equipment are constant coincident room totals at unity load factor.
* Sum rooms at each hour. The first maximum combined sensible and latent load sets the peak.
  Independent component maxima can occur at other hours.

## Ventilation and sizing

`ventilation(area, { category })` selects the EN 16798-1 Annex B residential floor-area
method I–IV, using [JRC Level(s) 4.1 table 10][en] for all four coefficients.
`ventilation(area, { bedrooms })` uses the [ASHRAE 62.2-2013 equation 2 in DOE §2.2][us]
for one or more bedrooms. Flow in cfm equals 0.03 times ft² plus 7.5 times (bedrooms + 1).
Both return L/s. Coefficients live in src/rules.ts. Neither calculation applies infiltration
credits, local exhaust requirements, intermittent operation or national adjustments.

`size(report.hourly, catalogue)` accepts entries with id, source, total and shr at the
specified indoor and outdoor design conditions. It checks total capacity and requires
peak sensible / rated total ≤ SHR ≤ 1 − peak latent / rated total. The result includes
each check, the load SHR at the combined peak and the smallest passing total capacity.
Ties use input order. No match or zero demand gives null. Ratings stay fixed through the day.
There is no interpolation, cycling model, duct allowance, diversity or safety margin.
Use a dynamic model such as EnergyPlus for schedules, detailed thermal storage or annual energy.

## Verification

Run `npm ci` and `npm test` for numerical lint, strict compilation and Node tests.
`npm run prepack` builds declarations and JavaScript.

* [Fundamentals 2025 IP ch. 1][air] examples 1–3 cover chart properties, heating
  and cooling with condensate. Tests use the published rounded intermediate values
  for reference duties (3 kW and 0.5 refrigeration ton tolerances). Saturated points
  at 32, 50 and 68 °F allow 0.00008 kg/kg and 0.002 kg/m³ for ideal-gas approximations.
* [NREL report 60675][nrel] gives the three-bedroom 2000 ft² ventilation example.
* Synthetic tests check coincident loads, orientation, glazing area and U-value monotonicity.
  These checks do not establish whole-building peak prediction accuracy.

[air]: https://handbook.ashrae.org/Handbooks/F25/IP/F25_Ch01/F25_Ch01_ip.aspx
[loads]: https://handbook.ashrae.org/Handbooks/F21/SI/f21_ch18/f21_ch18_si.aspx
[sun]: https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF
[en]: https://susproc.jrc.ec.europa.eu/product-bureau/sites/default/files/2020-10/20201013%20New%20Level%28s%29%20documentation_Indicator%204.1_Publication%20v1.0.pdf#page=29
[us]: https://www1.eere.energy.gov/buildings/publications/pdfs/building_america/measure_guide_ventilation_systems.pdf#page=15
[nrel]: https://www.nrel.gov/docs/fy14osti/60675.pdf#page=18
