<script setup lang="ts">
import { computed } from 'vue'
import { Check, Layers, RefreshCw } from '@lucide/vue'
import Card from '../ui/Card.vue'
import { Button } from '../ui/button'
import type { PlanMode, dailyAvailability } from '../../lib/dailyStudy'

const props = defineProps<{
  available: ReturnType<typeof dailyAvailability>
  mode: PlanMode
  completed: number
  nextReview: string | null
  started: boolean
  canContinue: boolean
  canAddExtra: boolean
  canResumePrimary: boolean
}>()

const emit = defineEmits<{ start: [mode: PlanMode]; extra: []; finish: [] }>()

const canReview = computed(() => props.available.primary.length > 0 && props.available.remainingReviews > 0)
const canLearn = computed(() => props.available.fresh.length > 0 || props.available.unfinished.length > 0)
const heading = computed(() => {
  if (props.mode === 'retry') return 'Закрепление завершено'
  if (props.started && props.canContinue) return 'Порция завершена'
  if (props.canContinue) return 'Занятие на сегодня'
  if (props.completed >= props.available.goal) return 'План на сегодня выполнен'
  if (props.available.due === 0 && props.completed > 0) return 'Очередь повторений разобрана'
  if (props.available.retries.length) return 'Есть повторные попытки'
  return 'Пока нет доступных карточек'
})
</script>

<template>
  <Card role="region" class="study-plan-summary" aria-labelledby="study-summary-title">
    <div class="study-summary-icon">
      <RefreshCw v-if="mode === 'retry'" :size="24" aria-hidden="true" />
      <Layers v-else-if="canContinue" :size="24" aria-hidden="true" />
      <Check v-else :size="24" aria-hidden="true" />
    </div>
    <h2 id="study-summary-title" tabindex="-1" data-ui-focus>{{ heading }}</h2>
    <p v-if="!started && available.primary.length >= 2 * available.goal">
      Накопилось повторений: {{ available.due }}. Можно начать с дневного плана.
    </p>
    <p v-if="available.newPaused">Новые слова появятся, когда очередь повторений сократится.</p>
    <p v-if="available.newDeferred">Оставшиеся новые слова отложены в темах.</p>
    <p v-if="!canContinue && available.due === 0 && nextReview">Ближайший повтор {{ nextReview }}</p>
    <div v-if="!canResumePrimary" class="study-summary-actions">
      <Button v-if="canContinue && (!started || mode === 'today')" type="button" @click="emit('start', 'today')">Продолжить обучение</Button>
      <Button v-if="canReview && started && mode !== 'today'" type="button" @click="emit('start', 'review')">Продолжить повторение</Button>
      <Button v-if="canAddExtra" type="button" @click="emit('extra')">Повторить ещё 10 слов</Button>
      <Button v-if="canLearn && started && mode !== 'today'" variant="outline" type="button" @click="emit('start', 'new')">Продолжить новые слова</Button>
      <Button v-if="started" variant="ghost" type="button" @click="emit('finish')">Завершить занятие</Button>
    </div>
  </Card>
</template>

<style scoped>
.study-plan-summary {
  display: grid;
  justify-items: center;
  gap: var(--ui-space-2);
  padding: var(--ui-space-5) var(--ui-space-4);
  text-align: center;
  overflow-wrap: anywhere;
}
.study-summary-icon {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  margin-bottom: var(--ui-space-1);
  border-radius: var(--ui-radius-panel);
  background: var(--secondary);
  color: var(--primary);
}
.study-plan-summary h2 { margin: 0; font-size: 1.25rem; font-weight: 650; }
.study-plan-summary p { margin: 0; color: var(--muted-foreground); font-size: .875rem; }
.study-summary-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--ui-space-2); }
.study-summary-actions:not(:empty) { margin-top: var(--ui-space-2); }
</style>
