<script setup lang="ts">
import type { TrainerSessionResults } from '../../lib/trainers/session.ts'
import TrainerResultSummary from './TrainerResultSummary.vue'

defineProps<{ results: TrainerSessionResults }>()
defineEmits<{ restart: []; catalog: [] }>()
</script>

<template>
  <TrainerResultSummary
    :metrics="[
      { label: 'Найдено пар', value: `${results.foundPairs} из ${results.totalPairs}` },
      { label: 'Первый ответ верный', value: `${results.firstTryCorrect} из ${results.foundPairs}` },
      { label: 'Ошибочные попытки', value: results.errors },
      { label: 'Завершённые раунды', value: `${results.completedRounds} из ${results.totalRounds}` },
    ]"
    @restart="$emit('restart')"
    @catalog="$emit('catalog')"
  />
</template>
