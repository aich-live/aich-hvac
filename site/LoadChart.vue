<script setup lang="ts">
// All profiles use solar hours 0 through 23.
// A common vertical scale lets readers compare room loads directly.
import { computed } from 'vue'

const props = defineProps<{ loads: number[], scale: number, hour: number }>()
const y = (watts: number) => 47 - 43 * watts / props.scale
const points = computed(() => props.loads.map((load, i) => `${i * 10},${y(load)}`).join(' '))
</script>

<template>
  <svg viewBox="-4 0 238 50" preserveAspectRatio="none" aria-hidden="true">
    <polygon :points="`0,47 ${points} 230,47`" fill="currentColor" opacity=".12" />
    <polyline :points="points" fill="none" stroke="currentColor" stroke-width="2" />
    <path :d="`M${hour * 10} 0v50`" stroke="var(--vp-c-text-1)" stroke-dasharray="3 2" />
    <circle :cx="hour * 10" :cy="y(loads[hour]!)" r="3" fill="currentColor" />
  </svg>
</template>

<style scoped>
svg {
  display: block;
  width: 100%;
  height: 42px;
  color: var(--vp-c-brand-1);
}
</style>
