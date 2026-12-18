<script setup lang="ts">
import { useTrainerDraft } from '../composables/useTrainerDraft.ts'
import { computed, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import Card from '../components/ui/Card.vue'
import TrainerLayout from '../components/trainers/TrainerLayout.vue'
import ClockTimeExercise from '../components/trainers/clockTime/ClockTimeExercise.vue'
import ClockTimeResults from '../components/trainers/clockTime/ClockTimeResults.vue'
import ClockTimeSetup from '../components/trainers/clockTime/ClockTimeSetup.vue'
import { useClockTimeSession } from '../composables/useClockTimeSession.ts'
import { CLOCK_PER_ROUND, type ClockSettings } from '../lib/trainers/clockTime/types.ts'

const router = useRouter()
const settings = shallowRef<ClockSettings>({ mode: 'mixed', level: 'full' })
const { restore, session, current, results, start, select, check, advance, openSettings } = useClockTimeSession()
const { reviewLabel } = useTrainerDraft('t11', session, restore)
if (session.value) settings.value = session.value.settings
const progress = computed(() => {
  const state = session.value
  if (!state || state.completed) return undefined
  const value = state.round * CLOCK_PER_ROUND + state.index + 1
  const max = state.rounds.flat().length
  return { value, max, label: `Задание ${value} из ${max}`, round: `Раунд ${state.round + 1} из ${state.rounds.length}` }
})
const continueLabel = computed(() => {
  if (progress.value && progress.value.value === progress.value.max) return 'Показать результат'
  return session.value?.index === CLOCK_PER_ROUND - 1 ? 'Следующий раунд' : 'Следующее задание'
})
function begin(next: ClockSettings) {
  settings.value = next
  start(next)
}
</script>

<template>
  <TrainerLayout title="Который час?" :progress="progress">
    <ClockTimeResults v-if="results" :results="results" :mode="settings.mode"
      @restart="begin(settings)" @catalog="router.push({ name: 'trainers' })" @settings="openSettings" />
    <Card v-else-if="current" class="trainer-panel">
      <ClockTimeExercise :key="current.question.signature" :item="current" :continue-label="reviewLabel || continueLabel"
        @select="select" @check="check" @advance="advance" />
    </Card>
    <ClockTimeSetup v-else :settings="settings" @start="begin" />
  </TrainerLayout>
</template>
