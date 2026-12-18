<script setup lang="ts">
import { draftControls } from '../../composables/useTrainerDraft.ts'
import { computed, inject, shallowRef, useTemplateRef } from 'vue'
import { ArrowRight, ArrowUp } from '@lucide/vue'
import Badge from '../ui/Badge.vue'
import CollapsiblePanel from '../ui/CollapsiblePanel.vue'
import Button from '../ui/button/Button.vue'
import TrainerAnswerMark from './TrainerAnswerMark.vue'
import TrainerFeedback from './TrainerFeedback.vue'
import { readingGenreLabels } from '../../data/trainers/readingTexts.ts'
import type { ReadingQuestionState, ReadingRound } from '../../lib/trainers/readingComprehension/readingSession.ts'
import { readingCorrectOption } from '../../lib/trainers/readingComprehension/readingSession.ts'

const controls = inject(draftControls, null)
const expanded = controls?.expanded ?? shallowRef(false)
const props = defineProps<{ round: ReadingRound; totalRounds: number }>()

const emit = defineEmits<{
  select: [questionId: string, optionId: string]
  check: []
  advance: [checkedRound: ReadingRound]
}>()

const textHeading = useTemplateRef<HTMLHeadingElement>('textHeading')
const paragraphs = computed(() => props.round.text.greek.split(/\n\s*\n/))
const translationParagraphs = computed(() => props.round.text.translationRu.split(/\n\s*\n/))
const allSelected = computed(() => props.round.questions.every((item) => item.selectedOptionId !== null))
const correctCount = computed(() => props.round.questions.filter((item) => item.isCorrect).length)
const continueLabel = computed(() => controls?.reviewLabel.value
  || (props.round.number === props.totalRounds ? 'Показать результаты' : 'Следующий текст'))

function orderedOptions(item: ReadingQuestionState) {
  return item.optionOrder.map((id) => item.question.options.find((option) => option.id === id))
    .filter((option) => option !== undefined)
}

function selectedOption(item: ReadingQuestionState) {
  return item.question.options.find((option) => option.id === item.selectedOptionId)
}

function correctOption(item: ReadingQuestionState) {
  return readingCorrectOption(item.question)
}

function focusTextHeading(): void {
  textHeading.value?.focus()
}

defineExpose({ focusTextHeading })
</script>

