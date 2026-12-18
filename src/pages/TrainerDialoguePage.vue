<script setup lang="ts">
import { useTrainerDraft } from '../composables/useTrainerDraft.ts'
import { computed, nextTick, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import DialogueQuestionPanel from '../components/trainers/DialogueQuestionPanel.vue'
import DialogueSessionResults from '../components/trainers/DialogueSessionResults.vue'
import TrainerLayout from '../components/trainers/TrainerLayout.vue'
import Card from '../components/ui/Card.vue'
import { useDialogueSession } from '../composables/useDialogueSession.ts'
import { questionContinueLabel, questionProgress } from '../lib/trainers/questionPresentation.ts'
import type { DialogueQuestionState } from '../lib/trainers/dialogue/dialogueSession.ts'

const router = useRouter()
const { restore, session, currentQuestion, results, start, selectOption, checkAnswer, advance } = useDialogueSession()
const exercise = useTemplateRef<InstanceType<typeof DialogueQuestionPanel>>('exercise')
const progress = computed(() => questionProgress(session.value))
const continueLabel = computed(() => questionContinueLabel(session.value))

const { reviewLabel } = useTrainerDraft('t6', session, restore, () => start())

function handleAdvance(checkedQuestion: DialogueQuestionState) {
  if (!checkedQuestion.checked || checkedQuestion !== currentQuestion.value) return
  advance()
  void nextTick(() => exercise.value?.focusQuestion())
}

function handleRestart() {
  start()
  void nextTick(() => exercise.value?.focusQuestion())
}

function returnToCatalog() {
  void router.push({ name: 'trainers' })
}
</script>

<template>
  <TrainerLayout title="Продолжи диалог" :progress="progress">
    <DialogueSessionResults v-if="session?.completed && results" :results="results" @restart="handleRestart" @catalog="returnToCatalog" />
    <Card v-else-if="currentQuestion" class="trainer-panel">
      <DialogueQuestionPanel
        ref="exercise" :key="currentQuestion.question.id" :question-state="currentQuestion" :continue-label="reviewLabel || continueLabel"
        @select="selectOption" @check="checkAnswer" @advance="handleAdvance"
      />
    </Card>
  </TrainerLayout>
</template>
