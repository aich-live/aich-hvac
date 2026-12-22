<script setup lang="ts">
// The plan and every chart share one solar hour.
// Keep only the latest settings while a calculation is in progress.
import { computed, onMounted, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { defaults, type calculate } from './house.mjs'
import LoadChart from './LoadChart.vue'

type Result = ReturnType<typeof calculate> & { elapsed: number }
const settings = reactive({ ...defaults })
const result = shallowRef<Result>()
const failed = ref(false)
const selected = ref<number>()
const hour = computed(() => selected.value ?? result.value?.hour ?? 0)
const clock = (h: number) => String(h).padStart(2, '0') + ':00'
const kw = (w: number) => (w / 1000).toFixed(2)
const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
let worker: Worker | undefined
let busy = false
let pending = false

function update() {
  if (busy) {
    pending = true
    return
  }
  busy = true
  worker?.postMessage({ ...settings })
}

onMounted(() => {
  worker = new Worker(new URL('./house.worker.ts', import.meta.url), { type: 'module' })
  worker.onerror = () => { failed.value = true }
  worker.onmessage = ({ data }: MessageEvent<Result>) => {
    busy = false
    if (pending) {
      pending = false
      update()
    } else {
      result.value = data
    }
  }
  update()
})
watch(settings, update)
onBeforeUnmount(() => worker?.terminate())

function heat(load: number, scale: number) {
  const fraction = load / scale
  return `hsl(${175 - fraction * 165} 78% ${90 - fraction * 24}%)`
}
</script>

<template>
  <section aria-label="Hourly cooling for a six-room house">
    <div class="controls">
      <label>Top wall faces <b>{{ directions[settings.bearing / 45] }}</b>
        <input v-model.number="settings.bearing" type="range" min="0" max="315" step="45"
          :aria-valuetext="directions[settings.bearing / 45]">
      </label>
      <label>Glazing <b>{{ settings.glass }}%</b>
        <input v-model.number="settings.glass" type="range" min="5" max="55" step="5">
      </label>
      <label>Shade <b>{{ settings.shade }}%</b>
        <input v-model.number="settings.shade" type="range" min="0" max="100" step="5">
      </label>
      <label>Wall R <b>{{ settings.insulation.toFixed(1) }}</b>
        <input v-model.number="settings.insulation" type="range" min="0.5" max="5" step="0.5">
      </label>
    </div>
    <p v-if="failed" role="alert">The cooling calculation failed. Reload to try again.</p>
    <p v-else-if="!result">Calculating hourly loads…</p>
    <template v-else>
      <div class="summary" aria-live="polite">
        <strong>House peak {{ kw(result.peak) }} kW at {{ clock(result.hour) }}</strong>
        <span>{{ result.elapsed.toFixed(2) }} ms</span>
      </div>
      <div class="overview">
        <svg viewBox="-2 -2 364 274" role="img" :aria-label="`Room loads at ${clock(hour)} in kW`">
          <g v-for="r in result.rooms" :key="r.name" :transform="`translate(${30*r.x} ${30*r.y})`">
            <rect :width="30*r.w" :height="30*r.h" :fill="heat(r.loads[hour]!, result.scale)"
              stroke="#192e35" stroke-width="4" />
            <g stroke="#fff" stroke-width="2.5">
              <path :d="`M0 ${r.y ? r.h*30 : 0}h${r.w*30}`" pathLength="100"
                :stroke-dasharray="`0 ${50-result.settings.glass/2} ${result.settings.glass} 100`" />
              <path v-if="r.x !== 5" :d="`M${r.x ? r.w*30 : 0} 0v${r.h*30}`" pathLength="100"
                :stroke-dasharray="`0 ${50-result.settings.glass/2} ${result.settings.glass} 100`" />
            </g>
            <g :transform="`translate(${15*r.w} ${15*r.h})`" text-anchor="middle" fill="#102932">
              <text y="-6" font-size="15">{{ r.name }}</text>
              <text y="19" font-weight="700" font-size="21">{{ kw(r.loads[hour]!) }}</text>
            </g>
          </g>
        </svg>
        <div>
          <div class="summary">
            <strong>Solar time {{ clock(hour) }}</strong>
            <button type="button" @click="selected = undefined">Show peak</button>
          </div>
          <input type="range" min="0" max="23" :value="hour" aria-label="Solar hour"
            :aria-valuetext="clock(hour)"
            @input="selected = ($event.target as HTMLInputElement).valueAsNumber">
          <div class="summary"><span>House load</span><b>{{ kw(result.loads[hour]!) }} kW</b></div>
          <LoadChart class="total" :loads="result.loads" :scale="result.peak" :hour="hour" />
          <div class="summary">
            <span>00</span><span>06</span><span>12</span><span>18</span><span>23</span>
          </div>
          Plan in kW · Green to red from zero to the day's highest room load.
        </div>
      </div>
      <div class="row headings">
        <span>Room</span><span>00–23 h</span><span>Load<br>kW</span>
        <span>AC<br>kW</span><span>Air<br>L/s</span>
      </div>
      <div v-for="r in result.rooms" :key="r.name" class="row">
        <strong>{{ r.name }}</strong>
        <LoadChart :loads="r.loads" :scale="result.scale" :hour="hour" />
        <span>{{ kw(r.loads[hour]!) }}</span>
        <span>{{ r.capacity ? kw(r.capacity) : 'None' }}</span>
        <span>{{ r.flow.toFixed(2) }}</span>
      </div>
      <p>
        Room charts share a zero to {{ kw(result.scale) }} kW scale. Move the hour to read each load.
        AC is the smallest example unit that covers the full day at an 80% sensible heat ratio.
        Outdoor air includes infiltration.
      </p>
    </template>
    <details>
      <summary>House, weather and insulation assumptions</summary>
      A fictional 12 × 9 m house with 2.8 m walls at 32° N in July. Outdoor temperature
      ranges from 26 to 37 °C with a 26 °C wet bulb at the peak. Rooms stay at 24 °C and
      50% relative humidity. Internal gains are constant. Category II airflow follows floor area.
      Glazing is a share of exterior wall area. Shade blocks a share of solar gain through glass.
      Wall R is thermal resistance in m²·K/W. Roof resistance is twice that value.
    </details>
  </section>
</template>

<style scoped>
section {
  font-size: .9rem;
  line-height: 1.45;
}
.controls, .overview, .row {
  display: grid;
  align-items: center;
  gap: 8px 18px;
}
.controls {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
input {
  display: block;
  width: 100%;
  height: 30px;
  accent-color: var(--vp-c-brand-1);
  cursor: pointer;
}
input:focus-visible, button:focus-visible, summary:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
}
b, button, summary {
  color: var(--vp-c-brand-1);
}
label b {
  float: right;
}
button, summary {
  text-decoration: underline;
  cursor: pointer;
}
.summary {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  margin: 10px 0;
}
.overview > svg {
  width: 100%;
}
.total {
  height: 82px;
}
.row {
  grid-template-columns: 5em minmax(0, 1fr) repeat(3, 3.1em);
  gap: 6px;
  text-align: right;
  border-bottom: 1px solid var(--vp-c-divider);
  padding: 5px 0;
  font-size: .83rem;
}
.row > :first-child {
  text-align: left;
}
.headings {
  margin-top: 14px;
  color: var(--vp-c-text-2);
}
.headings span:nth-child(2) {
  text-align: center;
}
@media (min-width: 640px) {
  .overview {
    grid-template-columns: 1.2fr 1fr;
  }
  .row {
    font-size: .95rem;
    gap: 18px;
    grid-template-columns: 6em minmax(0, 1fr) repeat(3, 4em);
  }
}
</style>
