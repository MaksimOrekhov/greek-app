<script setup lang="ts">
import { CircleAlert, CircleCheck, Info } from '@lucide/vue'
import { onMounted, useTemplateRef } from 'vue'
import Alert from '../ui/Alert.vue'

const props = withDefaults(defineProps<{ tone: 'success' | 'error' | 'partial'; title: string; autofocus?: boolean }>(), { autofocus: true })
const heading = useTemplateRef<HTMLHeadingElement>('heading')

onMounted(() => {
  if (props.autofocus) heading.value?.focus()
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
