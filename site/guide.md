# Guide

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
| rh, absorptance, decrement, shgc, unshadedFraction, clf, shr | fractions 0–1 |

## Continuous ventilation

`ventilation(area, { category })` selects the EN 16798-1 Annex B residential floor-area
method I–IV, using [JRC Level(s) 4.1 table 10][en] for all four coefficients.
Table B.11 includes infiltration. Keep `includesInfiltration: true` when allocating
the returned flow to rooms. A separate nonzero `infiltration` is rejected.
Other flows add independently to infiltration.

`ventilation(area, { bedrooms, extraOccupants })` uses the [ASHRAE 62.2-2013 equation 2 in DOE §2.2][us]
with a minimum of one bedroom for calculation. Flow in cfm equals 0.03 times ft²
plus 7.5 times (max(1, bedrooms) + 1 + extraOccupants). Both counts are nonnegative
integers. Optional extraOccupants defaults to zero.
Both return L/s. Coefficients live in src/rules.ts. Neither calculation applies infiltration
credits, local exhaust requirements, intermittent operation or national adjustments.

## Air and hourly cooling loads

[ASHRAE Fundamentals ch. 1][air] gives the Hyland–Wexler saturation equations and
ideal-gas psychrometric relations. Pass either pressure (25–110 kPa expressed in Pa)
or altitude (−500 to 10,000 m, standard atmosphere). The state functions accept
−50 to 60 °C dry bulb. Saturation pressure spans −100 to 200 °C.
`air(dry, rh, site)` bisects saturation and adiabatic saturation balances for dew and wet bulbs.
Below freezing the dew point represents frost point. Values below −100 °C return null.
`fromWetBulb(dry, wet, site)` uses the liquid or ice energy balance. Enthalpy uses the SI datum.

The hourly model uses sol-air temperature with decrement and lag. Each construction has its own
lag and decrement. Each window has a cooling load factor.
It is an approximation based on [ASHRAE Fundamentals ch. 18][loads] sol-air concepts.
The following reductions are specific to this model.

* Evaluate 24 solar hours on the 15th of a non-leap month. The outdoor dry bulb follows
  a cosine with its maximum at 15 and minimum at 03. The coincident design wet bulb fixes
  the humidity ratio, capped at saturation at cooler hours.
* [NOAA declination][sun] and hour angle give the sun vector. Project direct radiation
  onto each outward normal, adding isotropic diffuse times (1 + cos tilt)/2.
  Supply 24 solar-hour records. Positive DNI or DHI below the horizon is rejected.
  With positive glazing area and unshaded fraction, an all-zero day requires `overcast: true`.
  `solarHour(clockHour, month, longitude, utcOffset)` converts each local decimal hour
  to a solar hour in [0, 24) using the [NOAA equation of time][sun] on the 15th.
  Longitude is degrees east and the effective UTC offset is in hours east, including daylight saving.
  At 99° E and UTC+7 (Chiang Mai), noon on June 15 is about 11:36 solar time.
  Resample converted records to whole solar hours before calling `zone`.
  Ground reflections, longwave sky exchange and adjacent obstructions are omitted.
* Sol-air equals outdoor dry bulb plus absorptance times incident irradiance divided by film.
  Shift the repeating profile by lag, scale its deviation from the daily mean by decrement
  and subtract indoor dry bulb. Multiply the positive result by U and net area.
* Glass adds positive conductive gain UA ΔT and incident irradiance times area, SHGC,
  `unshadedFraction` (1 means no shading, 0 fully blocked) and CLF.
  The constant CLF represents same-hour load conversion.
  Extra glazing assumes unchanged opaque area.
* For each outdoor flow in L/s, multiply by indoor dry-air density in kg/m³ and by
  (1.006 + 1.86 Wout) ΔT for sensible W or (2501 + 1.86 Tin) ΔW for latent W.
  Here Wout denotes outdoor humidity ratio. The litre and kilojoule scale factors cancel.
  Clip each difference at zero. No heat recovery, free cooling or drying credit applies.
  People, lighting and equipment are constant coincident room totals at unity load factor.
* Sum rooms at each hour. The first maximum combined sensible and latent load sets the peak.
  Independent component maxima can occur at other hours.

## Equipment selection

`size(report.hourly, catalogue, design)` requires id, source, total (W), shr and rating per unit.
Both rating and design specify indoorDry, indoorWet and outdoorDry in °C. Use the indoor
setpoint and wet bulb at site pressure and the design day's maximum outdoor dry bulb.
The caller supplies the common indoor design point for the zone. If any rating temperature
differs by more than 0.5 °C (model tolerance), sizing throws unless the unit supplies
`designCapacity: { total, shr }` at that design point. This pair takes precedence for
all checks and ranking. The recommendation retains the original unit. Each check reports
the effective capacity in W.

Sizing checks total capacity and requires
peak sensible / effective total ≤ SHR ≤ 1 − peak latent / effective total. The result includes
each check, the load SHR at the combined peak and the smallest passing total capacity.
Ties use input order. No match or zero demand gives null. Ratings stay fixed through the day.
There is no interpolation, cycling model, duct allowance, diversity or safety margin.
For annual energy and comfort use [`year`](./year.md).
Use a program such as EnergyPlus for detailed thermal storage or a final heating design.
## Limits

<!--@include: ../README.md#limits-->

<!--@include: ../README.md#sources-->
