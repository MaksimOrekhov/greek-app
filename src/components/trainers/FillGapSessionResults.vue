<script setup lang="ts">
import type { FillGapSessionResults as Results } from '../../lib/trainers/fillGap/fillGapSession.ts'
import TrainerResultSummary from './TrainerResultSummary.vue'

defineProps<{ results: Results }>()
defineEmits<{ restart: []; catalog: [] }>()
</script>

<template>
  <TrainerResultSummary
    :metrics="[
      { label: 'Правильных ответов', value: `${results.correctAnswers} из ${results.totalQuestions}` },
      { label: 'Ошибок', value: results.errors },
      { label: 'Точность', value: `${results.accuracyPercent}%` },
      { label: 'Завершено раундов', value: `${results.completedRounds} из ${results.totalRounds}` },
    ]"
    @restart="$emit('restart')"
    @catalog="$emit('catalog')"
  />
</template>
