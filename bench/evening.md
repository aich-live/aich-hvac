# Evening cooling in rooms that store heat, beside EnergyPlus 26.2.0

`bash bench/evening/run.sh results 6 Bangkok Madrid Stockholm Tampa Chicago Golden` runs EnergyPlus and keeps the hours
of every room. `reproduce.mjs`, `kinds.mjs`, `mechanism.mjs` and `compare.mjs` in the same folder then read them,
`time.mjs` measures the time and `node bench/bestest.mjs <Drycold_blast.epw> "one store"` runs BESTEST with a candidate.

**Outcome.** The evening peak reads high because one store per room, counted to 10 cm, does not hold what thick or mixed
faces hold, and because the inside film is constant. None of the three candidates meets all the limits that were fixed
beforehand. The one with one store taken from the layers comes closest and needs no change to `year`.

Both programs are models. Nothing here was measured in a building.

## The pattern

`year` 0.4.1 over EnergyPlus, least / middle / most of 21 rooms in three dwellings. Peaks are sensible and latent
cooling from 19:00, without the first hour.

| | Bangkok | Madrid | Stockholm |
| --- | ---: | ---: | ---: |
| Evening peak | 1.12 / 1.18 / 1.32 | 1.10 / 1.16 / 1.31 | 1.16 / 1.34 / 1.435 |
| EnergyPlus with a constant film of 2.5 W/(m² K) | 1.08 / 1.13 / 1.32 | 1.05 / 1.11 / 1.29 | 1.05 / 1.17 / 1.36 |
| Peak with cooling in every hour | 1.00 / 1.10 / 1.14 | 0.98 / 1.14 / 1.25 | 1.02 / 1.13 / 1.27 |

Hour by hour on the evening of the EnergyPlus peak, middle room, from 18:00:

| | |
| --- | --- |
| Bangkok, sensible | 1.05 1.17 1.16 1.15 1.13 1.11 1.09 1.07 1.05 1.02 1.00 0.98 0.96 |
| Bangkok, with latent | 0.71 1.28 1.13 1.11 1.10 1.08 1.07 1.05 1.03 1.02 1.00 0.99 0.97 |
| Madrid, sensible | 1.10 1.16 1.17 1.16 1.15 1.13 1.11 1.07 1.04 1.00 0.97 0.93 0.92 |
| Stockholm, sensible | 1.15 1.30 1.34 1.32 1.26 1.22 1.17 1.11 1.07 1.00 0.95 0.91 0.90 |
| Tampa, simple light, sensible | 0.84 1.04 0.97 0.87 0.83 0.82 0.85 0.88 0.90 0.94 0.97 0.94 1.09 |
| Tampa, simple heavy, sensible | 0.88 1.05 1.08 1.08 1.09 1.09 1.09 1.09 1.09 1.08 1.08 1.07 1.06 |

In the dwellings the second to about the ninth hour read high and the last ones low in every climate. A first hour
that reads low appears in Bangkok with latent cooling, in the simple rooms and in the timber dwelling (0.90 to 0.93,
sensible, in Bangkok and Madrid), but not in the middle room of Madrid and Stockholm.

**The simple rooms agreed because none has mass beyond 10 cm.** With 20 cm of masonry in place of 10 their evening
peak goes from 4 to 7 % high to 15 to 30 % high.

By kind of room over all climates, `year` 0.4.2 with `capacity` to 10 and to 25 cm, from `kinds.mjs`:

| Peak of a room, percent from EnergyPlus | Evening, 10 cm | Evening, 25 cm | Every hour, 10 cm | Every hour, 25 cm |
| --- | ---: | ---: | ---: | ---: |
| Simple, no mass beyond 10 cm, 24 rooms | −2 to +7 | the same | −4 to +10 | the same |
| Simple, 20 cm of masonry, 12 rooms | +15 to +30 | +2 to +10 | +2 to +12 | −13 to +6 |
| Masonry and concrete dwellings, 51 rooms | +10 to +44 | 0 to +23 | +1 to +27 | −9 to +12 |
| Timber dwelling on a concrete slab, 12 rooms | +15 to +42 | −11 to +16 | −2 to +9 | −20 to −5 |

With 25 cm and cooling in every hour, 5 of the 12 rooms with 20 cm of masonry are more than 5 % low, the lowest 13 %.

## The dwelling as a whole, cooled in every hour

