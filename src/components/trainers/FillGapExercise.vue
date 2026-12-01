<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { ArrowRight } from '@lucide/vue'
import { completeFillGapSentence, type FillGapQuestion } from '../../data/trainers/fillGapQuestions.ts'
import Button from '../ui/button/Button.vue'
import TrainerAnswerMark from './TrainerAnswerMark.vue'
import TrainerFeedback from './TrainerFeedback.vue'

const props = defineProps<{
  question: FillGapQuestion
  optionOrder: string[]
  selectedOptionId: string | null
  checked: boolean
  isCorrect: boolean | null
  continueLabel: string
}>()

const emit = defineEmits<{
  selectOption: [optionId: string]
  checkAnswer: []
  advance: []
}>()

const orderedOptions = computed(() => props.optionOrder
  .map(id => props.question.options.find(option => option.id === id))
  .filter(option => option !== undefined))
const selectedOption = computed(() => props.question.options.find(option => option.id === props.selectedOptionId))
const completedSentence = computed(() => completeFillGapSentence(props.question))
const questionHeading = useTemplateRef<HTMLElement>('questionHeading')

function focusQuestion(): void {
  questionHeading.value?.focus()
}

defineExpose({ focusQuestion })
</script>

<template>
  <section class="trainer-exercise fill-gap-exercise" aria-labelledby="fill-gap-instruction">
    <h2 id="fill-gap-instruction" ref="questionHeading" class="trainer-instruction" tabindex="-1">{{ question.instruction }}</h2>
    <p class="fill-gap-hint" lang="ru">{{ question.hint }}</p>

    <p class="sentence-line" lang="el"><span>{{ question.sentenceBefore }}</span><span
        class="sentence-gap"
        :class="{ 'is-empty': !selectedOption, 'is-right': checked && isCorrect, 'is-wrong': checked && !isCorrect }"
      ><template v-if="selectedOption">{{ selectedOption.text }}</template><template v-else><span aria-hidden="true">…</span><span class="visually-hidden" lang="ru">пропуск</span></template></span><span>{{ question.sentenceAfter }}</span></p>

    <div class="trainer-options gap-option-list" role="group" aria-label="Варианты для пропуска">
      <Button
        v-for="option in orderedOptions" :key="option.id"
        class="trainer-option gap-option" variant="outline" type="button"
        :class="{
          'is-selected': !checked && selectedOptionId === option.id,
          'is-correct': checked && option.id === question.correctOptionId,
          'is-incorrect': checked && selectedOptionId === option.id && option.id !== question.correctOptionId,
        }"
        :aria-pressed="selectedOptionId === option.id"
        :disabled="checked"
        @click="emit('selectOption', option.id)"
      >
        <span class="trainer-option-body">
          <span lang="el">{{ option.text }}</span>
          <TrainerAnswerMark v-if="checked && option.id === question.correctOptionId" state="correct" />
          <TrainerAnswerMark v-else-if="checked && selectedOptionId === option.id" state="wrong" />
          <TrainerAnswerMark v-else-if="selectedOptionId === option.id" state="selected" />
        </span>
      </Button>
    </div>

    <Button v-if="!checked" class="trainer-action" variant="primary" type="button"
      :disabled="!selectedOptionId" @click="emit('checkAnswer')">Проверить</Button>
    <template v-else>
      <TrainerFeedback :tone="isCorrect ? 'success' : 'error'" :title="isCorrect ? 'Верно!' : 'Пока неверно'">
        <p v-if="!isCorrect" class="correct-sentence">Правильная фраза: <strong lang="el">{{ completedSentence }}</strong></p>
        <p>{{ question.explanation }}</p>
      </TrainerFeedback>
      <Button class="trainer-action" variant="primary" type="button" @click="emit('advance')">
        {{ continueLabel }} <ArrowRight :size="16" aria-hidden="true" />
      </Button>
    </template>
  </section>
</template>

<style scoped>
.fill-gap-exercise .trainer-instruction { font-size: .9375rem; }
.fill-gap-hint { font-size: 1.125rem; }
.sentence-line {
  padding: var(--ui-space-3);
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-control);
  background: var(--muted);
  font-size: clamp(1.375rem, 3.8vw, 1.625rem);
  font-weight: 650;
  white-space: pre-wrap;
  text-wrap: balance;
}
.sentence-gap { text-decoration: underline; text-underline-offset: .15em; color: var(--primary-hover); }
.sentence-gap.is-empty { display: inline-block; min-width: 1.8em; text-align: center; }
.sentence-gap.is-right { color: var(--success); }
.sentence-gap.is-wrong { color: var(--destructive); }
.correct-sentence strong { font-size: 1.0625rem; }
</style>
