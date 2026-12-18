<script setup lang="ts">
import { useTrainerDraft } from '../composables/useTrainerDraft.ts'
import { computed, nextTick, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import ArticleGenderExercise from '../components/trainers/ArticleGenderExercise.vue'
import ArticleGenderResults from '../components/trainers/ArticleGenderResults.vue'
import TrainerLayout from '../components/trainers/TrainerLayout.vue'
import Card from '../components/ui/Card.vue'
import { useArticleGenderSession } from '../composables/useArticleGenderSession.ts'

const router = useRouter()
const { restore, session, currentQuestion, currentRound, results, start, answer, advance } = useArticleGenderSession()
const exercise = useTemplateRef<InstanceType<typeof ArticleGenderExercise>>('exercise')
const progress = computed(() => {
  if (!session.value || session.value.completed || !currentRound.value) return undefined
  const value = session.value.currentQuestionIndex + 1
  const max = session.value.rounds.reduce((total, round) => total + round.questions.length, 0)
  return { label: `Слово ${value} из ${max}`, value, max, round: `Раунд ${currentRound.value.number} из ${session.value.rounds.length}` }
})
const continueLabel = computed(() => {
  if (progress.value && progress.value.value === progress.value.max) return 'Посмотреть результат'
  return currentRound.value?.questions.at(-1) === currentQuestion.value ? 'Следующий раунд' : 'Следующее слово'
})

const { reviewLabel } = useTrainerDraft('t10', session, restore, () => start())

function handleAdvance() {
  advance()
  void nextTick(() => exercise.value?.focusPrompt())
}

function handleRestart() {
  start()
  void nextTick(() => exercise.value?.focusPrompt())
}

function returnToCatalog() {
  void router.push({ name: 'trainers' })
}
</script>

<template>
  <TrainerLayout title="Выбери правильный артикль" :progress="progress">
    <ArticleGenderResults v-if="session?.completed && results" :results="results" @restart="handleRestart" @catalog="returnToCatalog" />
    <Card v-else-if="currentQuestion" class="trainer-panel">
      <ArticleGenderExercise
        ref="exercise" :key="currentQuestion.noun.wordId" :question="currentQuestion" :continue-label="reviewLabel || continueLabel"
        @answer="answer" @advance="handleAdvance"
      />
    </Card>
  </TrainerLayout>
</template>