Peak of the sum of its rooms in EnergyPlus and the percent by which `year` 0.4.2 differs, `capacity` to 10 cm. The first
three columns come from `kinds.mjs`. The last one is `bash bench/heating/run.sh 6 mechanisms Madrid`, variant `base`.

| | Bangkok | Madrid | Stockholm | Madrid, higher gains |
| --- | ---: | ---: | ---: | ---: |
| Timber 60 m² | 3.62 kW, +1 % | 3.17 kW, −1 % | 2.44 kW, +4 % | 3.73 kW, −1 % |
| Masonry 174 m² | 5.77 kW, +13 % | 4.15 kW, +18 % | 2.73 kW, +17 % | 6.11 kW, +12 % |
| Concrete 294 m² | 9.27 kW, +8 % | 7.01 kW, +12 % | 5.01 kW, +9 % | 10.53 kW, +7 % |

Yearly cooling is 2 to 13 % high, most in Stockholm, where the need is small. The household gains are 10, 4 and 2 W/m²,
the higher ones 19, 16 and 15 W/m². In Madrid the excess of the two heavy dwellings is 0.7 to 0.8 kW with either. With
layers that hold no heat (variant `storage`) it is 0.0 to 0.2 kW.

## The mechanism

`resolved.mjs` is the circuit of `year` with every layer of every face resolved in cells of 1 cm and steps of ten
minutes. Films, gains, sunlight and air change are those of `year`. The table goes from `year` to EnergyPlus one step
at a time: sensible evening peak of the middle room over EnergyPlus, then the hours 18, 19, 21, 0 and 6.

| | Timber, Madrid | Hours | Masonry, Madrid | Hours |
| --- | ---: | --- | ---: | --- |
| `year` | 1.28 | 0.93 1.28 1.47 1.22 0.66 | 1.20 | 1.12 1.20 1.19 1.11 0.92 |
| A store for each face, 10 cm | 1.04 | 0.93 1.04 1.15 1.11 0.90 | 1.19 | 1.13 1.19 1.17 1.10 0.92 |
| Every layer resolved | 0.99 | 0.88 0.98 1.02 1.03 1.06 | 1.06 | 1.04 1.06 1.08 1.08 1.07 |
| Heat of the room air | 0.98 | 0.95 0.98 1.01 1.01 1.04 | 1.05 | 1.11 1.05 1.07 1.07 1.06 |
| Film by temperature difference of each face | 0.94 | 0.98 0.94 0.95 0.95 0.96 | 0.98 | 1.07 0.98 0.99 0.99 1.00 |

- **Too little heat is counted, so it comes out too fast.** Concrete of 20 cm holds 403 kJ/(m² K), the first 10 cm half
  of that. The rooms warm up more while the unit is off and give the heat back sooner: high in the evening, low in
  the morning. In masonry this is the whole effect of the store.
- **One store mixes light and heavy faces.** In the timber dwelling the floor holds nine tenths of the heat on a
  quarter of the area. A single store gives that heat to the plasterboard as well, whose large area releases it.
- **The constant film adds much the same in every hour**: 4 % in the timber and 7 % in the masonry dwelling. It does not
  shape the night, it lifts it. Against EnergyPlus with the same constant film the resolved circuit is level
  over the night, 0.94 to 0.96 in timber and 0.98 to 1.00 in masonry.
- **The first hour** lacks the heat of the room's own air, 7 % of that hour here and up to 9 % in the simple rooms, and
  in humid climates [the moisture that the room stored](moisture.md).

## What was fixed before the candidates were compared

**Rooms.** The three dwellings of `bench/heating` (timber 60 m², masonry 174 m², concrete 294 m²; 21 rooms) with
household gains in weather of 2025 for Bangkok, Madrid and Stockholm, and the simple rooms of `bench/hours` in Tampa,
Chicago and Golden: light, heavy and, new here, `thick` with 20 cm of masonry in place of 10. Cooling to 24 °C from
18:00 to 07:00 or in every hour, heating to 20 °C, moisture held at that of 24 °C and 50 %.

**Split.** Development: timber and masonry in Bangkok and Madrid, all rooms of Tampa (34 rooms). Held back and compared
once, at the end: concrete in all three climates, timber and masonry in Stockholm, all rooms of Chicago and Golden (65
rooms). `year` 0.4.1 itself was compared with EnergyPlus in all of them first. The film by temperature difference was
tried before in the light and heavy simple rooms (`bench/heating.md`).

**Candidates.** No constant is fitted to EnergyPlus.

