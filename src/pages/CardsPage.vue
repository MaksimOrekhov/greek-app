<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import Flashcard from '../components/Flashcard.vue'
import ReviewRatings from '../components/ReviewRatings.vue'
import StudyPlanSummary from '../components/study/StudyPlanSummary.vue'
import StudySettings from '../components/study/StudySettings.vue'
import WordExamples from '../components/WordExamples.vue'
import type { StudyProfileStatus } from '../composables/studyPlanState'
import { useDailyStudy } from '../composables/useDailyStudy'
import { words } from '../data/words'
import type { PlanMode } from '../lib/dailyStudy'

const props = defineProps<{
  profileStatus: StudyProfileStatus
  canStudy: () => boolean
  retryStudyProfile: () => void
  syncRatedWord: (id: string) => Promise<void>
  syncIntroducedWord: (id: string) => Promise<void>
  syncStudySettings: () => void
}>()

const wordsById = new Map(words.map((word) => [word.greek, word]))
const modes: { id: PlanMode; label: string }[] = [
  { id: 'today', label: 'На сегодня' },
  { id: 'review', label: 'Повторение' },
  { id: 'new', label: 'Новые слова' },
]
const {
  activeId, available, canAddExtra, canContinue, completed, flipped, frontLanguage, hasPrevious,
  mode, notice, planSyncPending, portion, scope, settings, getNextIntervalDays, nextDueDate, start,
  move, flip, rate, shuffle, addExtra, saveLimits, finish,
} = useDailyStudy([...wordsById.keys()], {
  review: props.syncRatedWord,
  introduction: props.syncIntroducedWord,
  plan: props.syncStudySettings,
  canStudy: props.canStudy,
})
const card = computed(() => activeId.value ? wordsById.get(activeId.value) : undefined)
const panel = useTemplateRef<HTMLElement>('study-panel')
const nextReview = computed(() => {
  const date = nextDueDate()
  return date ? new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(date) : null
})

async function act(action: () => void, moveFocus = false) {
  const active = document.activeElement
  const previousId = activeId.value
  action()
  await nextTick()
  if (moveFocus || (previousId !== activeId.value && active && !active.isConnected)) {
    panel.value?.querySelector<HTMLElement>(card.value ? '.card-flip' : '#study-summary-title')?.focus({ preventScroll: true })
  }
}
</script>

<template>
  <section class="study-area daily-study" aria-labelledby="page-title">
    <header class="daily-heading">
      <h1 id="page-title">План на сегодня</h1>
      <StudySettings
        v-if="profileStatus === 'ready'"
        :key="scope"
        v-model:language="frontLanguage"
        :settings="settings"
        @save="saveLimits"
      />
    </header>
    <div v-if="profileStatus !== 'ready'" class="study-panel daily-profile-state">
      <p role="status">{{ profileStatus === 'loading' ? 'Загружаем прогресс' : 'Не удалось загрузить прогресс' }}</p>
      <button v-if="profileStatus === 'error'" type="button" class="secondary-action" @click="retryStudyProfile">Повторить загрузку</button>
    </div>
    <template v-else>
      <div class="daily-metrics" aria-live="polite">
        <span>Повторения <strong>{{ completed.size }} / {{ available.goal }}</strong></span>
        <span>Новые <strong>{{ available.newCount }} / {{ settings.newLimit }}</strong></span>
        <span>В очереди <strong>{{ available.due }}</strong></span>
      </div>
      <p v-if="planSyncPending" class="daily-sync-note" role="status">План сохранён на устройстве. Синхронизация ожидается.</p>
      <div ref="study-panel" class="study-panel">
        <div class="daily-modes" role="group" aria-label="Режим занятий">
          <button
            v-for="item in modes"
            :key="item.id"
            type="button"
            :aria-pressed="mode === item.id"
            @click="act(() => mode !== item.id || !card ? start(item.id) : undefined)"
          >{{ item.label }}</button>
        </div>
        <p v-if="notice" class="daily-notice" role="status">{{ notice }}</p>
        <template v-if="card">
          <Flashcard
            :key="card.greek"
            :word="card"
            :front-language="frontLanguage"
            :flipped="flipped"
            @flip="act(flip)"
          />
          <ReviewRatings
            v-if="flipped"
            :word-id="card.greek"
            :get-next-interval-days="getNextIntervalDays"
            @rate="(rating) => act(() => rate(rating), true)"
          />
          <div class="card-navigation">
            <button type="button" class="nav-button" aria-label="Предыдущее слово" :disabled="!hasPrevious" @click="act(() => move(-1))">← Назад</button>
            <button type="button" class="nav-button shuffle-card" aria-label="Перемешать оставшиеся карточки" title="Перемешать" @click="act(shuffle)"><span aria-hidden="true">⤨</span></button>
            <button type="button" class="nav-button nav-next" @click="act(() => move(1))">Дальше →</button>
          </div>
          <p v-if="available.retries.length && mode !== 'retry'" class="daily-retries">Доступно повторных попыток {{ available.retries.length }}</p>
        </template>
        <StudyPlanSummary
          v-else
          :available="available"
          :mode="mode"
          :next-review="nextReview"
          :completed="completed.size"
          :started="Boolean(portion)"
          :can-continue="canContinue"
          :can-add-extra="canAddExtra"
          @start="(nextMode) => act(() => start(nextMode), true)"
          @extra="act(addExtra, true)"
          @finish="act(finish, true)"
        />
      </div>
      <WordExamples v-if="card" :examples="card.examples" :front-language="frontLanguage" :revealed="flipped" />
    </template>
  </section>
</template>
