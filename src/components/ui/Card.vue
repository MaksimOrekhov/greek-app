<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/lib/cn'

const props = defineProps<{ class?: HTMLAttributes['class'] }>()
</script>

<template>
  <div data-slot="card" :class="cn('min-w-0 rounded-panel border border-solid border-border bg-surface text-foreground', props.class)">
    <slot />
  </div>
</template>
