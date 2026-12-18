<script setup lang="ts">
import { useTrainerDraft } from '../composables/useTrainerDraft.ts'
import { computed, nextTick, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FillGapExercise from '../components/trainers/FillGapExercise.vue'
import FillGapSessionResults from '../components/trainers/FillGapSessionResults.vue'
import TrainerLayout from '../components/trainers/TrainerLayout.vue'
import Card from '../components/ui/Card.vue'
import { getTrainerTopic } from '../data/trainers/topicRegistry.ts'
import { useFillGapSession } from '../composables/useFillGapSession.ts'
import { questionContinueLabel, questionProgress } from '../lib/trainers/questionPresentation.ts'

const route = useRoute()
const router = useRouter()
const topicId = computed(() => String(route.params.topicId ?? ''))
const topic = computed(() => getTrainerTopic(topicId.value))
const available = computed(() => topic.value?.availableExercises.includes('fill-gaps') ?? false)
const title = computed(() => !topic.value ? 'Тема не найдена' : available.value ? 'Заполни пропуски' : 'Упражнение недоступно')
const { restore, session, currentQuestion, results, questionKey, start, selectOption, checkAnswer, advance, restart } = useFillGapSession()
const exercise = useTemplateRef<InstanceType<typeof FillGapExercise>>('exercise')
const progress = computed(() => questionProgress(session.value))
const continueLabel = computed(() => questionContinueLabel(session.value))

const { reviewLabel } = useTrainerDraft('t3', session, restore, () => start(topicId.value))

function handleAdvance() {
  advance()
  void nextTick(() => exercise.value?.focusQuestion())
}

function handleRestart() {
  restart()
  void nextTick(() => exercise.value?.focusQuestion())
}

function returnToCatalog() {
  void router.push({ name: 'trainers' })
}
</script>

<template>
  <TrainerLayout :title="title" :topic="topic?.title" :progress="progress"
    :message="available ? undefined : 'Выберите доступную тренировку из каталога.'">
    <FillGapSessionResults v-if="session?.completed && results" :results="results" @restart="handleRestart" @catalog="returnToCatalog" />
    <Card v-else-if="currentQuestion" class="trainer-panel">
      <FillGapExercise
        ref="exercise"
        :key="questionKey"
        :continue-label="reviewLabel || continueLabel"
        :question="currentQuestion.question"
        :option-order="currentQuestion.optionOrder"
        :selected-option-id="currentQuestion.selectedOptionId"
        :checked="currentQuestion.checked"
        :is-correct="currentQuestion.isCorrect"
        @select-option="selectOption"
        @check-answer="checkAnswer"
        @advance="handleAdvance"
      />
    </Card>
  </TrainerLayout>
</template>
