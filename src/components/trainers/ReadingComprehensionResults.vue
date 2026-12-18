<script setup lang="ts">
import type { ReadingSessionResults } from '../../lib/trainers/readingComprehension/readingSession.ts'
import TrainerResultSummary from './TrainerResultSummary.vue'

defineProps<{ results: ReadingSessionResults }>()
defineEmits<{ restart: []; catalog: [] }>()
</script>

<template>
  <TrainerResultSummary
    :metrics="[
      { label: 'Правильные ответы', value: `${results.correctAnswers} из ${results.totalQuestions}` },
      { label: 'Прочитано текстов', value: results.textsRead },
    ]"
    @restart="$emit('restart')"
    @catalog="$emit('catalog')"
  />
</template>
