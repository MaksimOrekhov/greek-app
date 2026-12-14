<script setup lang="ts">
import { computed } from 'vue'
import { clockTimeParts, getClockAngles } from '../../../lib/trainers/clockTime/time.ts'

const props = defineProps<{ time: number }>()

const angles = computed(() => getClockAngles(props.time))
const description = computed(() => {
  const { hour, minute } = clockTimeParts(props.time)
  return `Аналоговые часы. Часовая отметка: ${hour}. Минуты: ${minute}.`
})
const numbers = Array.from({ length: 12 }, (_, i) => {
  const angle = i * Math.PI / 6
  return { number: i || 12, x: 96 + 64 * Math.sin(angle), y: 96 - 64 * Math.cos(angle) }
})
</script>

<template>
  <svg class="clock-face" viewBox="0 0 192 192" role="img" :aria-label="description">
    <g aria-hidden="true">
      <circle class="clock-rim" cx="96" cy="96" r="92" />
      <line v-for="i in 60" :key="i" :x1="96" :x2="96" :y1="i % 5 === 0 ? 13 : 10" y2="7"
        :transform="`rotate(${i * 6} 96 96)`" :class="{ 'clock-major': i % 5 === 0 }" class="clock-tick" />
      <text v-for="mark in numbers" :key="mark.number" :x="mark.x" :y="mark.y"
        text-anchor="middle" dominant-baseline="central">{{ mark.number }}</text>
      <line x1="96" y1="100" x2="96" y2="54" class="clock-hour"
        :transform="`rotate(${angles.hour} 96 96)`" />
      <line x1="96" y1="104" x2="96" y2="17" class="clock-minute"
        :transform="`rotate(${angles.minute} 96 96)`" />
      <circle class="clock-pin" cx="96" cy="96" r="4" />
    </g>
  </svg>
</template>

<style scoped>
.clock-face { display: block; width: min(100%, 12rem, 42vw); height: auto; margin-inline: auto; }
.clock-rim { fill: var(--surface); stroke: var(--control-border); stroke-width: 1.5; }
.clock-tick { stroke: var(--muted-foreground); stroke-width: 1; }
.clock-major { stroke: var(--foreground); stroke-width: 1.8; }
.clock-face text { fill: var(--foreground); font-size: 15px; font-weight: 650; }
.clock-hour { stroke: var(--foreground); stroke-width: 6; stroke-linecap: round; }
.clock-minute { stroke: var(--primary); stroke-width: 3; stroke-linecap: round; }
.clock-pin { fill: var(--foreground); }
</style>
