<script setup lang="ts">
import { useTrainerDraft } from '../composables/useTrainerDraft.ts'
import { computed, nextTick, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MultiSelectExercise from '../components/trainers/MultiSelectExercise.vue'
import MultiSelectSessionResults from '../components/trainers/MultiSelectSessionResults.vue'
import TrainerLayout from '../components/trainers/TrainerLayout.vue'
import Card from '../components/ui/Card.vue'
import { getTrainerTopic } from '../data/trainers/topicRegistry.ts'
import { useMultiSelectSession } from '../composables/useMultiSelectSession.ts'
import { questionContinueLabel, questionProgress } from '../lib/trainers/questionPresentation.ts'

const route = useRoute()
const router = useRouter()
const topicId = computed(() => String(route.params.topicId ?? ''))
const topic = computed(() => getTrainerTopic(topicId.value))
const available = computed(() => topic.value?.availableExercises.includes('multi-select') ?? false)
const title = computed(() => !topic.value ? 'Тема не найдена' : available.value ? 'Найди все правильные варианты' : 'Упражнение недоступно')
const { restore, session, currentQuestion, results, questionKey, start, toggleOption, checkAnswer, advance, restart } = useMultiSelectSession()
const exercise = useTemplateRef<InstanceType<typeof MultiSelectExercise>>('exercise')
const progress = computed(() => questionProgress(session.value))
const continueLabel = computed(() => questionContinueLabel(session.value))

const { reviewLabel } = useTrainerDraft('t2', session, restore, () => start(topicId.value))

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
    <MultiSelectSessionResults v-if="session?.completed && results" :results="results" @restart="handleRestart" @catalog="returnToCatalog" />
    <Card v-else-if="currentQuestion" class="trainer-panel">
      <MultiSelectExercise
        ref="exercise"
        :key="questionKey"
        :continue-label="reviewLabel || continueLabel"
        :question="currentQuestion.question"
        :option-order="currentQuestion.optionOrder"
        :selected-option-ids="currentQuestion.selectedOptionIds"
        :checked="currentQuestion.checked"
        :is-correct="currentQuestion.isCorrect"
        :missed-option-ids="currentQuestion.missedOptionIds"
        :incorrect-option-ids="currentQuestion.incorrectOptionIds"
        @toggle-option="toggleOption"
        @check-answer="checkAnswer"
        @advance="handleAdvance"
      />
    </Card>
  </TrainerLayout>
</template>
