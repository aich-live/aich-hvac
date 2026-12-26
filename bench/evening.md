# Evening cooling in rooms that store heat, beside EnergyPlus 26.2.0

Fixed before any change to the model was compared with EnergyPlus.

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
2. Peak with cooling in every hour: no more rooms outside −5 to +15 % than today, and a mean absolute gap at most 1 point
   above that of today.
3. Yearly cooling and yearly heating of each building, both schedules: mean absolute gap at most 1 point above that of
   today and no building more than 3 points worse. Needs below 50 kWh are not compared.
4. BESTEST 600 and 900 in every published range, with and without the optional inputs.
5. Time for the eight zones of `YEAR.md` with all optional inputs: at most 10 % more.

If more than one passes, the simpler one is taken unless the other is more than 2 points closer in the first figure.
