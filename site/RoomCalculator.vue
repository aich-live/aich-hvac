<script setup>
/* Allocate outdoor airflow by floor area and pass it to a synthetic studio.
   Both results use the package's compiled entry points. */
import { computed, ref } from 'vue'
import { ventilation } from '../dist/ventilation.js'
import { zone } from '../dist/index.js'

const area = ref(40)
const category = ref('II')
const dry = ref(34)
const equipment = ref(120)
const flow = computed(() => Number.isFinite(area.value) && area.value > 0 && area.value <= 1000
  ? ventilation(area.value, { category: category.value })
  : null)

const peak = computed(() => {
  if (!flow.value || !Number.isFinite(dry.value) || dry.value < 26 || dry.value > 42 ||
      !Number.isFinite(equipment.value) || equipment.value < 0 || equipment.value > 10000) return null
  const day = {
    altitude: 0, latitude: 32, month: 7, dry: dry.value, wet: 24, dailyRange: 8,
    source: 'Synthetic July day',
    radiation: Array.from({ length: 24 }, (_, hour) =>
      hour >= 7 && hour <= 17 ? { dni: 600, dhi: 100 } : { dni: 0, dhi: 0 })
  }
  const wall = {
    area: 20, tilt: 90, azimuth: 270, u: 0.5, absorptance: 0.6, film: 20, lag: 2, decrement: 0.6
  }
  const room = {
    name: 'Studio', source: 'Synthetic studio', dry: 24, rh: 0.5,
    walls: [wall], roofs: [{ ...wall, area: area.value, tilt: 0, u: 0.3 }],
    glazing: [{ area: 4, tilt: 90, azimuth: 270, u: 2, shgc: 0.5, unshadedFraction: 0.8, clf: 1 }],
    infiltration: 0, ventilation: flow.value,
    people: { sensible: 100, latent: 50 }, lighting: { sensible: 80, latent: 0 },
    equipment: { sensible: equipment.value, latent: 0 }
  }
  return zone(day, [room]).peak
})
</script>

<template>
  <h2>Room ventilation</h2>
  <p>Allocate the EN 16798-1 dwelling flow by floor area. This share includes infiltration.</p>
  <div class="fields">
    <label>Floor area (m²) <input v-model.number="area" type="number" min="0" max="1000" step="any"></label>
    <label>Category
      <select v-model="category">
        <option v-for="key of ['I', 'II', 'III', 'IV']" :key="key">{{ key }}</option>
      </select>
    </label>
  </div>
  <output>{{ flow ? flow.lps.toFixed(2) + ' L/s' : 'Enter an area above 0 and up to 1000 m².' }}</output>

  <h2>Cooling load at the combined peak</h2>
  <p>
    This synthetic studio uses the airflow above and a roof equal to the floor area.
    Indoor air is 24 °C at 50% RH. The west wall and window stay fixed.
    The July design day has a 24 °C wet bulb and an 8 K daily range.
  </p>
  <div class="fields">
    <label>Outdoor peak (°C) <input v-model.number="dry" type="number" min="26" max="42" step="any"></label>
    <label>Equipment (W)
      <input v-model.number="equipment" type="number" min="0" max="10000" step="any">
    </label>
  </div>
  <template v-if="peak">
    <output>{{ peak.total.toFixed(1) }} W at {{ peak.hour }}:00 solar time</output>
    <table>
      <thead>
        <tr><th>Source</th><th>Sensible (W)</th><th>Latent (W)</th><th>Total (W)</th></tr>
      </thead>
      <tbody>
        <tr v-for="(load, name) in peak.components" :key="name">
          <th scope="row">{{ name }}</th>
          <td>{{ load.sensible.toFixed(1) }}</td>
          <td>{{ load.latent.toFixed(1) }}</td>
          <td>{{ load.total.toFixed(1) }}</td>
        </tr>
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Zone</th>
          <td>{{ peak.sensible.toFixed(1) }}</td>
          <td>{{ peak.latent.toFixed(1) }}</td>
          <td>{{ peak.total.toFixed(1) }}</td>
        </tr>
      </tfoot>
    </table>
  </template>
  <p v-else>Check floor area, outdoor peak (26–42 °C) and equipment (0–10000 W).</p>
</template>

<style scoped>
.fields {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}
input, select {
  display: block;
  padding: .4rem .7rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  background: var(--vp-c-bg-alt);
  width: 10rem;
}
output {
  display: block;
  margin-top: 1rem;
  font-weight: 600;
  color: var(--vp-c-brand-1);
}
td {
  text-align: right;
}
</style>
