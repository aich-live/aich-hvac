# Annual energy and free-running comfort

Use `year(input)` for concept design. Supply one non-leap year in local standard time, starting
January 1 at midnight. Each entry represents the following hour. The library performs no I/O.
Every field in the example is required. `ground` paths, `outside` (with `longwave`, `cloud` or `windFrom` in the
weather), `incidence`, `windows`, `skyLight` and the `join` of a wall are optional. A missing or impossible value or
an invalid network returns `{ status: 'not assessed', reason }` for the entire building. A `reason` about the weather
names the field and the hour, counted from 0.

```js
import { year } from 'aich-hvac'

// Synthetic still-weather exercise with one naturally conditioned room.
const room = {
  name: 'studio', totalArea: 120, massArea: 75, capacity: 4000000, initialMass: 25,
  dryKgPerS: 0.02, windKgPerM: 0, sensible: 100, latent: 50, limits: [26, 28],
  envelope: [
    { kind: 'opaque', area: 30, u: 0.4, azimuth: 0, tilt: 0, shaded: 0, absorptance: 0.6, film: 20 },
    { kind: 'glass', area: 4, u: 2, azimuth: 90, tilt: 90, shaded: 0.3, shgc: 0.6 }
  ],
  control: { kind: 'free', adaptiveEligible: true }
}
const weather = Array.from({ length: 8760 }, () => ({ dry: 25, rh: 0.5, wind: 0, dni: 0, dhi: 0 }))
const input = { weather, site: { altitude: 0 }, latitude: 14, longitude: 100, utcOffset: 7,
  groundReflectance: 0.2,  zones: [room], walls: [] }
const free = year(input)
if (free.status === 'assessed') console.log(free.zones[0].adaptive)
else console.log(free.reason)

room.control = { kind: 'ideal', heat: 20, cool: 26, maxRatio: 0.01, heatCOP: 3, coolCOP: 4 }
const conditioned = year(input)
if (conditioned.status === 'assessed') console.log(conditioned.zones[0].electricityKWh)
else console.log(conditioned.reason)
```

## Inputs

- Supply site pressure (Pa) or altitude (m), latitude north and longitude east in degrees,
  UTC offset in hours east and ground reflectance from 0 to 1 (0.2 is common for grass
  and soil). Weather uses dry bulb °C, fractional RH, wind m/s and hourly
  average direct normal and diffuse horizontal W/m², each at most 2000. Fill gaps in the weather file first:
  EPW files mark missing sunlight and longwave with 9999, which is refused, but missing dry bulbs with 99.9 and
  missing wind with 999, which are not.
- Give each zone a unique name. Supply total internal surface area and effective mass area in m²,
  effective capacity in J/K and initial mass temperature in °C. There is no warm-up.
- Envelope areas are net m². Use U in W/(m² K), azimuth clockwise from north, tilt from upward
  horizontal in degrees and shaded fraction of incident energy removed. Supply glass SHGC or
  opaque solar absorptance and exterior combined film W/(m² K). Omit adiabatic paths.
- List each partition once as `{ a: 'studio', b: 'hall', ua: 12 }`. Use effective air-to-air conductance W/K. Add
  `join: 'mass'` to let the partition connect the mass behind the faces of both rooms, so that the sun and
  radiant gains of one room warm the next. `ua` stays the same and has to be below 1/(1/Mi + 1/Mj) with M = 9.1
  massArea of each room. Close to that limit the solver slows down: at 95 % of it an eight-zone year takes about
  seven times as long as with a small `ua`, and at 99.9 % it finds no result. Include partition mass in zone
  capacities only once across the building.
- Base outdoor dry-air flow in kg/s (including infiltration), internal sensible W and latent W
  each accept a nonnegative constant or 8760 values (array or Float64Array). Wind adds
  `windKgPerM * wind` kg/s. Supply a site-specific slope or explicitly set zero for prescribed flow.
  This linear input model does not determine pressure or occupant air speed.
- Add `windows: { above: 24, dryKgPerS: 0.3 }` to a zone whose windows people open by the temperature indoors.
  They open while the room is warmer than `above` and than outdoors, as far as it takes to hold `above` (or
  outdoor temperature, if higher), up to a flow of `dryKgPerS`, a constant or 8760 values. Volume in m³ × air
  changes per hour × dry-air density/3600 gives that flow. It is a stated flow, not one derived from openings.
