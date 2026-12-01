<script setup lang="ts">
import { CircleCheck } from '@lucide/vue'
import { onMounted, useTemplateRef } from 'vue'
import Card from '../ui/Card.vue'
import Button from '../ui/button/Button.vue'

defineProps<{ metrics: { label: string; value: string | number }[] }>()
defineEmits<{ restart: []; catalog: [] }>()
const heading = useTemplateRef<HTMLHeadingElement>('heading')

onMounted(() => heading.value?.focus())
</script>

<template>
  <Card class="trainer-panel trainer-results" role="region" aria-labelledby="trainer-results-title">
    <h2 id="trainer-results-title" ref="heading" tabindex="-1">
      <CircleCheck :size="24" aria-hidden="true" />
      <span>Тренировка завершена</span>
    </h2>
    <dl class="trainer-result-metrics">
      <div v-for="metric in metrics" :key="metric.label">
        <dt>{{ metric.label }}</dt>
        <dd>{{ metric.value }}</dd>
      </div>
    </dl>
    <slot />
    <div class="trainer-result-actions">
      <Button variant="primary" type="button" @click="$emit('restart')">Повторить тренировку</Button>
      <Button variant="outline" type="button" @click="$emit('catalog')">К тренажёрам</Button>
    </div>
  </Card>
</template>
