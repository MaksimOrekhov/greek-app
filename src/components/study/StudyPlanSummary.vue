<script setup lang="ts">
import { computed } from 'vue'
import type { PlanMode, dailyAvailability } from '../../lib/dailyStudy'

const props = defineProps<{
  available: ReturnType<typeof dailyAvailability>
  mode: PlanMode
  completed: number
  nextReview: string | null
  started: boolean
  canContinue: boolean
  canAddExtra: boolean
}>()

const emit = defineEmits<{ start: [mode: PlanMode]; extra: []; finish: [] }>()

const canReview = computed(() => props.available.primary.length > 0 && props.available.remainingReviews > 0)
const canLearn = computed(() => props.available.fresh.length > 0 || props.available.unfinished.length > 0)
const heading = computed(() => {
  if (props.started && props.canContinue) return 'Порция завершена'
  if (props.canContinue) return 'Занятие на сегодня'
  if (props.completed >= props.available.goal) return 'План на сегодня выполнен'
  if (props.available.due === 0 && props.completed > 0) return 'Очередь повторений разобрана'
  if (props.available.retries.length) return 'Есть повторные попытки'
  return 'Пока нет доступных карточек'
})
</script>

<template>
  <section class="session-complete" aria-labelledby="study-summary-title">
    <span class="complete-icon" aria-hidden="true">{{ canContinue ? '✳' : '✓' }}</span>
    <h2 id="study-summary-title" tabindex="-1">{{ heading }}</h2>
    <p v-if="!started && available.primary.length >= 2 * available.goal">
      Накопилось повторений: {{ available.due }}. Можно начать с дневного плана.
    </p>
    <p v-else-if="started">Повторено {{ completed }} · новых открыто {{ available.newCount }} · в очереди {{ available.due }}</p>
    <p v-if="available.newPaused">Новые слова появятся, когда очередь повторений сократится.</p>
    <p v-if="available.newDeferred">Оставшиеся новые слова отложены в темах.</p>
    <p v-if="!canContinue && available.due === 0 && nextReview" class="next-review-note">Ближайший повтор {{ nextReview }}</p>
    <div class="completion-actions">
      <button v-if="canContinue && (!started || mode === 'today')" type="button" class="primary-action" @click="emit('start', 'today')">Продолжить обучение</button>
      <button v-if="canReview && started && mode !== 'today'" type="button" class="primary-action" @click="emit('start', 'review')">Продолжить повторение</button>
      <button v-if="canAddExtra" type="button" class="primary-action" @click="emit('extra')">Повторить ещё 10 слов</button>
      <button v-if="canLearn && started && mode !== 'today'" type="button" class="secondary-action" @click="emit('start', 'new')">Продолжить новые слова</button>
      <button v-if="available.retries.length" type="button" class="secondary-action" @click="emit('start', 'retry')">Повторные попытки · {{ available.retries.length }}</button>
      <button v-if="started" type="button" class="secondary-action" @click="emit('finish')">Завершить занятие</button>
    </div>
  </section>
</template>
