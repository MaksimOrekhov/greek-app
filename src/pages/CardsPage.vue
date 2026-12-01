<script setup lang="ts">
import { ArrowLeft, ArrowRight, CloudUpload, Ellipsis, Folders, RefreshCw, Shuffle } from '@lucide/vue'
import { computed, nextTick, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import Flashcard from '../components/Flashcard.vue'
import ReviewRatings from '../components/ReviewRatings.vue'
import StudyModeBar from '../components/study/StudyModeBar.vue'
import StudyPlanMetrics from '../components/study/StudyPlanMetrics.vue'
import StudyPlanSummary from '../components/study/StudyPlanSummary.vue'
import WordPreferenceDialog from '../components/study/WordPreferenceDialog.vue'
import StudySettings from '../components/study/StudySettings.vue'
import Alert from '../components/ui/Alert.vue'
import Skeleton from '../components/ui/Skeleton.vue'
import { Button } from '../components/ui/button'
import WordExamples from '../components/WordExamples.vue'
import type { StudyProfileStatus } from '../composables/studyPlanState'
import { wordPreferenceSyncMessage } from '../composables/wordPreferenceState'
import { useDailyStudy } from '../composables/useDailyStudy'
import { collectionSyncMessage, studyThemes } from '../composables/studyCollectionState'
import { words } from '../data/words'
import type { PrimaryPortion } from '../lib/dailyStudy'

const props = defineProps<{
  profileStatus: StudyProfileStatus
  canStudy: () => boolean
  retryStudyProfile: () => void
  syncRatedWord: (id: string) => Promise<void>
  syncIntroducedWord: (id: string) => Promise<void>
  syncStudySettings: () => void
  syncWordPreferences: () => void
}>()

const wordsById = new Map(words.map((word) => [word.greek, word]))
const route = useRoute()
const currentTheme = computed(() => route.query.theme === undefined ? undefined
  : studyThemes.value.find((theme) => theme.key === route.query.theme) ?? null)
const {
  activeId, activeProgress, now, available, canAddExtra, canContinue, completed, flipped, frontLanguage, hasPrevious,
  mode, notice, planSyncPending, portion, finishedPortion, hasDailyRatings, scope, settings, directionNotSaved, getNextIntervalDays, nextDueDate, actions,
  frequency, canUndoPause,
} = useDailyStudy([...wordsById.keys()], {
  review: props.syncRatedWord,
  introduction: props.syncIntroducedWord,
  plan: props.syncStudySettings,
  preferences: props.syncWordPreferences,
  canStudy: props.canStudy,
  theme: () => currentTheme.value,
})
const card = computed(() => activeId.value ? wordsById.get(activeId.value) : undefined)
const canStartRetries = computed(() => available.value.retries.length > 0 && (mode.value !== 'retry' || !card.value))
const canOpenFreePractice = computed(() => mode.value !== 'retry' && !card.value && !canContinue.value && Boolean(currentTheme.value))
const retryLabel = computed(() => `Закрепить слова · ${available.value.retries.length}`)
const panel = useTemplateRef<HTMLElement>('study-panel')
const settingsDialog = useTemplateRef('study-settings')
const preferenceDialog = useTemplateRef('word-preference-dialog')
watch(activeId, () => preferenceDialog.value?.close())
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
    const target = panel.value?.querySelector<HTMLElement>(card.value ? '.card-flip' : '#study-summary-title')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  }
}

function withFocus<T extends unknown[]>(handler: (...args: T) => void, moveFocus = false) {
  return (...args: T) => act(() => handler(...args), moveFocus)
}

const controls = computed(() => {
  const current = actions.value
  const renderedPortion = portion.value
  return {
    ...current,
    selectMode: (selected: PrimaryPortion['mode']) => act(() => {
      if (mode.value !== 'retry' && (mode.value !== selected || !card.value)) current.start(selected)
    }),
    start: withFocus(current.start, true),
    returnToPlan: withFocus(() => {
      if (renderedPortion?.mode === 'retry' && portion.value === renderedPortion) current.finish()
    }, true),
    flip: withFocus(current.flip),
    rate: withFocus(current.rate, true),
    changeFrequency: withFocus(current.changeFrequency),
    previous: () => act(() => current.move(-1)),
    next: () => act(() => current.move(1)),
    shuffle: withFocus(current.shuffle),
    addExtra: withFocus(current.addExtra, true),
    finish: withFocus(current.finish, true),
  }
})
</script>

