<script setup>
import House from './House.vue'
</script>

# aich-hvac

Estimate hourly cooling loads, outdoor airflow and air conditioner size for each room in a home.

[Examples](./examples.md) · [Guide](./guide.md) · [Yearly energy](./year.md) · [API](./api.md) ·
[Validation](./validation.md) · [Changelog](./changelog.md)

<House />

## Why use it

<!--@include: ../README.md#why-->

## Yearly energy beside EnergyPlus

[`year`](./year.md) runs 8,760 hours for every room. Difference from EnergyPlus 26.2.0 for dwellings of
60 / 174 / 294 m² and one Madrid weather year, with all optional inputs:

| | 0.2.0 | 0.3.0 |
| --- | ---: | ---: |
| Cooling peak | +26 / +20 / +23 % | 0 / +2 / +7 % |
| Cooling energy | +17 / +16 / +17 % | −3 / −2 / 0 % |
| Heating peak | +59 / +76 / +75 % | +28 / +28 / +39 % |
| Heating energy | +43 / +119 / +153 % | +5 / +26 / +61 % |

Heating is an overestimate. [Method, limits and all steps](./energyplus.md)

## Performance

<!--@include: ../README.md#performance-->

## Install

<!--@include: ../README.md#install-->

## Studio ventilation

<!--@include: ../README.md#quick-->
