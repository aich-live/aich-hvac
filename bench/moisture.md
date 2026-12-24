# Indoor moisture beside EnergyPlus 26.2.0

Question: with moisture stored in the air and the faces of a room, how close does the latent load come to EnergyPlus?
Outcome: only the yearly latent cooling comes close enough, and nothing was built. The next section was written before
the first run.

## Set before the first run

**Cases.** The three synthetic dwellings of `bench/heating` (one light, two heavy) with household gains, in Bangkok and
Singapore (NASA POWER, 2025), Miami and Phoenix (TMY3) and London (NASA POWER, 2025). Cooled to 24 °C all day; cooled
from 18:00 to 6:00; not cooled, with windows open above 24 °C while it is cooler outside. A unit that runs holds the
moisture of 24 °C at 50 %. That is what `year` assumes, not what a real unit does. Internal moisture follows the
household's people: 3.42, 5.46, 7.19, 8.85 and 10.36 kg a day for 1 to 5 (NREL/JA-5500-70268, table 3).

**Reference.** Two models of EnergyPlus, both with conduction by transfer functions:

- *Capacitance*: the air holds 15 times its own moisture. NREL/TP-5500-57441 calls that number "somewhat arbitrary".
  10 and 30 are run beside it and do not widen the reference.
- *Penetration depth* (EMPD): a surface and a deep layer on every inside face. Painted drywall and wood from table 2 of
  NREL/JA-5500-68907; painted cement render and bare screed from the concrete of Hedenblad 1993, table 3-1 in appendix 3
  of BYG-DTU R-126; furniture of 0.75 m² of bare wood per m² of floor (area: NREL/JA-5500-70268, table 4).

The reference of a figure is the range between the two. A difference is counted from its nearer end.

*Changed after the first runs, with every limit and both models as they were:* the latent cooling that EnergyPlus
reports is more water than came into the room, and the excess falls in the step in which a unit starts. One room in
Singapore, cooled in the evening, kWh a year:

| Air holds | Solution of the air | Steps an hour | Reported | Came in |
| --- | --- | --- | --- | --- |
| 1 time | third order (the default) | 6 | 2429 | 2195 |
| 1 time | analytical | 6 / 60 | 2309 / 2307 | 2165 / 2176 |
| 15 times | third order (the default) | 6 | 5211 | 3426 |
| 15 times | analytical | 6 | 3945 | 3417 |
| 15 times | Euler | 6 | 4337 | 3418 |

What came in is the same for every solution. The room's own water says the same without EnergyPlus's figures of leakage:
its 95 kg of air dry from 22.6 to 9.3 g/kg, which is 0.9 kWh, and 0.4 kWh comes in within the hour. That is 1.3 kWh in
an average first hour, against 1.70 reported and 1.31 after the balance (1 time, analytical, 6 steps). So the reference
is what came in, with the excess taken from the first hour of each evening, and the air is solved by the analytical
solution. The reported figures stand beside it.

**Models tried**, at most two:

1. One buffer for the whole house, as measured in furnished house B of NREL/JA-5500-65149, table 2: 504 m² for 195 m²
   of floor, 0.020 and 0.176 m deep. House A, hardly furnished, gives the lower end: 162 m² for 143 m², 0.019 and
   0.113 m.
2. If the first fails: every inside face by its material.

**Limits.**

- Yearly latent cooling within ±10 % in Bangkok, Singapore and Miami.
- Evening cooling: the largest first hour, sensible and latent, within −10 to +15 % in every room. The largest later
  hour no farther off than `year` without storage.
- Hours of the room air above 60 % and above 80 % relative humidity within ±10 % or ±100 h, whichever is larger.
- Sensible results, and every result without the new input, keep the bits of 0.4.0.
- At most 15 % more run time.

No constant is fitted to EnergyPlus.

## Results

`bash bench/moisture/run.sh 3 <climate...>` prints the lines and the table of water above. In a built checkout
`node bench/moisture/judge.mjs <log ...>` holds them against the limits, and `course.mjs` splits the humidity and gives
the saving. 225 runs of EnergyPlus, 105 rooms a schedule. Run times: `time.mjs <weather file>`.

**The two references.** Cooled all day they agree on the yearly latent cooling to 0.3 % in the humid climates. They
agree on the humidity because the unit's set point fixes it. Cooled in the evening they do not:

| Cooled 18:00 to 6:00, three dwellings together | 15 times | Penetration depth | No store |
| --- | --- | --- | --- |
| Bangkok, latent, kWh a year | 41,512 | 33,178 | 27,451 |
| Singapore | 53,735 | 42,322 | 34,058 |
| Miami | 29,060 | 22,698 | 18,726 |
| Phoenix | 2,232 | 1,737 | 1,632 |
| London | 1,697 | 1,454 | 1,334 |

The largest first hour of 15 times the capacity is 1.2 to 2.4 times that of the penetration depth. Rooms of the heavy
dwellings in Singapore are above 60 % for about 10 hours a year with one and 4,000 with the other. So neither the first
hour nor the hours above 60 % between two evenings can be stated from these references.

**The models.** Rooms or dwellings within the limits, of all:

| Limit | `year` | Air alone | House A | House B | Every face |
| --- | --- | --- | --- | --- | --- |
| Latent cooling, humid climates | 9 of 18 | 9 of 18 | 18 of 18 | 18 of 18 | 18 of 18 |
| First hour | 1 of 105 | 58 of 105 | 67 of 105 | 73 of 105 | 76 of 105 |
| Later hours no farther off than `year` | | 105 of 105 | 5 of 105 | 1 of 105 | 5 of 105 |
| Above 60 %, evening cooling | | 32 of 105 | 40 of 105 | 78 of 105 | 59 of 105 |
| Above 60 %, not cooled | | 84 of 105 | 90 of 105 | 94 of 105 | 102 of 105 |
| Above 80 %, evening cooling | | 42 of 105 | 64 of 105 | 104 of 105 | 88 of 105 |
| Above 80 %, not cooled | | 84 of 105 | 89 of 105 | 89 of 105 | 90 of 105 |
| Added run time | | not timed | not timed | 15 to 22 % | 31 to 38 % |

Against the latent cooling as EnergyPlus reports it, with its excess water, two limits change:

| Limit | `year` | Air alone | House A | House B | Every face |
| --- | --- | --- | --- | --- | --- |
| Latent cooling, humid climates | 9 of 18 | 9 of 18 | 10 of 18 | 18 of 18 | 17 of 18 |
| First hour | 9 of 105 | 22 of 105 | 26 of 105 | 30 of 105 | 29 of 105 |

Only the limit on the yearly latent cooling holds in every case. `year` alone is 28 to 31 % low there with evening
cooling, house A 4 to 7 % low and house B between the references. Without a store the trial gives 27,592 kWh in Bangkok
against 27,451 from EnergyPlus.

- *First hour.* In Phoenix the latent part is 29 to 54 % low with either store. The sensible part is `year`'s own.
- *Later hours.* The faces go on giving off water after 19:00: with house B the peak is 10 to 16 % above the references
  in the heavy dwellings of Bangkok, where `year` is 0 to 4 % above.
- *Hours above 60 %, evening cooling.* `year` is 0.6 to 2.5 °C cooler than EnergyPlus before the unit starts. In the first
  room of the timber dwellings that alone adds 8 to 10 points of relative humidity between 6:00 and 18:00; the moisture
  differs by 2 points or less.
- *Hours above 80 %, not cooled.* All misses are in Bangkok and Singapore. The count is sensitive. In the dampest hour
  of the average day the first room of each dwelling is 2.0 points below to 0.3 points above the penetration depth
  (house B). In the timber dwelling of Bangkok that makes 108 hours of 368. Both temperature and moisture contribute.
  Without a store in either program that room has 171 hours of 375.

`Every face` has the same material data as the penetration depth, so its agreement tests the solution, not the data.
The range from house A to house B is what differences between real houses do to a result.

Cooling in the evening instead of all day takes this much less heat out of the three dwellings in Bangkok: 26 to 27 % by
`year`, 20 to 21 % with house A, 17 to 20 % with house B, 11 to 26 % by the references.

**The first hour of `bench/hours`.** Its reference is the reported cooling, with the default solution of the air, so it
has an excess of water too. The 43 % there is against that figure and is not corrected.

**Nothing was built.** `year` stores no moisture and the library has no function that does. Four of the six limits fail
with both models: the first hour, the later hours, the hours of relative humidity and the run time. The limit on the
yearly latent cooling holds, but with evening cooling in the humid climates the references themselves are 20 to 22 %
apart. The sixth, the same bits, holds because the trial only reads the results.

**Not covered.** The model with combined heat and moisture transfer of EnergyPlus was not run: it needs sorption and
liquid transport data for every layer, and no public source for them was found. The balance of water closes less well
where little water is taken out: for the penetration depth in Phoenix the reported cooling is 5 % below what came in.
Real units hold another humidity than 50 %, no room exchanges air with another, and every dwelling is synthetic.