- Ideal controls use air heating and cooling set points in °C, maximum kg water/kg dry air
  and positive constant COPs. Free operation has no conditioning or moisture removal.
  Supply operative temperature limits in °C in either mode.
- `heat` and `cool` are each one set point for the year, `null` for a unit that stays off, or 24 set points by hour
  of the day in local standard time. The first of the 24 holds from midnight to 1:00. `null` among them turns the
  unit off for that hour: the zone then gets no heat, or neither cooling nor moisture removal, and its temperature
  floats. `cool` may not lie below `heat` in any hour. Every day of the year has the same 24.
- Describe a floor or wall against soil as `{ kind: 'ground', area, u, temperature }`. `temperature` is the
  ground's °C as a constant, 12 calendar months or 8760 hours, and `u` runs from the room to the place that has
  that temperature. The [EnergyPlus reference][plus] §3.12 takes monthly outdoor air delayed by three months for
  floors whose layers are unknown. A `u` for that temperature includes the soil: k/(π B) × ln(1 + π B/(k R)) for
  soil conductivity k, the floor's own resistance R and B, its area divided by its exposed perimeter.
  Every other path sees outdoor air.
- Set `skyLight: 'perez'` for a sky that is brighter around the sun and along the horizon. It gives sunlit walls
  and windows more diffuse light in winter. Left out, or as `'even'`, the whole sky is equally bright.
- `shaded` is the share of the sunlight, direct, scattered and reflected, that never reaches the path: a constant,
  12 calendar months or 8760 hours. Fixed shade differs so much between winter and summer that one share for
  the year misplaces heating and cooling.
- Give glass `incidence`, ten factors on `shgc` for light at 0°, 10° … 90° from its normal, starting with 1.
  Glazing data sheets list them. By section 7.7.4 of the [EnergyPlus reference][plus] clear double glazing has about 1, 1, 0.99, 0.98, 0.97, 0.94, 0.85, 0.66, 0.37
  and 0. Without them the SHGC at normal incidence holds at every angle.
- Add `outside: { roughness, emittance, wind, sky }` to an opaque or glass path to replace its constant film.
  Glass then needs `film`, the outside film contained in its `u`. `roughness` is 1 for glass, 1.13 for planed
  wood, 1.52 for concrete, 1.67 for brick and 2.17 for stucco. `emittance` is above 0, about 0.9 (0.84 for glass).
  `wind` is the wind at the face over the wind in the weather, for example
  (δ₀/10)^a₀ × (height/δ)^a with a₀ 0.14 and δ₀ 270 m for an open station, and a 0.22 and δ 370 m in suburbs.
  `sky` is the share of its sky that nothing hides, from 0 to 1.
- Each weather hour then needs `longwave`, the sky's downward W/m² (at most 1000), or `cloud`, the opaque cloud
  cover from 0 to 1 to estimate it from. The estimate needs moisture in the air, so `rh` 0 is refused with it.
  `windFrom` in degrees tells windward from leeward. Between 80° and 100° from the wind a face takes a share of
  both, half each at 90°. Without `windFrom` the two are averaged.
