<script setup lang="ts">
import { computed } from 'vue'
import { Check, Layers, RefreshCw } from '@lucide/vue'
import Card from '../ui/Card.vue'
import { Button } from '../ui/button'
import type { PlanMode, dailyAvailability } from '../../lib/dailyStudy'

const props = defineProps<{
  available: ReturnType<typeof dailyAvailability>
  mode: PlanMode
  nextReview: string | null
  started: boolean
  finishedPortion: boolean
  hasDailyRatings: boolean
  scoped: boolean
  newLimit: number
  completed: number
  canContinue: boolean
  canAddExtra: boolean
}>()

const emit = defineEmits<{ start: [mode: PlanMode]; extra: []; finish: []; settings: [trigger: HTMLElement] }>()

const canReview = computed(() => props.available.primary.length > 0 && props.available.remainingReviews > 0)
const canLearn = computed(() => props.available.fresh.length > 0 || props.available.unfinished.length > 0)
const reviewGoalMet = computed(() => props.available.remainingReviews === 0)
const dailyPlanComplete = computed(() => !props.scoped && !props.canContinue && (
  reviewGoalMet.value || (props.hasDailyRatings && props.available.globalPrimaryCount === 0)
))
const hasStudied = computed(() => props.finishedPortion || props.completed > 0 || props.available.newCount > 0)
const showFinish = computed(() => props.started && (hasStudied.value || !props.available.newPaused))
const newActionLabel = computed(() => props.available.newCount > 0 || props.available.unfinished.length > 0
  ? 'Продолжить новые слова' : 'Начать новые слова')
const primaryAction = computed(() => {
  if (!props.canContinue) return null
  if (props.mode === 'today') return { mode: 'today', label: hasStudied.value ? 'Продолжить обучение' : 'Начать занятие' } as const
  if (canReview.value) return { mode: 'review', label: props.completed > 0 ? 'Продолжить повторение' : 'Начать повторение' } as const
  return { mode: 'new', label: newActionLabel.value } as const
})
const heading = computed(() => {
  if (props.mode === 'retry') return props.finishedPortion ? 'Закрепление завершено' : 'В этой порции больше нет карточек'
  if (props.mode === 'new' && props.available.newPaused && !canLearn.value) return 'Новые слова временно на паузе'
  if (dailyPlanComplete.value) return 'План на сегодня выполнен'
  if (props.finishedPortion) return 'Порция завершена'
  if (props.canContinue) return 'Занятие на сегодня'
  if (props.available.retries.length) return 'Есть слова для закрепления'
  if (props.available.newDeferred) return 'Новые слова отложены в темах'
  return 'Пока нет доступных карточек'
})

function openSettings(event: MouseEvent) {
  if (event.currentTarget instanceof HTMLElement) emit('settings', event.currentTarget)
}
</script>

<template>
  <Card role="region" class="study-plan-summary" aria-labelledby="study-summary-title">
    <div class="study-summary-icon">
      <RefreshCw v-if="mode === 'retry'" :size="24" aria-hidden="true" />
      <Layers v-else-if="canContinue || !dailyPlanComplete" :size="24" aria-hidden="true" />
      <Check v-else :size="24" aria-hidden="true" />
    </div>
    <h2 id="study-summary-title" tabindex="-1" data-ui-focus>{{ heading }}</h2>
    <p v-if="mode !== 'retry' && reviewGoalMet">Цель повторений выполнена.</p>
    <p v-if="mode !== 'retry' && available.newCount >= newLimit">
      {{ newLimit === 0 ? 'Новые слова не входят в дневную цель.' : 'Дневной лимит новых слов использован.' }}
      <template v-if="available.unfinished.length">Начатые слова ещё можно закончить.</template>
    </p>
    <p v-if="mode !== 'retry' && available.newPaused">
      Повторений по всему плану — {{ available.globalPrimaryCount }}. Остаток дневной цели — {{ available.remainingReviews }}.
      Адаптивный режим откладывает новые слова, пока повторений больше, чем осталось до цели.
      <template v-if="available.unfinished.length">Начатые слова ещё можно закончить.</template>
    </p>
    <p v-if="available.newDeferred && heading !== 'Новые слова отложены в темах'">Оставшиеся новые слова отложены в темах.</p>
    <p v-if="!canContinue && available.due === 0 && nextReview">Ближайший повтор {{ nextReview }}</p>
    <div v-if="mode !== 'retry'" class="study-summary-actions">
      <Button v-if="primaryAction" type="button" @click="emit('start', primaryAction.mode)">{{ primaryAction.label }}</Button>
      <Button v-if="showFinish && dailyPlanComplete" variant="primary" type="button" @click="emit('finish')">Завершить занятие</Button>
      <Button v-if="canLearn && primaryAction?.mode === 'review'" variant="outline" type="button" @click="emit('start', 'new')">
        {{ newActionLabel }}
      </Button>
      <Button v-if="canAddExtra" variant="outline" type="button" @click="emit('extra')">Повторить ещё 10 слов</Button>
      <Button v-if="showFinish && !dailyPlanComplete" variant="ghost" type="button" @click="emit('finish')">Завершить занятие</Button>
      <Button v-if="available.newPaused" variant="ghost" type="button" @click="openSettings">Настройки обучения</Button>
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
