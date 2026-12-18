<script setup lang="ts">
import { useTrainerDraft } from '../composables/useTrainerDraft.ts'
import { computed, nextTick, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import OrderItemsExercise from '../components/trainers/OrderItemsExercise.vue'
import OrderItemsSessionResults from '../components/trainers/OrderItemsSessionResults.vue'
import TrainerLayout from '../components/trainers/TrainerLayout.vue'
import Card from '../components/ui/Card.vue'
import { getTrainerTopic } from '../data/trainers/topicRegistry.ts'
import { useOrderItemsSession } from '../composables/useOrderItemsSession.ts'
import { questionContinueLabel, questionProgress } from '../lib/trainers/questionPresentation.ts'

const route = useRoute()
const router = useRouter()
const topicId = computed(() => String(route.params.topicId ?? ''))
const topic = computed(() => getTrainerTopic(topicId.value))
const available = computed(() => topic.value?.availableExercises.includes('order-items') ?? false)
const title = computed(() => !topic.value ? 'Тема не найдена' : available.value ? 'Расставь по порядку' : 'Упражнение недоступно')
const { restore, session, currentQuestion, results, questionKey, start, selectCard, removeCard, resetAnswer, checkAnswer, advance, restart } = useOrderItemsSession()
const exercise = useTemplateRef<InstanceType<typeof OrderItemsExercise>>('exercise')
const progress = computed(() => questionProgress(session.value))
const continueLabel = computed(() => questionContinueLabel(session.value))

const { reviewLabel } = useTrainerDraft('t4', session, restore, () => start(topicId.value))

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
    <OrderItemsSessionResults v-if="session?.completed && results" :results="results" @restart="handleRestart" @catalog="returnToCatalog" />
    <Card v-else-if="currentQuestion" class="trainer-panel">
      <OrderItemsExercise
        ref="exercise"
        :key="questionKey"
        :continue-label="reviewLabel || continueLabel"
        :question="currentQuestion.question"
        :selected-order="currentQuestion.selectedOrder"
        :card-order="currentQuestion.cardOrder"
        :checked="currentQuestion.checked"
        :is-correct="currentQuestion.isCorrect"
        @select-card="selectCard"
        @remove-card="removeCard"
        @reset-answer="resetAnswer"
        @check-answer="checkAnswer"
        @advance="handleAdvance"
      />
    </Card>
  </TrainerLayout>
</template>
