<script setup lang="ts">
import { CircleAlert, CircleCheck, Info } from '@lucide/vue'
import { onMounted, useSlots, useTemplateRef } from 'vue'
import Alert from '../ui/Alert.vue'

const props = withDefaults(defineProps<{ tone: 'success' | 'error' | 'partial'; title: string; autofocus?: boolean }>(), { autofocus: true })
const slots = useSlots()
const heading = useTemplateRef<HTMLHeadingElement>('heading')

onMounted(() => {
  if (!props.autofocus) return
  if (!slots.action) {
    heading.value?.focus()
    return
  }
  const target = heading.value
  if (!target) return
  target.focus({ preventScroll: true })
  requestAnimationFrame(() => {
    if (document.activeElement === target) target.scrollIntoView({ block: 'start', behavior: 'instant' })
  })
})
</script>

<template>
  <Alert class="trainer-feedback" :data-tone="tone" role="status" aria-live="polite" aria-atomic="true">
    <h3 ref="heading" tabindex="-1" :class="{ 'trainer-quick-feedback-heading': $slots.action }">
      <component :is="tone === 'success' ? CircleCheck : tone === 'error' ? CircleAlert : Info" :size="20" aria-hidden="true" />
      <span>{{ title }}</span>
    </h3>
    <slot name="action" />
    <slot />
  </Alert>
</template>