1. *One store from the layers.* `capacity` and `massArea` follow from the layers of all faces: the one store that takes
   up a temperature wave of 24 h as they do, in size and in time. The model stays as it is.
2. *Two stores from the layers.* A second store beside the first. Together they have the area and heat of the faces and
   take up a temperature that grows at the rate of the daily wave as the faces do.
3. *Film by temperature difference.* Inside convection 1.31 |ΔT|^(1/3) solved within the hour, the store as today.

Beside them, not as candidates: 1 with 3, and `capacity` to a depth of 25 cm, which was chosen after looking at peaks.

**What decides,** in percent from EnergyPlus with its default inside convection:

1. Evening peak from 19:00 of each room, sensible and latent: within −5 to +15 % in every room held back, the limit of
   `bench/hours`, and the mean of the absolute gaps at most half of that of today.
2. Peak with cooling in every hour: no more rooms outside −5 to +15 % than today, and a mean absolute gap at most 1
   point above that of today.
3. Yearly cooling and yearly heating of each building, both schedules: mean absolute gap at most 1 point above that of
   today and no building more than 3 points worse. Needs below 50 kWh are not compared.
4. BESTEST 600 and 900 in every published range, with and without the optional inputs.
5. Time for the eight zones of `YEAR.md` with all optional inputs: at most 10 % more.

If more than one passes, the simpler one is taken unless the other is more than 2 points closer in the first figure.

## Results

Percent from EnergyPlus with its default film. Rooms outside are those beyond −5 to +15 %. The needs are means of
absolute gaps over the buildings.

The first run left the simple rooms of the 25 cm row at 10 cm. That row was run again, the others did not change.

Held back, 65 rooms in 17 buildings:

| | Evening peak, least / middle / most | Mean gap | Outside | Every hour, mean gap | Outside | Cooling | Heating |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Today | −2.2 / +17.9 / +43.5 | 19.5 | 43 | 9.4 | 10 | 10.4 | 6.7 |
| One store | −2.4 / +8.6 / +34.4 | 10.5 | 13 | 7.3 | 6 | 8.1 | 6.3 |
| Two stores | −11.2 / +6.2 / +34.6 | 9.0 | 15 | 9.9 | 14 | 6.2 | 5.4 |
| Film by difference | −28.5 / +14.5 / +43.4 | 18.6 | 38 | 5.8 | 2 | 4.6 | 2.1 |
| One store and film | −19.4 / +5.7 / +20.4 | 8.5 | 13 | 4.2 | 2 | 3.5 | 1.6 |
| `capacity` to 25 cm | −10.8 / +7.3 / +22.8 | 8.7 | 13 | 5.4 | 10 | 8.3 | 5.2 |

Development, 34 rooms in 10 buildings:

| | Evening peak, least / middle / most | Mean gap | Outside | Every hour, mean gap | Outside | Cooling | Heating |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Today | +0.1 / +16.5 / +32.3 | 16.6 | 22 | 8.0 | 6 | 5.9 | 19.1 |
| One store | −3.2 / +3.5 / +13.3 | 6.0 | 0 | 6.6 | 5 | 4.5 | 20.0 |
| Two stores | −13.2 / +3.3 / +11.3 | 6.7 | 8 | 9.0 | 6 | 4.2 | 16.4 |
| Film by difference | −23.8 / +17.1 / +40.4 | 18.4 | 22 | 6.0 | 1 | 3.2 | 8.7 |
| One store and film | −14.4 / +3.5 / +11.4 | 6.1 | 5 | 4.8 | 1 | 4.0 | 8.2 |
| `capacity` to 25 cm | −10.0 / +5.0 / +11.0 | 5.5 | 1 | 6.5 | 10 | 5.9 | 17.8 |

BESTEST, figures out of range of the eight for cases 600 and 900, and time over that of today: least of 19 runs on an
Apple M6, where today takes 7 ms for the eight zones without optional inputs and 57 ms with them. On a busy Xeon
E5-2630 v4 the medians for two stores scattered from 0.88 to 1.18.

| | Without optional inputs | With them | Time, plain | Time, all inputs |
| --- | --- | --- | ---: | ---: |
| Today | none | none | 1 | 1 |
| One store | 900 cooling 3521 kWh, at most 3415 | none | 1.0 | 1.0 |
| Two stores | 900 cooling 3468 kWh | none | 1.1 | 1.04 |
| Film by difference | none | 600 cooling peak 7.04 kW, at most 6.83 | 4.8 | 1.7 |
| One store and film | none | 600 cooling peak 6.91 kW | 4.7 | 1.7 |

