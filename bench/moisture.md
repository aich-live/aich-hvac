# Indoor moisture beside EnergyPlus 26.2.0

Question: with moisture stored in the air and the faces of a room, how close does the latent load come to EnergyPlus?
The section below was written before the first run.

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

What came in is the same for every solution. So the reference is what came in, with the excess taken from the first hour
of each evening, and the air is solved by the analytical solution. The reported figures stand beside it.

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
