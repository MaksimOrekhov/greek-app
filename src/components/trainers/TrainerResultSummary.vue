<script setup lang="ts">
import { ArrowRight, BookOpenCheck, CircleCheck, RotateCcw } from '@lucide/vue'
import { computed, inject, onMounted, useTemplateRef } from 'vue'
import { draftControls } from '../../composables/useTrainerDraft.ts'
import Card from '../ui/Card.vue'
import Button from '../ui/button/Button.vue'

const props = defineProps<{ metrics: { label: string; value: string | number }[] }>()
defineEmits<{ restart: []; catalog: [] }>()
const controls = inject(draftControls, null)
const report = computed(() => controls?.report.value)
const heading = useTemplateRef<HTMLHeadingElement>('heading')
const title = computed(() => !report.value?.retry ? 'Тренировка завершена'
  : report.value.remaining ? 'Работа над ошибками' : 'Все ошибки исправлены!')
const metrics = computed(() => {
  const score = report.value
  if (!score?.retry) return props.metrics
  return [
    { label: score.matching ? 'Раунды без ошибок' : 'Исправлено за попытку', value: (score.total - score.remaining) + ' из ' + score.total },
    { label: score.matching ? 'Первичная тренировка · пары без ошибок' : 'Первичная тренировка', value: score.original.correct + ' из ' + score.original.total },
    ...(score.remaining ? [{ label: score.matching ? 'Осталось раундов' : 'Осталось ошибок', value: score.remaining }] : []),
  ]
})

onMounted(() => heading.value?.focus())
</script>

<template>
  <Card class="trainer-panel trainer-results" role="region" aria-labelledby="trainer-results-title">
    <h2 id="trainer-results-title" ref="heading" tabindex="-1">
      <CircleCheck :size="24" aria-hidden="true" />
      <span>{{ title }}</span>
    </h2>
    <dl class="trainer-result-metrics">
      <div v-for="metric in metrics" :key="metric.label">
        <dt>{{ metric.label }}</dt>
        <dd>{{ metric.value }}</dd>
      </div>
    </dl>
    <p v-if="report && !report.remaining && !report.retry" class="trainer-perfect">Отличная работа! Ни одной ошибки.</p>
    <div class="trainer-result-actions">
      <Button v-if="report?.remaining && !report.retry" variant="primary" type="button" @click="controls?.begin('review')">
        Разобрать ошибки · {{ report.errors }} <ArrowRight :size="16" aria-hidden="true" />
      </Button>
      <template v-if="report?.remaining && report.retry">
        <Button variant="primary" type="button" @click="controls?.begin('retry')">
          <RotateCcw :size="16" aria-hidden="true" /> Повторить оставшиеся
        </Button>
        <Button variant="outline" type="button" @click="controls?.begin('review')">
          <BookOpenCheck :size="16" aria-hidden="true" /> Разобрать ошибки · {{ report.errors }}
        </Button>
      </template>
      <Button :variant="report?.remaining ? 'outline' : 'primary'" type="button" @click="$emit('restart')">Новая тренировка</Button>
      <Button variant="ghost" type="button" @click="$emit('catalog')">К тренажёрам</Button>
    </div>
    <slot />
  </Card>
</template>