<template>
  <section class="trainer-exercise reading-exercise" aria-label="Тренажёр «Прочитай и пойми»">
    <div class="reading-passage">
      <div class="reading-heading">
        <h2 ref="textHeading" class="reading-title" tabindex="-1">Прочитай текст</h2>
        <Badge>{{ round.text.level }} · {{ readingGenreLabels[round.text.genreId] }}</Badge>
      </div>
      <p v-if="round.text.contextNoteRu" class="reading-context-note">{{ round.text.contextNoteRu }}</p>

      <article class="reading-source" lang="el" aria-label="Текст на греческом языке">
        <p v-for="(paragraph, index) in paragraphs" :key="index">{{ paragraph }}</p>
      </article>
    </div>

    <div class="reading-question-list">
      <fieldset v-for="item in round.questions" :key="item.question.id" class="reading-question" :disabled="round.checked">
        <legend>{{ item.question.promptRu }}</legend>
        <div class="trainer-options reading-option-list">
          <Button
            v-for="option in orderedOptions(item)"
            :key="option.id"
            type="button"
            class="trainer-option reading-option" variant="outline"
            :class="{
              'is-selected': item.selectedOptionId === option.id && !round.checked,
              'is-correct': round.checked && option.id === item.question.correctOptionId,
              'is-incorrect': round.checked && item.selectedOptionId === option.id && !item.isCorrect,
            }"
            :aria-pressed="item.selectedOptionId === option.id"
            @click="emit('select', item.question.id, option.id)"
          >
            <span class="trainer-option-body">
              <span class="reading-option-copy" lang="ru">{{ option.textRu }}</span>
              <TrainerAnswerMark v-if="round.checked && option.id === item.question.correctOptionId" state="correct" />
              <TrainerAnswerMark v-else-if="round.checked && item.selectedOptionId === option.id" state="wrong" />
              <TrainerAnswerMark v-else-if="item.selectedOptionId === option.id" state="selected" />
            </span>
          </Button>
        </div>
      </fieldset>
    </div>

    <TrainerFeedback v-if="round.checked" class="reading-feedback"
      :tone="correctCount === round.questions.length ? 'success' : correctCount > 0 ? 'partial' : 'error'"
      :title="round.questions.length === 1 ? (correctCount ? 'Верно!' : 'Пока неверно') : `В этом тексте верно ${correctCount} из ${round.questions.length} ответов`">
      <article v-for="item in round.questions" :key="item.question.id" class="reading-question-feedback">
        <h4>{{ item.question.promptRu }}</h4>
        <p class="reading-answer-status">{{ item.isCorrect ? 'Твой ответ верный.' : `Твой ответ: ${selectedOption(item)?.textRu ?? ''}` }}</p>
        <p v-if="!item.isCorrect && correctOption(item)" class="reading-correct-answer">Правильный ответ: {{ correctOption(item)?.textRu }}</p>
        <p v-if="!item.isCorrect">{{ selectedOption(item)?.feedbackRu }}</p>
        <p>{{ item.question.explanationRu }}</p>
        <p class="reading-evidence"><span>В тексте:</span> <q v-for="evidence in item.question.evidenceEl" :key="evidence" lang="el">{{ evidence }}</q></p>
      </article>
    </TrainerFeedback>
    <template v-if="round.checked">
      <Button class="reading-return" variant="ghost" type="button" @click="focusTextHeading">
        <ArrowUp :size="16" aria-hidden="true" /> К тексту
      </Button>
      <CollapsiblePanel v-model:open="expanded" :unmount-on-hide="false">
        <template #heading>Перевод и разбор вариантов</template>
        <div class="reading-translation" lang="ru">
          <h4>Перевод текста</h4>
          <p v-for="(paragraph, index) in translationParagraphs" :key="index">{{ paragraph }}</p>
        </div>
        <article v-for="item in round.questions" :key="item.question.id" class="reading-review">
          <h4>{{ item.question.promptRu }}</h4>
          <p v-for="option in orderedOptions(item)" :key="option.id">
            <strong>{{ option.textRu }}</strong> <span class="reading-option-feedback">{{ option.feedbackRu }}</span>
          </p>
        </article>
      </CollapsiblePanel>
    </template>

    <Button v-if="!round.checked" class="trainer-action" variant="primary" type="button" :disabled="!allSelected" @click="emit('check')">
      {{ round.questions.length === 1 ? 'Проверить ответ' : 'Проверить ответы' }}
    </Button>
    <Button v-else class="trainer-action" variant="primary" type="button" @click="emit('advance', round)">
      {{ continueLabel }} <ArrowRight :size="16" aria-hidden="true" />
    </Button>
  </section>
</template>

<style scoped>
.reading-passage, .reading-review { display: grid; align-content: start; gap: var(--ui-space-2); }
.reading-review { margin-top: var(--ui-space-4); }
.reading-return { justify-self: start; }
@media (min-width: 1024px) {
  :global(.study-area.trainer-active:has(.reading-exercise)) { width: min(100% - 48px, 1080px); }
  .reading-exercise { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; column-gap: var(--ui-space-6); }
  .reading-exercise > :nth-child(n + 3) { grid-column: 1 / -1; }
  .reading-feedback { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .reading-feedback :deep(h3) { grid-column: 1 / -1; }
}
.reading-heading { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ui-space-1) var(--ui-space-3); }
.reading-context-note { color: var(--muted-foreground); font-size: .9375rem; }
.reading-source { max-width: 60ch; font-size: 1.125rem; line-height: 1.7; }
.reading-source p + p { margin-top: .8em; }
.reading-question-list { display: grid; gap: var(--ui-space-4); }
.reading-question { min-width: 0; margin: 0; padding: 0; border: 0; }
.reading-question legend { max-width: 100%; margin-bottom: var(--ui-space-2); font-weight: 700; }
.reading-option-feedback { color: var(--foreground); font-size: .9375rem; font-weight: 400; }
.reading-question-feedback, .reading-translation { display: grid; gap: var(--ui-space-2); border-top: 1px solid var(--control-border); padding-top: var(--ui-space-2); }
.reading-evidence q { font-weight: 650; }
.reading-evidence q + q { margin-inline-start: .25em; }
</style>
