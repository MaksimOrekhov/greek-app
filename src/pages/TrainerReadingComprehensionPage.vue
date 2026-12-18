<script setup lang="ts">
import { useTrainerDraft } from '../composables/useTrainerDraft.ts'
import { computed, nextTick, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import ReadingComprehensionExercise from '../components/trainers/ReadingComprehensionExercise.vue'
import ReadingComprehensionResults from '../components/trainers/ReadingComprehensionResults.vue'
import TrainerLayout from '../components/trainers/TrainerLayout.vue'
import Card from '../components/ui/Card.vue'
import { useReadingComprehensionSession } from '../composables/useReadingComprehensionSession.ts'
import type { ReadingRound } from '../lib/trainers/readingComprehension/readingSession.ts'

const router = useRouter()
const { restore, session, currentRound, results, start, selectOption, checkRound, advance } = useReadingComprehensionSession()
const exercise = useTemplateRef<InstanceType<typeof ReadingComprehensionExercise>>('exercise')
const progress = computed(() => {
  if (!session.value || session.value.completed || !currentRound.value) return undefined
  const value = currentRound.value.number
  const max = session.value.rounds.length
  return { label: `Текст ${value} из ${max}`, value, max, detail: currentRound.value.questions.length === 1 ? 'Один вопрос' : 'Два вопроса' }
})

useTrainerDraft('t7', session, restore, () => start())

function handleAdvance(checkedRound: ReadingRound) {
  if (!checkedRound.checked || checkedRound !== currentRound.value) return
  advance()
  void nextTick(() => exercise.value?.focusTextHeading())
}

function handleRestart() {
  start()
  void nextTick(() => exercise.value?.focusTextHeading())
}

function returnToCatalog() {
  void router.push({ name: 'trainers' })
}
</script>

<template>
  <TrainerLayout title="Прочитай и пойми" :progress="progress">
    <ReadingComprehensionResults v-if="session?.completed && results" :results="results" @restart="handleRestart" @catalog="returnToCatalog" />
    <Card v-else-if="session && currentRound" class="trainer-panel">
      <ReadingComprehensionExercise
        ref="exercise" :key="currentRound.text.id" :round="currentRound" :total-rounds="session.rounds.length"
        @select="selectOption" @check="checkRound" @advance="handleAdvance"
      />
    </Card>
  </TrainerLayout>
</template>
