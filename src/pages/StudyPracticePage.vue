<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import Flashcard from '../components/Flashcard.vue'
import WordExamples from '../components/WordExamples.vue'
import StudyModeToggle, { type StudyLanguage } from '../components/StudyModeToggle.vue'
import WordPreferenceDialog from '../components/study/WordPreferenceDialog.vue'
import { studyThemes } from '../composables/studyCollectionState'
import { planStorageScope } from '../composables/studyPlanState'
import { useSpacedRepetition } from '../composables/useSpacedRepetition'
import { setWordFrequency, wordPreferences } from '../composables/wordPreferenceState'
import { words } from '../data/words'
import { getBrowserStorage, readLocalValue, writeLocalValue } from '../lib/studyPlanStorage'
import { createPractice, practicePosition, practiceResult, ratePractice, repeatUnknown, restorePractice, shufflePractice,
  type PracticeRating, type PracticeState } from '../lib/studyPractice'
import { wordFrequency, type WordFrequency } from '../lib/wordPreferences'

const props = defineProps<{ canStudy: () => boolean; syncWordPreferences: () => void }>()
const route = useRoute()
const theme = computed(() => studyThemes.value.find(theme => theme.key === route.params.theme))
const vocabulary = new Map(words.map(word => [word.greek, word]))
const storageKey = computed(() => theme.value && planStorageScope.value + 'practice:' + theme.value.key)
const state = shallowRef<PracticeState | null>(null)
const includePaused = shallowRef(false)
const eligibleIds = computed(() => new Set(
  [...(theme.value?.ids ?? [])].filter(id => includePaused.value || wordFrequency(wordPreferences.value, id) !== 'paused'),
))
const flipped = shallowRef(false)
const firstLanguage = shallowRef<StudyLanguage>('greek')
const card = computed(() => vocabulary.get(state.value?.ids[state.value.position] ?? ''))
const result = computed(() => state.value && practiceResult(state.value))
const { progress, now } = useSpacedRepetition()
const wordDialog = useTemplateRef('practice-word-dialog')
const panel = useTemplateRef<HTMLElement>('practice-panel')
let loadedKey: string | undefined

function canAct() {
  return props.canStudy() && !!theme.value && !!loadedKey && loadedKey === storageKey.value
}
function setState(next: PracticeState, focus = false) {
  if (!canAct()) return
  state.value = next
  flipped.value = false
  writeLocalValue(getBrowserStorage(), loadedKey!, { practice: next, includePaused: includePaused.value })
  if (focus) void nextTick(() => panel.value?.querySelector<HTMLElement>(card.value ? '.card-flip' : '.practice-result-title')?.focus({ preventScroll: true }))
}
function start() {
  setState(createPractice(eligibleIds.value), true)
}
function flip() {
  if (canAct() && card.value && eligibleIds.value.has(card.value.greek)) flipped.value = !flipped.value
}
function move(step: number) {
  if (state.value) setState(practicePosition(state.value, state.value.position + step), true)
}
function rate(rating: PracticeRating) {
  if (state.value && flipped.value && card.value && eligibleIds.value.has(card.value.greek)) {
    setState(ratePractice(state.value, rating), true)
  }
}
function changeFrequency(value: WordFrequency) {
  if (canAct() && card.value && setWordFrequency(card.value.greek, value)) props.syncWordPreferences()
}

watch([props.canStudy, storageKey], ([ready, key]) => {
  loadedKey = ready ? key : undefined
  const saved = loadedKey ? readLocalValue(getBrowserStorage(), loadedKey) as { practice?: unknown; includePaused?: boolean } | null : null
  includePaused.value = saved?.includePaused === true
  state.value = restorePractice(saved?.practice, eligibleIds.value)
  flipped.value = false
  wordDialog.value?.close()
}, { immediate: true })
watch(eligibleIds, (ids) => {
  if (!state.value || state.value.ids.every(id => ids.has(id))) return
  const restored = restorePractice(state.value, ids)
  if (restored) setState(restored)
})
watch(firstLanguage, () => { flipped.value = false })
watch(card, () => wordDialog.value?.close())
</script>

