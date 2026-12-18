<script setup lang="ts">
import { draftControls } from '../../composables/useTrainerDraft.ts'
import { computed, inject, nextTick, useTemplateRef } from 'vue'
import { ArrowRight } from '@lucide/vue'
import type { TrainerRound } from '../../lib/trainers/session.ts'
import MatchPairsExercise from './MatchPairsExercise.vue'
import TrainerFeedback from './TrainerFeedback.vue'
import Card from '../ui/Card.vue'
import Button from '../ui/button/Button.vue'

const props = defineProps<{ round: TrainerRound; roundKey: string; finalRound: boolean }>()
defineEmits<{ attempt: [left: string, right: string]; advance: [] }>()
const { reviewLabel } = inject(draftControls)!
const difficult = computed(() => props.round.pairs.filter(pair => props.round.mistakesByPair[pair.id]))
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
    <div v-if="reviewLabel" class="trainer-exercise">
      <h2 tabindex="-1">Пары, которые вызвали трудности</h2>
      <p>Исходный раунд {{ 'sourceNumber' in round ? round.sourceNumber : round.number }}. Ошибочных попыток — {{ round.errors }}.</p>
      <ul class="review-pairs">
        <li v-for="pair in difficult" :key="pair.id">
          <span>{{ pair.prompt }}</span>
          <strong lang="el">{{ pair.answer }}</strong>
        </li>
      </ul>
      <p>Здесь показаны верные пары. Одна ошибочная попытка затрагивает две пары. Сами неверные соединения не сохраняются.</p>
      <Button class="trainer-action" type="button" @click="$emit('advance')">{{ reviewLabel }} <ArrowRight :size="16" aria-hidden="true" /></Button>
    </div>
    <MatchPairsExercise v-else
      ref="board" :key="roundKey" :pairs="round.pairs" :left-order="round.leftOrder" :right-order="round.rightOrder"
      :matched-pair-ids="round.foundPairIds" :round-key="roundKey"
      @attempt="(left, right) => $emit('attempt', left, right)" @round-complete="focusAction"
    />
    <template v-if="round.completed && !reviewLabel">
      <TrainerFeedback tone="success" title="Все пары найдены" :autofocus="false">
        <p>Ошибочных попыток в раунде: {{ round.errors }}.</p>
      </TrainerFeedback>
      <Button ref="action" variant="primary" class="trainer-action" type="button" @click="$emit('advance')">
        {{ heading }} <ArrowRight :size="16" aria-hidden="true" />
      </Button>
    </template>
  </Card>
</template>

<style scoped>
.review-pairs { display: grid; gap: var(--ui-space-2); list-style: none; padding: 0; margin: 0; }
.review-pairs li { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--ui-space-3); padding: var(--ui-space-3); background: var(--muted); border-radius: var(--ui-radius-control); }
.review-pairs strong { color: var(--primary-hover); }
</style>
