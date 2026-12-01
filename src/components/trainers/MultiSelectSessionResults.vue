<script setup lang="ts">
import type { MultiSelectSessionResults as Results } from '../../lib/trainers/multiSelectSession.ts'
import TrainerResultSummary from './TrainerResultSummary.vue'

defineProps<{ results: Results }>()
defineEmits<{ restart: []; catalog: [] }>()
</script>

<template>
  <TrainerResultSummary
    :metrics="[
      { label: 'Правильных заданий', value: `${results.correctAnswers} из ${results.totalQuestions}` },
      { label: 'Заданий с ошибками', value: results.questionsWithErrors },
      { label: 'Пропущено правильных вариантов', value: results.missedCorrectOptions },
      { label: 'Выбрано неправильных вариантов', value: results.incorrectlySelectedOptions },
      { label: 'Завершено раундов', value: `${results.completedRounds} из ${results.totalRounds}` },
    ]"
    @restart="$emit('restart')"
    @catalog="$emit('catalog')"
  />
</template>