## What each one makes worse

**No candidate meets every limit.** Limit by limit, for the rooms held back:

| | 1 evening peak | 2 every hour | 3 yearly need | 4 BESTEST | 5 time |
| --- | --- | --- | --- | --- | --- |
| One store | no: 13 rooms outside, 10.5 against 9.75 | yes | no: 5 buildings | no | yes |
| Two stores | no: 15 rooms outside | no: 14 outside | no: 5 buildings | no | yes |
| Film by difference | no | yes | no: 1 building | no | no |

- **One store.** Yearly cooling of the light rooms in the evening falls 4 to 8 points further, to 10 to 15 % low, and
  that of the Stockholm timber dwelling in every hour goes from 3 to 11 % high. In development the heating of the
  Madrid timber dwelling goes from 7 to 21 % high with cooling in every hour. There two errors cancelled: with every
  layer resolved and the constant film it is 17 % high as well, and the film by difference brings that to 7 %.
- **Two stores.** The timber rooms fall to 6 to 13 % low in the evening. Against the resolved circuit, without
  EnergyPlus, the middle room is 9 to 10 % low as well, so the reduction to two stores causes it. The gain over one
  store in the first figure, 1.5 points, is below the 2 asked for a model that is less simple.
- **Film by difference.** Light rooms fall to 16 to 29 % low in the evening. With a film for each face the resolved
  circuit is 10 % low in one of them. The circuit of `year` knows only the mean difference of a room, in which faces
  warmer and colder than the air cancel. That this is the cause was not shown by itself.
- **Depth of 25 cm.** Here it means every layer up to the insulation or the middle of a partition, since no build-up
  is thicker. The evening comes as close as with one store and BESTEST does not change. With cooling in every hour the
  peaks of the timber dwelling fall to 5 to 20 % low and those of thick simple rooms to 13 % low: the one store
  spreads the heat of the slab over all faces.

**What is left of one store** is mostly the film. Against EnergyPlus with a constant film, run after the comparison
above, its evening peak is −10.5 / +2.9 / +18.0 % in the rooms held back, mean 4.8, with 5 rooms outside. Today it is
12.2 with 23 outside. The masonry dwelling in Stockholm, 23 to 34 % high with one store, is where the film matters
most.

## The one store

For a face of area A the wave of 24 h at the surface node, ω = 2π/86400 s, takes up A Y in W/K, where Y is the complex
admittance of its layers behind 9.1 W/(m² K), from the room to the first insulation or to the middle of a partition.
With Y the sum over the faces, one store in series with 9.1 `massArea` takes up the same wave if

```text
9.1 massArea = |Y|² / Re Y        capacity = |Y|² / (ω Im Y)
```

This replaces the area and the depth together. For one m² of a single layer:

| Layer | `massArea`, m² | `capacity`, kJ/K | Depth with that heat, cm |
| --- | ---: | ---: | ---: |
| Concrete 10 cm | 0.87 | 199 | 9.9 |
| Concrete 20 cm | 0.77 | 340 | 16.9 |
| Concrete 30 cm | 0.73 | 353 | 17.5 |
| Brick 20 cm | 0.63 | 211 | 13.9 |
| Aerated concrete 20 cm | 0.27 | 49 | 9.7 |
| Timber 10 cm | 0.32 | 58 | 7.3 |
| Gypsum board 16 mm | 0.77 | 14 | 1.6 |

A floor slab among light walls gives a small `massArea`, so faces have to be added as Y and not one by one.

The two stores are the projection of the same conduction equations on their solutions for a constant temperature and for
one that grows as e^(ωt). They keep the area and the heat of the faces. The second store follows its hour along an
exponential, since the trapezoidal rule overshoots for stores quicker than an hour.

## Limits

- Rectangular rooms, one build-up per dwelling, one schedule, household gains without moisture of their own.
- Beam sunlight falls on the floor in EnergyPlus and evenly on all faces in `year`. Its share in the gaps is not
  separated.
- The dwellings of [the first report](https://github.com/aich-live/aich-hvac/issues/2) are not part of this library. Its
  gaps were 5 to 32 %. The three dwellings here give 10 to 44 %.
- EnergyPlus moves by itself with the choice of its inside film ([heating.md](heating.md)).
