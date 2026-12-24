# Heating beside EnergyPlus 26.2.0, by mechanism

`bash bench/heating/run.sh 3 mechanisms Chicago Golden Madrid SanFrancisco`, then `choices`, `nodes` and `warm`.
Three synthetic dwellings of 60, 174 and 294 m² with the optional inputs of `year`, 20 and 24 °C. EnergyPlus uses TARP
inside and DOE-2 outside convection. `full` gains are 70 W a person and 10 W/m²; `household` about 4000 kWh a year.

The dwellings are synthetic: rectangular rooms, one build-up per dwelling, one share of glass per facade, no shading
and one rate of air change. The figures therefore leave open how far `year` is from EnergyPlus in a real house, and both
are models: nothing here was measured in a building.

`year` is 5.4 % (5187 of 96434 kWh) above EnergyPlus with household gains and 9.7 % (2662 of 27450 kWh) with full
gains. The heating peaks are 12 and 23 % above. In the first table one program changes and the need stays. In the
second the need changes too: read the gap as % of the new need. Shares do not add up.

| Changed in one program only | Household: gap goes by, kWh | % of gap | Full: kWh | % | Peak household: W | % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Inside films: EnergyPlus held at the constant 2.5 W/m²K of `year` | +4,037 | 78 | +1,796 | 67 | +2,684 | 34 |
| Internal mass: `year` stores to 25 cm, not 10 | +2,072 | 40 | +1,409 | 53 | +4,843 | 62 |
| Hour-end sampling of the weather | +17 | 0 | +1 | 0 | +396 | 5 |
| Set point: EnergyPlus holds operative, `year` air | +7,049 | 136 | +3,145 | 118 | +9,490 | 122 |

| Left out of both programs | Gap goes by, household / full, kWh | Gap left, % of need, household (5.4) | full (9.7) | peak, household (12.2) |
| --- | ---: | ---: | ---: | ---: |
| Longwave to the sky | +920 / +564 | 5.0 | 9.0 | 12.7 |
| Ground | +823 / +594 | 5.2 | 9.4 | 12.4 |
| Infiltration | +490 / +1,247 | 11.6 | 45.3 | 22.5 |
| Partition coupling | −126 / −163 | 5.4 | 9.8 | 12.4 |
| Window (wall in its place) | −159 / −161 | 4.2 | 8.4 | 10.6 |
| Wind and sun on the outside | −1,442 / −473 | 7.0 | 11.5 | 12.0 |
| Sunlight | −3,840 / −2,278 | 4.8 | 7.8 | 6.6 |
| Internal mass | −4,489 / −2,474 | 6.5 | 9.2 | 2.6 |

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

Electricity over a year in kWh, sensible heat of one living room. Sum of the cases above 300 kWh of heat, in brackets
the difference from the fit to all lab points.

| Unit, mode | Fit to all points | Rated COP | Maker's SEER or HSPF | Four points |
| --- | ---: | ---: | ---: | ---: |
| Fujitsu cooling | 1,956 | 4,354 (+123 %) | 2,520 (+29 %) | 2,001 (+2 %) |
| Mitsubishi cooling | 2,605 | 4,884 (+87 %) | 2,739 (+5 %) | 1,979 (−24 %) |
| Fujitsu heating | 4,283 | 4,403 (+3 %) | 4,882 (+14 %) | 3,640 (−15 %) |
| Mitsubishi heating | 6,226 | 4,088 (−34 %) | 5,527 (−11 %) | 6,477 (+4 %) |
