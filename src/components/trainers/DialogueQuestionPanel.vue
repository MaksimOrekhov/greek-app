<script setup lang="ts">
import { draftControls } from '../../composables/useTrainerDraft.ts'
import { computed, inject, shallowRef, useTemplateRef } from 'vue'
import { ArrowRight } from '@lucide/vue'
import CollapsiblePanel from '../ui/CollapsiblePanel.vue'
import Button from '../ui/button/Button.vue'
import TrainerAnswerMark from './TrainerAnswerMark.vue'
import TrainerFeedback from './TrainerFeedback.vue'
import { dialogueQuestionCorrectOption, type DialogueQuestionState } from '../../lib/trainers/dialogue/dialogueSession.ts'

const expanded = inject(draftControls, null)?.expanded ?? shallowRef(false)
const props = defineProps<{
  questionState: DialogueQuestionState
  continueLabel: string
}>()

const emit = defineEmits<{
  select: [optionId: string]
  check: []
  advance: [checkedQuestion: DialogueQuestionState]
}>()

const questionHeading = useTemplateRef<HTMLHeadingElement>('questionHeading')
const correctOption = computed(() => dialogueQuestionCorrectOption(props.questionState.question))
const orderedOptions = computed(() => props.questionState.optionOrder.map(
  (id) => props.questionState.question.options.find((option) => option.id === id),
).filter((option) => option !== undefined))

const selectedOption = computed(() => orderedOptions.value.find(option => option.id === props.questionState.selectedOptionId))

function focusQuestion(): void {
  questionHeading.value?.focus()
}

defineExpose({ focusQuestion })
</script>

<template>
  <section class="trainer-exercise dialogue-question" :aria-labelledby="`dialogue-question-${questionState.question.id}`">
    <h2 :id="`dialogue-question-${questionState.question.id}`" ref="questionHeading" class="dialogue-prompt-title" tabindex="-1">
      Продолжи разговор: {{ questionState.question.replySpeaker }}
    </h2>
    <div class="dialogue-transcript" aria-label="Диалог на греческом">
      <p v-for="(line, index) in questionState.question.context" :key="`${index}-${line.speaker}`" class="dialogue-line"
        :class="{ 'dialogue-reply': line.speaker === questionState.question.replySpeaker }">
        <span class="dialogue-speaker">{{ line.speaker }}</span>
        <span class="dialogue-greek" lang="el">{{ line.greek }}</span>
        <span v-if="questionState.checked" class="dialogue-russian" lang="ru">{{ line.translation }}</span>
      </p>
      <p v-if="questionState.checked && correctOption" class="dialogue-line dialogue-reply dialogue-answer-line">
        <span class="dialogue-speaker">{{ questionState.question.replySpeaker }}</span>
        <span class="dialogue-greek" lang="el">{{ correctOption.greek }}</span>
        <span class="dialogue-russian" lang="ru">{{ correctOption.translation }}</span>
      </p>
    </div>

    <fieldset class="dialogue-answer-group" :disabled="questionState.checked">
      <legend>Выбери подходящую реплику</legend>
      <div class="trainer-options dialogue-option-list">
        <Button
          v-for="option in orderedOptions"
          :key="option.id"
          type="button"
          class="trainer-option dialogue-option" variant="outline"
          :class="{
            'is-selected': questionState.selectedOptionId === option.id && !questionState.checked,
            'is-correct': questionState.checked && option.id === questionState.question.correctOptionId,
            'is-incorrect': questionState.checked && questionState.selectedOptionId === option.id && !questionState.isCorrect,
          }"
          :aria-pressed="questionState.selectedOptionId === option.id"
          @click="emit('select', option.id)"
        >
          <span class="trainer-option-body">
            <span class="dialogue-option-greek" lang="el">{{ option.greek }}</span>
            <TrainerAnswerMark v-if="questionState.checked && option.id === questionState.question.correctOptionId" state="correct" />
            <TrainerAnswerMark v-else-if="questionState.checked && questionState.selectedOptionId === option.id" state="wrong" />
            <TrainerAnswerMark v-else-if="questionState.selectedOptionId === option.id" state="selected" />
          </span>
        </Button>
      </div>
    </fieldset>

    <TrainerFeedback v-if="questionState.checked" class="dialogue-feedback" :tone="questionState.isCorrect ? 'success' : 'error'"
      :title="questionState.isCorrect ? 'Правильно!' : 'Ответ не подходит'">
      <template v-if="!questionState.isCorrect && correctOption">
        <p v-if="selectedOption">Твой ответ — <span lang="el">{{ selectedOption.greek }}</span></p>
        <p>Верная реплика — <strong lang="el">{{ correctOption.greek }}</strong> — {{ correctOption.translation }}</p>
        <p>{{ selectedOption?.explanation }}</p>
      </template>
      <p class="dialogue-explanation">{{ questionState.question.explanation }}</p>
    </TrainerFeedback>

    <CollapsiblePanel v-if="questionState.checked" v-model:open="expanded" :unmount-on-hide="false">
      <template #heading>Переводы и разбор вариантов</template>
      <ul class="dialogue-translations" aria-label="Переводы и разбор всех вариантов">
        <li v-for="option in orderedOptions" :key="option.id">
          <span lang="el">{{ option.greek }}</span> — {{ option.translation }}
          <span class="dialogue-russian">{{ option.explanation }}</span>
        </li>
      </ul>
    </CollapsiblePanel>

    <Button v-if="!questionState.checked" class="trainer-action" variant="primary" type="button" :disabled="!questionState.selectedOptionId" @click="emit('check')">
      Проверить
    </Button>
    <Button v-else class="trainer-action" variant="primary" type="button" @click="emit('advance', questionState)">
      {{ continueLabel }} <ArrowRight :size="16" aria-hidden="true" />
    </Button>
  </section>
</template>

<style scoped>
.dialogue-transcript { display: grid; gap: var(--ui-space-3); }
.dialogue-line { display: grid; gap: var(--ui-space-1); }
.dialogue-reply { margin-inline-start: var(--ui-space-4); }
.dialogue-reply .dialogue-speaker { color: var(--muted-foreground); }
@media (min-width: 700px) {
  .dialogue-line { grid-template-columns: minmax(0, 1fr) minmax(0, 3fr); column-gap: var(--ui-space-3); }
  .dialogue-reply { margin-inline-start: 0; }
  .dialogue-speaker { text-align: end; padding-top: .25em; }
  .dialogue-russian { grid-column: 2; }
}
.dialogue-speaker { color: var(--primary-hover); font-size: .9375rem; font-weight: 750; }
.dialogue-greek { font-size: 1.25rem; }
.dialogue-russian { color: var(--muted-foreground); font-size: .9375rem; }
.dialogue-answer-line .dialogue-greek { color: var(--success); font-weight: 650; }
.dialogue-answer-group { min-width: 0; margin: 0; padding: 0; border: 0; }
.dialogue-answer-group legend { margin-bottom: var(--ui-space-2); font-weight: 650; }
.dialogue-option-greek { font-size: 1.0625rem; }
.dialogue-translations { display: grid; gap: var(--ui-space-2); padding-inline-start: 1.25em; margin: 0; }
.dialogue-translations .dialogue-russian { display: block; }
</style>