<template>
  <section class="study-area daily-study study-learning study-cards" aria-labelledby="page-title">
    <header class="study-cards-heading">
      <h1 id="page-title">План на сегодня</h1>
      <StudySettings
        v-if="profileStatus === 'ready'"
        :key="scope ?? undefined"
        ref="study-settings"
        :language="frontLanguage"
        :settings="settings"
        v-on="{ save: controls.saveSettings }"
      />
    </header>

    <nav v-if="currentTheme !== undefined" class="study-context-links" aria-label="Темы обучения">
      <Button v-if="currentTheme" as-child variant="secondary">
        <RouterLink :to="{ name: 'topic', params: { theme: currentTheme.key } }">
          <Folders :size="16" aria-hidden="true" />{{ currentTheme.name }}
        </RouterLink>
      </Button>
      <Button as-child variant="outline"><RouterLink :to="{ name: 'cards' }">Общий план</RouterLink></Button>
    </nav>
    <template v-if="profileStatus === 'loading'">
      <Alert>Загружаем прогресс</Alert>
      <Skeleton class="study-card-loading" />
    </template>
    <Alert v-else-if="profileStatus === 'error'" variant="error" role="alert">
      <span>Не удалось загрузить прогресс</span>
      <Button type="button" variant="outline" @click="retryStudyProfile">Повторить загрузку</Button>
    </Alert>
    <Alert v-else-if="currentTheme === null">Тема недоступна. Можно вернуться к общему плану.</Alert>
    <template v-else>
      <StudyPlanMetrics
        :completed="completed.size"
        :review-goal="available.goal"
        :new-count="available.newCount"
        :new-limit="settings.newLimit"
        :new-paused="available.newPaused"
        :due="available.due"
        :retries="available.retries.length"
      />
      <Alert v-if="directionNotSaved" variant="warning" role="status">
        Не удалось сохранить направление на устройстве. Оно действует до перезагрузки страницы.
      </Alert>
      <Alert v-if="planSyncPending || wordPreferenceSyncMessage || collectionSyncMessage" variant="warning">
        <CloudUpload :size="18" aria-hidden="true" />
        <div class="study-sync-status">
          <p v-if="planSyncPending">План сохранён на устройстве. Синхронизация ожидается.</p>
          <p v-if="wordPreferenceSyncMessage">{{ wordPreferenceSyncMessage }}</p>
          <p v-if="collectionSyncMessage">{{ collectionSyncMessage }}</p>
        </div>
      </Alert>
      <WordPreferenceDialog
        :key="scope ?? undefined"
        ref="word-preference-dialog"
        :word="card?.greek ?? ''"
        :frequency="frequency"
        :progress="activeProgress"
        :now="now"
        v-on="{ frequency: controls.changeFrequency }"
      />
      <div :key="scope ?? undefined" ref="study-panel" class="study-card-session">
        <StudyModeBar :portion="portion" v-on="{ select: controls.selectMode }" />
        <Alert v-if="notice" class="study-card-notice">
          <span>{{ notice }}</span>
          <Button v-if="canUndoPause" type="button" variant="outline" v-on="{ click: controls.undoPause }">Отменить</Button>
        </Alert>
        <template v-if="card">
          <div :key="card.greek" class="study-card-frame">
            <Flashcard
              :word="card"
              :front-language="frontLanguage"
              :flipped="flipped"
              v-on="{ flip: controls.flip }"
            />
            <Button
              type="button"
              class="card-word-options"
              variant="icon"
              size="icon"
              aria-haspopup="dialog"
              aria-label="Настройки слова"
              @click="preferenceDialog?.open($event.currentTarget)"
            ><Ellipsis :size="24" aria-hidden="true" /></Button>
          </div>
          <ReviewRatings
            v-if="flipped"
            :key="card.greek"
            :word-id="card.greek"
            :get-next-interval-days="getNextIntervalDays"
            v-on="{ rate: controls.rate }"
          />
          <div class="study-card-actions">
            <Button type="button" variant="ghost" aria-label="Предыдущее слово" :disabled="!hasPrevious" v-on="{ click: controls.previous }">
              <ArrowLeft :size="18" aria-hidden="true" /><span>Назад</span>
            </Button>
            <Button type="button" variant="icon" size="icon" aria-label="Перемешать оставшиеся карточки" v-on="{ click: controls.shuffle }">
              <Shuffle :size="20" aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" v-on="{ click: controls.next }">
              <span>Дальше</span><ArrowRight :size="18" aria-hidden="true" />
            </Button>
          </div>
        </template>
        <StudyPlanSummary
          v-else
          :available="available"
          :mode="mode"
          :next-review="nextReview"
          :completed="completed.size"
          :started="Boolean(portion)"
          :finished-portion="finishedPortion"
          :has-daily-ratings="hasDailyRatings"
          :scoped="Boolean(currentTheme)"
          :new-limit="settings.newLimit"
          :can-continue="canContinue"
          :can-add-extra="canAddExtra"
          v-on="{ start: controls.start, extra: controls.addExtra, finish: controls.finish, settings: settingsDialog?.openFrom }"
        />
        <div v-if="mode === 'retry' || canStartRetries || canOpenFreePractice" class="study-session-links">
          <Button
            v-if="mode === 'retry'"
            type="button"
            variant="secondary"
            v-on="{ click: controls.returnToPlan }"
          ><ArrowLeft :size="18" aria-hidden="true" />Вернуться к основному плану</Button>
          <Button
            v-if="canStartRetries"
            type="button"
            variant="secondary"
            v-on="{ click: () => controls.start('retry') }"
          ><RefreshCw :size="18" aria-hidden="true" />{{ retryLabel }}</Button>
          <Button v-if="canOpenFreePractice && currentTheme" as-child variant="outline">
            <RouterLink :to="{ name: 'topic-practice', params: { theme: currentTheme.key } }">Свободная практика</RouterLink>
          </Button>
        </div>
      </div>
      <WordExamples v-if="card" :examples="card.examples" :front-language="frontLanguage" :revealed="flipped" />
    </template>
  </section>
</template>

<style src="../styles/study-learning.css"></style>
<style src="../styles/study-cards.css"></style>