<template>
  <section class="study-area daily-study practice-page" aria-labelledby="page-title">
    <nav class="study-topic-links">
      <RouterLink :to="theme ? { name: 'topic', params: { theme: theme.key } } : { name: 'topics' }">
        {{ theme ? '← ' + theme.name : '← Темы' }}
      </RouterLink>
    </nav>
    <h1 id="page-title">Свободная практика</h1>
    <p class="study-small-note">Оценки действуют только здесь. Расписание и дневной план сохраняются.</p>
    <div ref="practice-panel" class="study-panel">
      <p v-if="!canStudy()" role="status">Загружаем темы</p>
      <p v-else-if="!theme">Тема недоступна.</p>
      <p v-else-if="!theme.ids.size">В этой теме пока нет слов.</p>
      <template v-else-if="!state">
        <label class="practice-paused-option"><input v-model="includePaused" type="checkbox"> Включить исключённые слова</label>
        <button type="button" class="primary-action" :disabled="!eligibleIds.size" @click="start">Начать практику</button>
        <p v-if="!eligibleIds.size" class="study-small-note">Все слова этой темы исключены из повторения.</p>
      </template>
      <template v-else-if="card">
        <div class="practice-controls">
          <StudyModeToggle v-model="firstLanguage" />
          <button type="button" class="secondary-action" @click="setState(practicePosition(state, state.ids.length), true)">Завершить</button>
        </div>
        <div class="study-card-frame" :key="card.greek">
          <Flashcard :word="card" :flipped="flipped" :front-language="firstLanguage" @flip="flip" />
          <button type="button" class="word-menu-trigger card-word-menu" aria-label="Настройки слова" aria-haspopup="dialog"
            @click="wordDialog?.open($event.currentTarget)"><span aria-hidden="true">⋯</span></button>
        </div>
        <div v-if="flipped" class="practice-ratings" role="group" aria-label="Локальная оценка">
          <button type="button" class="rating-button rating-again" @click="rate('unknown')"><strong>Не знаю</strong></button>
          <button type="button" class="rating-button rating-easy" @click="rate('known')"><strong>Знаю</strong></button>
        </div>
        <div class="card-navigation">
          <button type="button" class="nav-button" :disabled="state.position === 0" @click="move(-1)">← Назад</button>
          <button type="button" class="nav-button shuffle-card" aria-label="Перемешать оставшиеся карточки"
            @click="setState(shufflePractice(state), true)"><span aria-hidden="true">⤨</span></button>
          <button type="button" class="nav-button nav-next" @click="move(1)">Дальше →</button>
        </div>
      </template>
      <template v-else>
        <h2 tabindex="-1" class="practice-result-title">Практика завершена</h2>
        <p>Просмотрено {{ result?.seen ?? 0 }} · Знаю {{ result?.known ?? 0 }} · Не знаю {{ result?.unknown ?? 0 }}</p>
        <label class="practice-paused-option"><input v-model="includePaused" type="checkbox"> Включить исключённые слова</label>
        <div class="theme-page-actions">
          <button v-if="result?.unknown" type="button" class="primary-action" @click="setState(repeatUnknown(state), true)">Повторить незнакомые</button>
          <button type="button" class="secondary-action" :disabled="!eligibleIds.size" @click="start">Начать заново</button>
        </div>
      </template>
    </div>
    <WordExamples v-if="card" :examples="card.examples" :front-language="firstLanguage" :revealed="flipped" />
    <WordPreferenceDialog ref="practice-word-dialog" :word="card?.greek ?? ''"
      :frequency="card ? wordFrequency(wordPreferences, card.greek) : 'normal'"
      :progress="card ? progress[card.greek] : undefined" :now="now" @frequency="changeFrequency" />
  </section>
</template>
