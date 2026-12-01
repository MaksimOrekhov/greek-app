<script setup lang="ts">
import { computed } from 'vue'
import { ProgressIndicator, ProgressRoot } from 'reka-ui'

const props = defineProps<{ value: number; max: number; label: string }>()
const max = computed(() => Math.max(1, props.max))
const current = computed(() => Math.min(props.value, max.value))
</script>

<template>
  <ProgressRoot
    data-slot="progress"
    class="h-1.5 w-full overflow-hidden rounded-full bg-muted"
    :model-value="current"
    :max="max"
    :aria-label="label"
  >
    <ProgressIndicator
      data-slot="progress-indicator"
      class="h-full rounded-full bg-primary transition-[width] duration-(--ui-transition)"
      :style="{ width: current / max * 100 + '%' }"
    />
  </ProgressRoot>
</template>
