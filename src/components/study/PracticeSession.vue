<script setup lang="ts">
import { ArrowLeft, ArrowRight, Check, Ellipsis, Settings2, Shuffle } from '@lucide/vue'
import { computed, shallowRef, useTemplateRef } from 'vue'
import type { useStudyPractice } from '../../composables/useStudyPractice'
import type { WordCard } from '../../data/words'
import type { PracticeState } from '../../lib/studyPractice'
import type { WordProgress } from '../../lib/studyRules'
import type { WordFrequency } from '../../lib/wordPreferences'
import Flashcard from '../Flashcard.vue'
import StudyModeToggle, { type StudyLanguage } from '../StudyModeToggle.vue'
import WordExamples from '../WordExamples.vue'
import Progress from '../ui/Progress.vue'
import ResponsiveDialog from '../ui/ResponsiveDialog.vue'
import { Button } from '../ui/button'
import WordPreferenceDialog from './WordPreferenceDialog.vue'

const props = defineProps<{
  card: WordCard
  state: PracticeState
  language: StudyLanguage
  flipped: boolean
  frequency: WordFrequency
  progress?: WordProgress
  now: number
  actions: ReturnType<typeof useStudyPractice>['actions']['value']
}>()

const settingsOpen = shallowRef(false)
const wordDialog = useTemplateRef('word-dialog')
const position = computed(() => `Карточка ${props.state.position + 1} из ${props.state.ids.length}`)
const controls = computed(() => {
  const { move, rate } = props.actions
  return {
    previous: () => move(-1),
    next: () => move(1),
    unknown: () => rate('unknown'),
    known: () => rate('known'),
  }
})
</script>

<template>
  <div class="study-card-session">
    <div class="practice-toolbar">
      <div class="practice-progress">
        <p>{{ position }}</p>
        <Progress :value="state.position + 1" :max="state.ids.length" label="Позиция в порции" :aria-valuetext="position" />
      </div>
      <ResponsiveDialog v-model:open="settingsOpen" title="Настройки практики">
        <template #trigger>
          <Button type="button" variant="icon" size="icon" aria-label="Настройки практики">
            <Settings2 :size="20" aria-hidden="true" />
          </Button>
        </template>
        <StudyModeToggle :model-value="language" v-on="{ 'update:modelValue': actions.setLanguage }" />
      </ResponsiveDialog>
    </div>

    <div class="study-card-frame">
      <Flashcard :word="card" :front-language="language" :flipped="flipped" v-on="{ flip: actions.flip }" />
      <Button type="button" class="card-word-options" variant="icon" size="icon" aria-haspopup="dialog"
        aria-label="Настройки слова" @click="wordDialog?.open($event.currentTarget)">
        <Ellipsis :size="24" aria-hidden="true" />
      </Button>
    </div>
    <WordPreferenceDialog ref="word-dialog" :word="card.greek" :frequency="frequency" :progress="progress"
      :now="now" practice v-on="{ frequency: actions.changeFrequency }" />

    <div v-if="flipped" class="practice-ratings" role="group" aria-label="Локальная оценка">
      <Button type="button" variant="outline" v-on="{ click: controls.unknown }">Не знаю</Button>
      <Button type="button" v-on="{ click: controls.known }">Знаю<Check :size="18" aria-hidden="true" /></Button>
    </div>

    <div class="study-card-actions practice-navigation">
      <Button type="button" variant="ghost" :disabled="state.position === 0" v-on="{ click: controls.previous }">
        <ArrowLeft :size="18" aria-hidden="true" /><span>Назад</span>
      </Button>
      <Button type="button" variant="icon" size="icon" aria-label="Перемешать оставшиеся карточки"
        :disabled="state.position + 1 >= state.ids.length" v-on="{ click: actions.shuffle }">
        <Shuffle :size="20" aria-hidden="true" />
      </Button>
      <Button type="button" variant="ghost" v-on="{ click: controls.next }">
        <span>Дальше</span><ArrowRight :size="18" aria-hidden="true" />
      </Button>
    </div>
  </div>

  <WordExamples :examples="card.examples" :front-language="language" :revealed="flipped" />

  <Button type="button" variant="outline" class="practice-finish" v-on="{ click: actions.finish }">
    Завершить практику
  </Button>
</template>
