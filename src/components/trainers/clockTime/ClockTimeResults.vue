<script setup lang="ts">
import { computed } from 'vue'
import TrainerResultSummary from '../TrainerResultSummary.vue'
import Button from '../../ui/button/Button.vue'
import type { clockResults } from '../../../lib/trainers/clockTime/session.ts'
import type { ClockMode } from '../../../lib/trainers/clockTime/types.ts'

const props = defineProps<{ results: ReturnType<typeof clockResults>; mode: ClockMode }>()
const emit = defineEmits<{ restart: []; catalog: []; settings: [] }>()
const mechanicLabels = { read: 'Чтение часов', set: 'Установка времени', event: 'Время события' }
const metrics = computed(() => {
  const { correct, total, mechanics } = props.results
  return [
    { label: 'Правильные ответы', value: `${correct} из ${total}` },
    ...(props.mode === 'mixed' ? mechanics.map(item => ({
      label: mechanicLabels[item.mechanic], value: `${item.correct} из ${item.total}`,
    })) : []),
  ]
})
</script>

<template>
  <TrainerResultSummary :metrics="metrics" @restart="emit('restart')" @catalog="emit('catalog')">
    <div class="trainer-result-actions">
      <Button type="button" variant="outline" @click="emit('settings')">Изменить настройки</Button>
      <Button as-child variant="ghost"><RouterLink to="/theory/telling-time">К объяснению времени</RouterLink></Button>
    </div>
  </TrainerResultSummary>
</template>
