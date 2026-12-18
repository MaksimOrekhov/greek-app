<script setup lang="ts">
import type { OrderItemsSessionResults as Results } from '../../lib/trainers/orderItems/orderItemsSession.ts'
import TrainerResultSummary from './TrainerResultSummary.vue'

defineProps<{ results: Results }>()
defineEmits<{ restart: []; catalog: [] }>()
</script>

<template>
  <TrainerResultSummary
    :metrics="[
      { label: 'Правильных ответов', value: `${results.correctAnswers} из ${results.totalQuestions}` },
      { label: 'Завершено раундов', value: `${results.completedRounds} из ${results.totalRounds}` },
    ]"
    @restart="$emit('restart')"
    @catalog="$emit('catalog')"
  />
</template>
