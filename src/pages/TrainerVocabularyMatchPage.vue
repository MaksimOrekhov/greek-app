<script setup lang="ts">
import { useTrainerDraft } from '../composables/useTrainerDraft.ts'
import { computed, nextTick, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import TrainerSessionResults from '../components/trainers/TrainerSessionResults.vue'
import { useVocabularyMatchSession, vocabularyMatchTopic } from '../composables/useVocabularyMatchSession.ts'
import TrainerLayout from '../components/trainers/TrainerLayout.vue'
import TrainerMatchRound from '../components/trainers/TrainerMatchRound.vue'
import { matchProgress } from '../lib/trainers/matchPresentation.ts'

const router = useRouter()
const { restore, session, currentRound, results, roundKey, start, attempt, advance, restart } = useVocabularyMatchSession()
const exercise = useTemplateRef<InstanceType<typeof TrainerMatchRound>>('exercise')
const progress = computed(() => matchProgress(session.value, currentRound.value))

useTrainerDraft('t5', session, restore, () => start())

function handleRestart(): void {
  restart()
  void nextTick(() => exercise.value?.focusFirstAvailable())
}

function advanceRound(): void {
  advance()
  void nextTick(() => exercise.value?.focusFirstAvailable())
}

function returnToCatalog(): void {
  void router.push({ name: 'trainers' })
}
</script>

<template>
  <TrainerLayout :title="vocabularyMatchTopic.title" :progress="progress">
    <TrainerSessionResults v-if="session?.completed && results" :results="results" @restart="handleRestart" @catalog="returnToCatalog" />
    <TrainerMatchRound
      v-else-if="session && currentRound"
      ref="exercise" :round="currentRound" :round-key="roundKey"
      :final-round="session.currentRoundIndex === session.rounds.length - 1"
      @attempt="attempt" @advance="advanceRound"
    />
  </TrainerLayout>
</template>
