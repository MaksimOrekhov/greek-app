<script setup lang="ts">
import type { ReadingSessionResults } from '../../lib/trainers/readingComprehension/readingSession.ts'
import TrainerResultSummary from './TrainerResultSummary.vue'

defineProps<{ results: ReadingSessionResults }>()
defineEmits<{ restart: []; catalog: [] }>()
</script>

<template>
  <TrainerResultSummary
    :metrics="[
      { label: 'Прочитано текстов', value: `${results.textsRead} из ${results.totalTexts}` },
      { label: 'Правильные ответы', value: `${results.correctAnswers} из ${results.totalQuestions}` },
      { label: 'Ошибки', value: results.errors },
      { label: 'Точность', value: `${results.accuracyPercent}%` },
      { label: 'Завершено раундов', value: `${results.completedRounds} из ${results.totalRounds}` },
    ]"
    @restart="$emit('restart')"
    @catalog="$emit('catalog')"
  />
</template>
