# Heating beside EnergyPlus 26.2.0, by mechanism

`bash bench/heating/run.sh 3 mechanisms Chicago Golden Madrid SanFrancisco`, then `choices`, `nodes` and `warm`.
Three synthetic dwellings of 60, 174 and 294 m² with the optional inputs of `year`, 20 and 24 °C. EnergyPlus uses TARP
inside and DOE-2 outside convection. `full` gains are 70 W a person and 10 W/m²; `household` about 4000 kWh a year.

`year` is 5.4 % (5187 of 96434 kWh) above EnergyPlus with household gains and 9.7 % (2662 of 27450 kWh) with full
gains. The heating peaks are 12 and 23 % above. The table gives how much of that goes when a mechanism is left out of
both programs, or changed in the one named. Shares do not add up. A negative share means the gap grows.

| Mechanism | Household kWh | % of gap | Full kWh | % | Peak household W | % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Inside films: E+ held at the constant 2.5 W/m²K of `year` | +4,037 | 78 | +1,796 | 67 | +2,684 | 34 |
| Internal mass: `year` stores to 25 cm, not 10 | +2,072 | 40 | +1,409 | 53 | +4,843 | 62 |
| Internal mass: none in either | −4,489 | −87 | −2,474 | −93 | +5,507 | 71 |
| Longwave to the sky | +920 | 18 | +564 | 21 | +120 | 2 |
| Ground | +823 | 16 | +594 | 22 | +71 | 1 |
| Infiltration | +490 | 9 | +1,247 | 47 | +385 | 5 |
| Partition coupling | −126 | −2 | −163 | −6 | −74 | −1 |
| Window (wall in its place) | −159 | −3 | −161 | −6 | +1,349 | 17 |
| Wind and sun on the outside | −1,442 | −28 | −473 | −18 | +176 | 2 |
| Sunlight | −3,840 | −74 | −2,278 | −86 | +2,879 | 37 |
| Hour-end sampling | +17 | 0 | +1 | 0 | +396 | 5 |
| Set point: E+ holds operative, `year` air | +7,049 | 136 | +3,145 | 118 | +9,490 | 122 |

EnergyPlus with its other models of inside convection, against its default. Sum over 18 cases.

| E+ inside model | Heating | Heating peak | Cooling | Cooling peak |
| --- | ---: | ---: | ---: | ---: |
| Adaptive | −2.6 % | −4.7 % | −1.0 % | −2.2 % |
| Simple (constant by orientation) | +6.2 % | +8.2 % | +5.0 % | +6.9 % |
| Ceiling diffuser | +2.3 % | +11.4 % | +6.0 % | +30.5 % |
| ASTM C1340 | +12.1 % | +22.2 % | +6.9 % | +44.7 % |
| `year` today | +6.0 % | +15.6 % | +3.9 % | +10.3 % |

Trials with changed copies of the engine (`trial.mjs`). They are no part of the library: with the film by temperature
difference the evening peaks of `bench/hours` and the cooling peak of BESTEST case 600 leave their ranges.

| Trial | Heating need | Heating peak | Cooling need | Cooling peak | Hours above 28 °C |
| --- | ---: | ---: | ---: | ---: | ---: |
| `year` today | +6.3 % (6.3) | +16.2 % (16.2) | +4.3 % (4.3) | +11.0 % (11.1) | −6.0 % (6.0) |
| 25 cm of storage | +3.5 (4.0) | +6.8 (7.3) | +2.2 (3.0) | −0.1 (6.9) | −9.7 (9.7) |
| film by temperature difference | +1.5 (1.6) | +10.8 (10.8) | −0.5 (1.3) | +6.3 (6.7) | +0.3 (1.8) |
| both | −1.1 (1.5) | +1.2 (3.3) | −2.6 (2.6) | −4.5 (4.8) | not run |

Sum over 24 cases, in brackets the sum of absolute gaps. Hours: 18 other runs (Madrid, Golden, Tampa), no cooling,
windows open above 24 °C.

# Electricity of two measured split units

`bash bench/electricity/run.sh`. Percent from the lab points that the model was not given.

| Unit, mode | Four points: mean, rms | One rated COP: mean, rms | Fit to all points: rms |
| --- | ---: | ---: | ---: |
| Fujitsu cooling | −5 %, 13 % | +36 %, 58 % | 11 % |
| Fujitsu heating | +4 %, 16 % | −1 %, 48 % | 10 % |
| Mitsubishi cooling | +4 %, 29 % | +11 %, 32 % | 18 % |
| Mitsubishi heating | −6 %, 19 % | −34 %, 42 % | 17 % |
