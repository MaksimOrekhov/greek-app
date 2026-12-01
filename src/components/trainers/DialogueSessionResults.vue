<script setup lang="ts">
import type { DialogueSessionResults } from '../../lib/trainers/dialogue/dialogueSession.ts'
import TrainerResultSummary from './TrainerResultSummary.vue'

defineProps<{ results: DialogueSessionResults }>()
defineEmits<{ restart: []; catalog: [] }>()
</script>

<template>
  <TrainerResultSummary
    :metrics="[
      { label: 'Правильные ответы', value: `${results.correctAnswers} из ${results.totalQuestions}` },
      { label: 'Точность', value: `${results.accuracyPercent}%` },
      { label: 'Ошибки', value: results.errors },
      { label: 'Завершено раундов', value: `${results.completedRounds} из ${results.totalRounds}` },
    ]"
    @restart="$emit('restart')"
    @catalog="$emit('catalog')"
  />
</template>
