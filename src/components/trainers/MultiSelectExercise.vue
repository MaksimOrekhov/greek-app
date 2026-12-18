<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { ArrowRight, Square, SquareCheck } from '@lucide/vue'
import type { MultiSelectQuestion } from '../../data/trainers/multiSelectQuestions.ts'
import Button from '../ui/button/Button.vue'
import TrainerAnswerMark from './TrainerAnswerMark.vue'
import TrainerFeedback from './TrainerFeedback.vue'

const props = defineProps<{
  question: MultiSelectQuestion
  optionOrder: string[]
  selectedOptionIds: string[]
  checked: boolean
  isCorrect: boolean | null
  missedOptionIds: string[]
  incorrectOptionIds: string[]
  continueLabel: string
}>()

const emit = defineEmits<{
  toggleOption: [optionId: string]
  checkAnswer: []
  advance: []
}>()

const heading = useTemplateRef<HTMLHeadingElement>('heading')
const orderedOptions = computed(() => props.optionOrder
  .map(id => props.question.options.find(option => option.id === id))
  .filter(option => option !== undefined))
const partial = computed(() => props.checked && !props.isCorrect
  && props.selectedOptionIds.length > props.incorrectOptionIds.length)

function optionLabels(ids: string[]) {
  return orderedOptions.value.filter(option => ids.includes(option.id)).map(option => option.text).join(' · ')
}

function focusQuestion() {
  heading.value?.focus()
}

defineExpose({ focusQuestion })
</script>

<template>
  <section class="trainer-exercise multi-select-exercise" aria-labelledby="multi-select-prompt">
    <h2 id="multi-select-prompt" ref="heading" tabindex="-1">{{ question.prompt }}</h2>
    <p class="trainer-instruction">Выбери все подходящие варианты.</p>

    <div class="trainer-options option-list" role="group" aria-label="Варианты ответа">
      <Button
        v-for="option in orderedOptions" :key="option.id"
        class="trainer-option option-button" variant="outline" type="button"
        :class="{
          'is-selected': !checked && selectedOptionIds.includes(option.id),
          'is-correct': checked && selectedOptionIds.includes(option.id) && option.correct,
          'is-incorrect': checked && incorrectOptionIds.includes(option.id),
          'is-missed': checked && missedOptionIds.includes(option.id),
        }"
        :aria-pressed="selectedOptionIds.includes(option.id)"
        :disabled="checked"
        @click="emit('toggleOption', option.id)"
      >
        <span class="option-indicator">
          <component v-if="!checked" :is="selectedOptionIds.includes(option.id) ? SquareCheck : Square" :size="20" aria-hidden="true" />
          <TrainerAnswerMark v-else-if="missedOptionIds.includes(option.id)" state="missed" />
          <TrainerAnswerMark v-else-if="incorrectOptionIds.includes(option.id)" state="wrong" />
          <TrainerAnswerMark v-else-if="selectedOptionIds.includes(option.id)" state="correct" />
        </span>
        <span class="trainer-option-body">
          <span class="option-text" :lang="/\p{Script=Greek}/u.test(option.text) && !/\p{Script=Cyrillic}/u.test(option.text) ? 'el' : undefined">{{ option.text }}</span>
        </span>
      </Button>
    </div>

    <Button v-if="!checked" class="trainer-action" variant="primary" type="button"
      :disabled="selectedOptionIds.length === 0" @click="emit('checkAnswer')">Проверить</Button>
    <template v-else>
      <TrainerFeedback :tone="isCorrect ? 'success' : partial ? 'partial' : 'error'"
        :title="isCorrect ? 'Всё верно!' : partial ? 'Часть ответа верна' : 'Есть ошибка в выборе'">
        <p v-if="!isCorrect">Твой выбор — {{ optionLabels(selectedOptionIds) }}</p>
        <p v-if="!isCorrect">Верный набор — {{ optionLabels(question.options.filter(o => o.correct).map(o => o.id)) }}</p>
        <p v-if="missedOptionIds.length">
          Пропущено: <strong>{{ optionLabels(missedOptionIds) }}</strong>
        </p>
        <p v-if="incorrectOptionIds.length">
          Лишнее: {{ optionLabels(incorrectOptionIds) }}
        </p>
        <p>{{ question.explanation }}</p>
      </TrainerFeedback>
      <Button class="trainer-action" variant="primary" type="button" @click="emit('advance')">
        {{ continueLabel }} <ArrowRight :size="16" aria-hidden="true" />
      </Button>
    </template>
  </section>
</template>

<style scoped>
.option-indicator { display: grid; place-items: center; flex: 0 0 20px; height: 20px; }
</style>
