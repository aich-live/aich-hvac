# API

<!--@include: ../README.md#api-->

### ventilation
    ventilation(area: number, rule: Rule)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| area | m² | Nonnegative floor area |
| rule | — | category or bedrooms and optional extraOccupants |

Returns lps, source, area and rule. EN adds includesInfiltration.
Invalid categories or negative or fractional counts throw RangeError.

The frozen `en` and `us` exports hold sources and coefficients.
`en.area` gives 0.49, 0.42, 0.35 and 0.23 L/s per m² for I through IV.
`us` supplies cfmPerFt2, cfmPerPerson and the one-person offset extraOccupants.

EN flows include infiltration. US flows count at least one bedroom plus one occupant,
then add extraOccupants (default zero).
### pressureAt
    pressureAt(site: Site)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| site | Pa or m | Pressure 25000–110000 or altitude −500 to 10000 |

Returns absolute Pa. Rejects both inputs together or out-of-range values.
### saturationPressure
    saturationPressure(c: number)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| c | °C | Temperature −100 to 200 |

Returns Pa over ice below 0.01 °C and over water otherwise. Rejects temperatures outside the range.
### humidityRatio
    humidityRatio(dry: number, rh: number, site: Site)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| dry | °C | Dry bulb −100 to 200 |
| rh | fraction | Relative humidity |
| site | Pa or m | Pressure 25000–110000 or altitude −500 to 10000 |

Returns kg water per kg dry air. Rejects invalid inputs or vapor pressure at or above site pressure.
### enthalpy
    enthalpy(dry: number, w: number)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| dry | °C | Dry bulb −100 to 200 |
| w | kg/kg | Nonnegative humidity ratio |

Returns kJ per kg dry air. Rejects temperatures outside the range or negative moisture.
### air
    air(dry: number, rh: number, site: Site)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| dry | °C | Dry bulb −50 to 60 |
| rh | fraction | Relative humidity |
| site | Pa or m | Pressure 25000–110000 or altitude −500 to 10000 |

Returns dry, rh, pressure, humidityRatio, enthalpy, dewPoint, wetBulb, dryDensity and density.
Rejects invalid temperature, humidity or site. Dew point is null below −100 °C.
### fromWetBulb
    fromWetBulb(dry: number, wet: number, site: Site)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| dry | °C | Dry bulb −50 to 60 |
| wet | °C | Wet bulb −100 to dry |
| site | Pa or m | Pressure 25000–110000 or altitude −500 to 10000 |

Returns the same fields as air. Rejects invalid sites, temperatures and negative inferred moisture.
### solarHour
    solarHour(clockHour: number, month: number, longitude: number, utcOffset: number, day = 15)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| clockHour | h | Local time 0–24 |
| month | — | Calendar month 1–12 |
| day | — | Day of the month, 15 by default |
| longitude | ° | East positive, −180 to 180 |
| utcOffset | h | East positive, −12 to 14 |

Returns apparent solar time from 0 up to but excluding 24. Rejects inputs outside these ranges.
### sun
    sun(latitude: number, month: number, hour: number, day = 15)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| latitude | ° | North positive, −90 to 90 |
| month | — | Calendar month 1–12 |
| day | — | Day of the month, 15 by default |
| hour | h | Solar time 0–24 |

Returns east, north and up components of the solar unit vector. Rejects out-of-range inputs.
### checkRadiation
    checkRadiation(up: number, radiation: Radiation)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| up | — | Vertical component from sun |
| radiation | W/m² | Nonnegative dni and dhi |

Returns void. Rejects invalid irradiance and positive radiation below the horizon.
### incident
    incident(s: ReturnType<typeof sun>, plane: Plane, radiation: Radiation, groundReflectance = 0)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| s | — | Solar vector |
| plane | m², ° | Surface orientation |
| radiation | W/m² | Nonnegative dni and dhi |
| groundReflectance | fraction | Share of horizontal irradiance the ground reflects |

Returns W/m², zero when up is nonpositive. Applies checkRadiation.
Rejects azimuth outside 0–360° or tilt outside 0–180°.
### zone
    zone(day: DesignDay, rooms: readonly Room[])
| Parameter | Unit | Meaning |
| --- | --- | --- |
| day | mixed | Weather and 24 solar-hour records |
| rooms | mixed | One or more rooms |

Returns the day snapshot, conditions, assumptions, rooms, hourly totals and first combined peak.
Each room has its own indoor state, profile and peak. The envelope uses sol-air with decrement and lag.
Supply people, lighting and equipment as Load values. Ventilation needs lps and source.
Invalid ranges, blank sources, empty rooms, invalid weather and double-counted infiltration throw.
Use positive film coefficients and whole-hour lag.

Exposed glazing needs radiation or an explicit overcast day.
### size
    size(hours: readonly Load[], catalogue: readonly Unit[], design: Conditions)
| Parameter | Unit | Meaning |
| --- | --- | --- |
| hours | W | Hourly demand |
| catalogue | W, fraction, °C | Rated units |
| design | °C | Common design point |

Returns sensible, latent and total maxima, peakSHR, checks and recommendation.
Rejects empty hours, blank identifiers or sources, invalid temperatures, nonpositive capacity and invalid SHR.

A rating mismatch above 0.5 °C requires designCapacity (total and shr), which overrides the rating.
The smallest passing capacity wins. Zero demand or no match returns a null recommendation.

<!--@include: ../README.md#sources-->
