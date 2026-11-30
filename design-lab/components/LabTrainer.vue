<script setup lang="ts">
import { ArrowRight, Check, ChevronRight, CircleAlert, Puzzle, RotateCcw } from '@lucide/vue'
import { computed, shallowRef } from 'vue'
import { Button } from '@/components/ui/button'
import Progress from '@/components/ui/Progress.vue'
import { trainerQuestions } from '../content'

const position = shallowRef(0)
const selected = shallowRef('')
const checked = shallowRef(false)
const correctCount = shallowRef(0)
const question = computed(() => trainerQuestions.at(position.value))
const correct = computed(() => selected.value === question.value?.correctOptionId)

function check() {
  if (!selected.value || checked.value) return
  checked.value = true
  if (correct.value) correctCount.value++
}

function advance() {
  position.value++
  selected.value = ''
  checked.value = false
}

function restart() {
  position.value = 0
  selected.value = ''
  checked.value = false
  correctCount.value = 0
}
</script>

<template>
  <section class="trainer-screen" aria-labelledby="trainer-title">
    <header class="screen-heading">
      <div>
        <p class="screen-topic"><Puzzle :size="17" aria-hidden="true" />Тренажёр</p>
        <h1 id="trainer-title">Заполни пропуск</h1>
      </div>
    </header>
    <div v-if="question" class="trainer-layout">
      <div class="trainer-prompt">
        <div class="trainer-progress">
          <span>Задание {{ position + 1 }} из {{ trainerQuestions.length }}</span>
          <Progress :value="position + 1" :max="trainerQuestions.length" label="Позиция в тренажёре" />
        </div>
        <p class="trainer-instruction">{{ question.instruction }}</p>
        <p class="trainer-sentence" lang="el">{{ question.sentenceBefore }}<span class="trainer-gap">{{ question.options.find(option => option.id === selected)?.text ?? '…' }}</span>{{ question.sentenceAfter }}</p>
        <p class="trainer-hint">{{ question.hint }}</p>
      </div>

      <div class="trainer-interaction">
        <div class="trainer-options" role="group" aria-label="Варианты ответа">
          <Button
            v-for="option in question.options"
            :key="option.id"
            type="button"
            variant="outline"
            :aria-pressed="selected === option.id"
            :data-result="checked && option.id === question.correctOptionId ? 'correct' : checked && selected === option.id ? 'incorrect' : undefined"
            :disabled="checked"
            @click="selected = option.id"
          >
            <span lang="el">{{ option.text }}</span>
            <Check v-if="checked && option.id === question.correctOptionId" :size="18" aria-hidden="true" />
            <CircleAlert v-else-if="checked && selected === option.id" :size="18" aria-hidden="true" />
            <ChevronRight v-else :size="18" aria-hidden="true" />
          </Button>
        </div>
        <div v-if="checked" class="trainer-feedback" :data-result="correct ? 'correct' : 'incorrect'" role="status">
          <strong>{{ correct ? 'Верно' : 'Есть ошибка' }}</strong>
          <p>{{ question.explanation }}</p>
        </div>
        <Button v-if="checked" class="trainer-check" type="button" @click="advance">Дальше<ArrowRight :size="18" aria-hidden="true" /></Button>
        <Button v-else class="trainer-check" type="button" :disabled="!selected" @click="check">Проверить</Button>
      </div>
    </div>
    <div v-else class="trainer-complete">
      <h2>Результат</h2>
      <p>Верных ответов: {{ correctCount }} из {{ trainerQuestions.length }}</p>
      <Button type="button" @click="restart"><RotateCcw :size="17" aria-hidden="true" />Начать заново</Button>
    </div>
  </section>
</template>
