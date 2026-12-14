<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { ArrowRight } from '@lucide/vue'
import type { TrainerRound } from '../../lib/trainers/session.ts'
import MatchPairsExercise from './MatchPairsExercise.vue'
import TrainerFeedback from './TrainerFeedback.vue'
import Card from '../ui/Card.vue'
import Button from '../ui/button/Button.vue'

const props = defineProps<{ round: TrainerRound; roundKey: string; finalRound: boolean }>()
defineEmits<{ attempt: [left: string, right: string]; advance: [] }>()
const board = useTemplateRef<InstanceType<typeof MatchPairsExercise>>('board')
const action = useTemplateRef<InstanceType<typeof Button>>('action')
const heading = computed(() => props.finalRound ? 'Показать результат' : 'Следующий раунд')

function focusAction() {
  void nextTick(() => action.value?.$el.focus({ preventScroll: true }))
}

function focusFirstAvailable() {
  board.value?.focusFirstAvailable()
}

defineExpose({ focusFirstAvailable })
</script>

<template>
  <Card class="trainer-panel" role="region" aria-label="Раунд сопоставления">
    <MatchPairsExercise
      ref="board" :key="roundKey" :pairs="round.pairs" :left-order="round.leftOrder" :right-order="round.rightOrder"
      :matched-pair-ids="round.foundPairIds" :round-key="roundKey"
      @attempt="(left, right) => $emit('attempt', left, right)" @round-complete="focusAction"
    />
    <template v-if="round.completed">
      <TrainerFeedback tone="success" title="Все пары найдены" :autofocus="false">
        <p>Ошибочных попыток в раунде: {{ round.errors }}.</p>
      </TrainerFeedback>
      <Button ref="action" variant="primary" class="trainer-action" type="button" @click="$emit('advance')">
        {{ heading }} <ArrowRight :size="16" aria-hidden="true" />
      </Button>
    </template>
  </Card>
</template>
