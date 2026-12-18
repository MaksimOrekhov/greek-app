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
      { label: 'Завершено раундов', value: `${results.completedRounds} из ${results.totalRounds}` },
    ]"
    @restart="$emit('restart')"
    @catalog="$emit('catalog')"
  />
</template>