- Choose `massArea` and `capacity` from the inside layers that exchange heat within a day, up to about
  10 cm deep or the first insulation. Lightweight rooms have much less than concrete ones. The depth decides the
  peak of a unit that is off for hours: see [Peaks after a start](#peaks-after-a-start).

## Equations and scope

The [published 5R1C circuit][network], Figure 1 and equations 3–7 and 9–17, supplies the network,
gain split and trapezoidal storage rule. Set I = 3.45 totalArea, M = 9.1 massArea,
W = sum of glass UA, O = sum of opaque UA, E = O/(1 − O/M). Require O < M.
For internal sensible Q and solar S use A = Q/2, B = Q/2 + S, f = massArea/totalArea,
g = 1 − f − W/(9.1 totalArea). Negative g invalidates the assessment.

The following are direct heat balances on Figure 1. They avoid dividing by ventilation when
the flow is zero. Let t, s, m be air, surface and mean mass temperatures, e outdoor temperature,
p previous mass endpoint, C capacity, V ventilation conductance and H signed ideal power.

```text
2 C (m − p)/3600 = E (e − m) + M (s − m) + f B
0 = M (m − s) + W (e − s) + I (t − s) + g B
0 = I (s − t) + V (e − t) + A + H + sum UAij (tj − t)
next mass endpoint = 2 m − p
```

The last sum extends the circuit by Fourier conduction through massless shared walls.
A partition with `join: 'mass'` adds sum Kij (mj − m) to the first equation instead. K = 1/(1/UA − 1/Mi − 1/Mj)
leaves out the mass conductances that lie in series with it, as E does for the envelope, so that steady heat
between two surface nodes is UA times their difference.
Eliminate m and s, then solve coupled air temperatures by projected Gauss-Seidel.
Clamp each ideal air temperature to its deadband and recover H from the air equation.
Open windows add a conductance between zero and that of their full flow to V. The hour takes the smallest one
that keeps t at or below the opening temperature, or all of it, and H removes only the rest.
Free air has H = 0. The solver rejects nonconvergence or an absolute hourly sensible balance
residual of 0.00001 W or more. Only the admitted gains A + (f + g) B enter this balance.
For the mass node, e is the mean of the outside temperatures of the opaque paths weighted by UA: the ground's
for ground paths, that of the outer face for paths with `outside`, outdoor air for the rest. The same mean over
the glass replaces e in W (e − s).
At steady state O multiplies the outdoor-to-surface difference. The room air film is in series.

Solar uses the existing [NOAA][solar] projection at the hour midpoint, an evenly bright sky and zero
irradiance for a midpoint below the horizon. This approximation can omit partial sunrise hours.
Multiply unshaded irradiance by glass area times SHGC or opaque UA times absorptance divided
by film (shortwave [sol-air][loads] contribution). The gain split sends part of the
sun on opaque surfaces back outdoors. Against a sol-air calculation, annual cooling of a sunlit roof
room is about 4% low at U 0.5 and 11% low at U 5.
The factor of `incidence` is linear in the cosine of the angle between two entries. The beam takes the factor of
its own angle, sky and ground light the mean over a hemisphere of equal radiance, ∫ 2 c f(c) dc from 0 to 1.
With `outside`, sunlight on an opaque face raises its outside temperature instead. Add ground reflection as
reflectance × (DHI + DNI × sun height) × (1 − cos tilt)/2.
With `skyLight: 'perez'` the sky's part, DHI × (1 + cos tilt)/2, becomes DHI times the positive part of
(1 − F1)(1 + cos tilt)/2 + F1 a/max(0.087, cos z) + F2 sin tilt, with a the cosine between sun and plane (or 0) and z
the sun's angle from the vertical. F1 and F2 follow [Perez et al. 1990][perez] with the coefficients of the
[EnergyPlus reference][plus], section 5.3.1 and table 5.3, and the relative air mass of its equation 5.7.
EnergyPlus also scales that air mass by altitude and this library does not: at 1829 m vertical faces get 1.8 to
3.0 % less sky light over the year. F1 is never negative. `incidence` counts all of this light as scattered and
`shaded` covers it with the rest.
Only paths with `outside` exchange longwave radiation with the sky.

For those paths U becomes 1/(1/u − 1/film + 1/h) with h from the [EnergyPlus reference][plus]. Convection is
its DOE-2 model (equations 3.89–3.91, 3.93 and 3.94, table 3.9): natural convection n by temperature difference
and tilt, wind p = 3.26 v^0.89 windward and 3.55 v^0.617 leeward, and n + roughness × (√(n² + p²) − n). Upward
and downward faces count as windward. Between 80° and 100° from the wind p is linear in the cosine of that angle.
EnergyPlus changes at 90° in one step instead. Radiation (equations 3.64–3.69) goes to the sky with the share
F × √F × `sky` for F = (1 + cos tilt)/2 and to surroundings at outdoor air temperature with the rest.
The coefficients and the outside temperature are those of a face that receives no heat from indoors, found by
iteration to 0.01 K. This neglects the few kelvin that heat through glass adds. Walls store no heat outside
their insulation. Estimated longwave is clear × (1 + 0.224 c − 0.35 c² + 0.28 c³) × σ T⁴ for cloud cover c and
clear = 0.787 + 0.764 ln(dew point/273), after Clark and Allen and Walton (section 5.1).

[Moist-air enthalpy][air] differences give V = dry flow × (1006 + 1860 w), with outdoor humidity
ratio w from the library. Ideal latent removal in W is the positive part of internal latent plus
dry flow × (w − maxRatio) × (2501000 + 1860 t). It runs in every hour above the humidity cap that has a cooling
set point, also when no sensible cooling is needed. This is a steady moisture budget without
humidity storage, humidification, moisture transfer between zones, reheat, coil constraints,
fans or part-load losses. Moisture that gathers while the unit is off is not removed at the next start.

Operative temperature is 0.3 t + 0.7 s. The surface node mixes air and radiant temperature: its film
constants (9.1 total, 2.5 convective, 6.6 radiant) turn the [low-speed average][adaptive] of air and
radiant temperature into these weights.
Assume near-sedentary occupants out of direct sun, indoor speed below 0.2 m/s and small radiant
differences. Reported temperatures remain estimates when those assumptions break down.

## Reading the result

An assessed result contains zones in input order. Arrays contain 8760 values each.

- `air` and `operative` are °C. `above` counts strictly warmer operative hours per supplied limit.
- `windowKgPerS` is the dry air that open windows admit.
  `sensible` is signed W (positive heating), `latent` is positive removal W, `wallGain` is net
  inward partition W and `balance` is residual W. Free mode reports zero delivered loads.
- Heating is positive sensible. Cooling combines negative sensible magnitude with latent.
  Divide each by its COP and sum for electrical input. Sum hourly W divided by 1000 for
  `heatingKWh`, `coolingKWh`, `latentKWh` (already in cooling) and `electricityKWh`.
  Maxima are `peakHeatingW`, `peakCoolingW` and `peakElectricW`.
- Set `adaptiveEligible` true only for occupant-controlled outdoor windows as primary control,
  no mechanical cooling, adjustable clothing and 1.0–1.3 met per [ASHRAE 55-2010 Addendum c][adaptive]
  §5.3. Use station or TMY weather. For each day average the preceding seven complete daily
  means of 24 dry bulbs. For 10 ≤ mean ≤ 33.5 °C, count operative temperatures from
  0.31 mean + 14.3 through 0.31 mean + 21.3 °C inclusive (80% acceptability, no speed credit).
  `adaptive.comfortable` is a subset of `assessed`. The rest of the year is partitioned into
  `ineligible`, `missingHistory` (first week) and `outsideRange`. Zero assessed hours returns
  adaptive status `not assessed` with a reason. Counts cover all hours, without occupancy filtering.

### Peaks after a start

A unit that was off meets the heat that the building stored in the meantime. The first hour after a start holds the
set point as a mean over that hour, with unlimited capacity. It is often the highest hour of the year and says more
about how fast the room should cool down than about the unit it needs. The peaks in the result include it. To
leave it out, take the peak from the hourly arrays.

[Beside EnergyPlus][beside] the evening peak after the first hour is 2 % low to 7 % high in simple rooms without mass
beyond 10 cm. With 20 cm of masonry it is 15 to 30 % high and in dwellings with several rooms [10 to 44 %
high][evening], if `capacity` counts 10 cm. Counting 25 cm, up to the insulation or the middle of a partition, brings
heavy rooms to 0 to 23 % high beside EnergyPlus. Units that cool all day then come out too small beside EnergyPlus: by 5
to 20 % in light rooms on a heavy floor slab and by up to 13 % in rooms with 20 cm of masonry.

The first hour itself is up to 43 % below the figure that EnergyPlus reports in those simple rooms. `year` stores no
moisture, which explains much of that gap in humid climates. That figure includes [more water than came into the
room][moisture], so part of the gap is not that of `year`. The sensible part alone is up to 18 % low, for a cause not
yet traced.

This continues the example at the top:

```js
const start = 18
const evening = hour => hour >= start || hour < 7
room.control.cool = Array.from({ length: 24 }, (_, hour) => evening(hour) ? 26 : null)
const scheduled = year(input)
if (scheduled.status === 'assessed') {
  const [{ sensible, latent }] = scheduled.zones
  const cooling = sensible.map((watts, i) => Math.max(0, -watts) + latent[i])
  const peak = counts => cooling.reduce((most, watts, i) => counts(i % 24) ? Math.max(most, watts) : most, 0)
  console.log(peak(() => true), peak(hour => hour !== start))
}
```

### Latent cooling with a unit that is off for hours

While a unit is off, the air and the faces of a room take up moisture, and the unit removes it after the start. `year`
leaves that out. With cooling from 18:00 to 6:00 in Bangkok, Singapore and Miami its yearly latent cooling is
28 to 31 % below the lower of [two moisture models of EnergyPlus][moisture]. With cooling all day it is within 2 %.
So do not compare cooling in the evening with cooling all day in a humid climate: `year` can overstate the saving. In
Bangkok it gives 26 to 27 % less heat to remove, the two models 11 to 26 %.

## Reproduction

Run `bash bench/run.sh` on Linux with Node 22+, baseline Git history and network for dependencies
and the pinned [Denver weather][weather]. It checks legacy design and solar JSON against
9f21b0a, runs the package gate and site build and measures 19 warm eight-zone runs after six
warmups. Compare the printed result digest between CPU architectures with matching Node versions.
The median target is below 50 ms on a single JS thread. With all optional inputs in every zone the same eight zones
take 288 ms on a Xeon E5-2630 v4, where they took 361 ms in 0.4.0. Without the optional inputs they take 32 ms there
in both versions.

The script reports each historical [reference range][results] for annual heating and cooling
and hourly peaks. A miss exits nonzero, except in the runs of 640, 650, 940 and 950
without the three additions below. [NREL BESTEST][cases] sections 1.4 and 1.6,
Tables 1-3 to 1-7 and 1-14 to 1-17 define cases 600 and 900. Ground reflectance is
the 0.2 of ASHRAE 140. Model reductions include:

- Sum exposed inner layer thickness × density × specific heat × area for C. Use opaque area for
  effective mass area, 20 °C initial mass and tabulated infiltration conductance divided by dry cp.
- Use the normal-incidence SHGC at every angle and constant outside films, insulated floor facing outdoors and the 5R1C
  equal gain split instead of the reference 60% radiant split. Set the humidity cap above outdoor
  ratios to isolate sensible loads. The comparison measures model error, without claiming certification.
- A second run of each case adds `outside`, `incidence` and `skyLight: 'perez'`. The weather file holds neither longwave nor cloud
  cover, so it assumes half cover. Both runs of 600 and 900 must stay in the ranges.
- Cases 640 and 940 lower the heating set point to 10 °C from 23:00 to 7:00. Cases 650 and 950 have no heating,
  cooling from 7:00 to 18:00 only and a fan of 1400 m³/h (Appendix B) in the other hours. The peak ranges leave out
  SERIRES of UK-BRE as those of 600 do. The one for the heating peak of 640 is on page 3-3 of the NREL report.
  The runs with the three additions must stay in the ranges and do. Without them one of the 14 values misses: yearly
  cooling of 650 is 6615 kWh against at most 6545.

Run `bash bench/hours/run.sh` in a built checkout on Linux x86_64 with glibc 2.39 or later to compare cooling from
18:00 to 7:00 with EnergyPlus.

[Three dwellings beside EnergyPlus 26.2.0][beside] show what each optional input changes. The same page compares
set points by hour.

[network]: https://doi.org/10.3390/en15114175
[air]: https://handbook.ashrae.org/Handbooks/F25/IP/F25_Ch01/F25_Ch01_ip.aspx
[solar]: https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF
[loads]: https://handbook.ashrae.org/Handbooks/F21/SI/f21_ch18/f21_ch18_si.aspx
[beside]: https://github.com/aich-live/aich-hvac/blob/main/bench/energyplus.md
[evening]: https://github.com/aich-live/aich-hvac/blob/main/bench/evening.md
[moisture]: https://github.com/aich-live/aich-hvac/blob/main/bench/moisture.md
[perez]: https://doi.org/10.1016/0038-092X(90)90055-H
[plus]: https://github.com/NatLabRockies/EnergyPlus/releases/tag/v26.2.0
[adaptive]: https://ashrae.org/technical-resources/standards-and-guidelines/standards-addenda
[cases]: https://www.osti.gov/servlets/purl/90674
[results]:
  https://simulationresearch.lbl.gov/modelica/releases/v3.0.0/help/Buildings_Rooms_Validation_BESTEST.html
[weather]: https://raw.githubusercontent.com/NatLabRockies/EnergyPlus/develop/weather/Drycold_blast.epw
