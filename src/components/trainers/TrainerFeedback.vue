<script setup lang="ts">
import { CircleAlert, CircleCheck, Info } from '@lucide/vue'
import { onMounted, useTemplateRef } from 'vue'
import Alert from '../ui/Alert.vue'

const props = withDefaults(defineProps<{ tone: 'success' | 'error' | 'partial'; title: string; autofocus?: boolean }>(), { autofocus: true })
const heading = useTemplateRef<HTMLHeadingElement>('heading')

onMounted(() => {
  const target = heading.value
  if (!target || typeof document === 'undefined' || target.closest('.trainer-review')) return
  const alert = target.closest('.trainer-feedback')!
  const rect = alert.getBoundingClientRect()
  // Include the in-flow desktop action when deciding whether to reveal the review.
  const panel = alert.closest('.trainer-panel')?.getBoundingClientRect()
  const bottom = innerHeight - (parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0)
  if (rect.top >= 8 && (panel?.bottom ?? rect.bottom) <= bottom - 8) {
    if (props.autofocus) heading.value?.focus()
    return
  }
  if (props.autofocus) target.focus({ preventScroll: true })
  alert.scrollIntoView({ block: 'start', behavior: 'instant' })
})
</script>

<template>
  <Alert class="trainer-feedback" :data-tone="tone" role="status" aria-live="polite" aria-atomic="true">
    <h3 ref="heading" tabindex="-1">
      <component :is="tone === 'success' ? CircleCheck : tone === 'error' ? CircleAlert : Info" :size="20" aria-hidden="true" />
      <span>{{ title }}</span>
    </h3>
    <slot />
  </Alert>
</template>
