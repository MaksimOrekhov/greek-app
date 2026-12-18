<script setup lang="ts">
import { useTrainerDraft } from '../composables/useTrainerDraft.ts'
import { computed, nextTick, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TrainerSessionResults from '../components/trainers/TrainerSessionResults.vue'
import { getTrainerTopic } from '../data/trainers/topics.ts'
import { useTrainerSession } from '../composables/useTrainerSession'
import TrainerLayout from '../components/trainers/TrainerLayout.vue'
import TrainerMatchRound from '../components/trainers/TrainerMatchRound.vue'
import { matchProgress } from '../lib/trainers/matchPresentation.ts'

const route = useRoute()
const router = useRouter()
const topicId = computed(() => String(route.params.topicId ?? ''))
const topic = computed(() => getTrainerTopic(topicId.value))
const { restore, session, currentRound, results, roundKey, start, attempt, advance, restart } = useTrainerSession()
const exercise = useTemplateRef<InstanceType<typeof TrainerMatchRound>>('exercise')
const progress = computed(() => matchProgress(session.value, currentRound.value))

useTrainerDraft('t1', session, restore, () => start(topicId.value))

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
  <TrainerLayout :title="topic ? 'Соедини пары' : 'Тема не найдена'" :topic="topic?.title"
    :message="topic ? undefined : 'Выберите тренировку из каталога.'" :progress="progress">
    <TrainerSessionResults v-if="session?.completed && results" :results="results" @restart="handleRestart" @catalog="returnToCatalog" />
    <TrainerMatchRound
      v-else-if="session && currentRound"
      ref="exercise" :round="currentRound" :round-key="roundKey"
      :final-round="session.currentRoundIndex === session.rounds.length - 1"
      @attempt="attempt" @advance="advanceRound"
    />
  </TrainerLayout>
</template>
