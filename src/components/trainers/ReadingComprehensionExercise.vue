<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { ArrowRight } from '@lucide/vue'
import Badge from '../ui/Badge.vue'
import Button from '../ui/button/Button.vue'
import TrainerAnswerMark from './TrainerAnswerMark.vue'
import TrainerFeedback from './TrainerFeedback.vue'
import { readingGenreLabels } from '../../data/trainers/readingTexts.ts'
import type { ReadingQuestionState, ReadingRound } from '../../lib/trainers/readingComprehension/readingSession.ts'
import { readingCorrectOption } from '../../lib/trainers/readingComprehension/readingSession.ts'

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
const continueLabel = computed(() => props.round.number === props.totalRounds ? 'Показать результаты' : 'Следующий текст')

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
    <div class="reading-heading">
      <h2 ref="textHeading" class="reading-title" tabindex="-1">Прочитай текст</h2>
      <Badge>{{ round.text.level }} · {{ readingGenreLabels[round.text.genreId] }}</Badge>
    </div>
    <p v-if="round.text.contextNoteRu" class="reading-context-note">{{ round.text.contextNoteRu }}</p>

    <article class="reading-source" lang="el" aria-label="Текст на греческом языке">
      <p v-for="(paragraph, index) in paragraphs" :key="index">{{ paragraph }}</p>
    </article>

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
              <span v-if="round.checked" class="reading-option-feedback">{{ option.feedbackRu }}</span>
            </span>
          </Button>
        </div>
      </fieldset>
    </div>

    <TrainerFeedback v-if="round.checked" class="reading-feedback"
      :tone="correctCount === round.questions.length ? 'success' : correctCount > 0 ? 'partial' : 'error'"
      :title="`В этом тексте верно ${correctCount} из ${round.questions.length} ответов`">
      <template #action>
        <Button class="trainer-feedback-continue" type="button" @click="emit('advance', round)">
          {{ continueLabel }} <ArrowRight :size="16" aria-hidden="true" />
        </Button>
      </template>
      <article v-for="item in round.questions" :key="item.question.id" class="reading-question-feedback">
        <h4>{{ item.question.promptRu }}</h4>
        <p class="reading-answer-status">{{ item.isCorrect ? 'Твой ответ верный.' : `Твой ответ: ${selectedOption(item)?.textRu ?? ''}` }}</p>
        <p v-if="!item.isCorrect && correctOption(item)" class="reading-correct-answer">Правильный ответ: {{ correctOption(item)?.textRu }}</p>
        <p>{{ item.question.explanationRu }}</p>
        <p class="reading-evidence"><span>В тексте:</span> <q v-for="evidence in item.question.evidenceEl" :key="evidence" lang="el">{{ evidence }}</q></p>
      </article>
      <div class="reading-translation" lang="ru">
        <h4>Перевод текста</h4>
        <p v-for="(paragraph, index) in translationParagraphs" :key="index">{{ paragraph }}</p>
      </div>
    </TrainerFeedback>

    <Button v-if="!round.checked" class="trainer-action" variant="primary" type="button" :disabled="!allSelected" @click="emit('check')">
      Проверить ответы
    </Button>
    <Button v-else class="trainer-action" variant="primary" type="button" @click="emit('advance', round)">
      {{ continueLabel }} <ArrowRight :size="16" aria-hidden="true" />
    </Button>
  </section>
</template>

<style scoped>
.reading-heading { display: flex; flex-wrap: wrap; align-items: center; gap: var(--ui-space-1) var(--ui-space-3); }
.reading-context-note { color: var(--muted-foreground); font-size: .9375rem; }
.reading-source { padding: clamp(12px, 3vw, 24px); background: var(--muted); border-radius: var(--ui-radius-control); font-size: 1.125rem; line-height: 1.7; }
.reading-source p + p { margin-top: .8em; }
.reading-question-list { display: grid; gap: var(--ui-space-4); }
.reading-question { min-width: 0; margin: 0; padding: 0; border: 0; }
.reading-question legend { max-width: 100%; margin-bottom: var(--ui-space-2); font-weight: 700; }
.reading-option-feedback { color: var(--foreground); font-size: .9375rem; font-weight: 400; }
.reading-question-feedback, .reading-translation { display: grid; gap: var(--ui-space-2); border-top: 1px solid var(--control-border); padding-top: var(--ui-space-2); }
.reading-evidence q { font-weight: 650; }
.reading-evidence q + q { margin-inline-start: .25em; }
</style>
