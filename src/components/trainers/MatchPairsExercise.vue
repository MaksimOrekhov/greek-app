<script setup lang="ts">
import { draftControls } from '../../composables/useTrainerDraft.ts'
import { computed, inject, nextTick, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { Check, CircleDot, X } from '@lucide/vue'
import Button from '../ui/button/Button.vue'
import { trainerButtonElement } from '../../lib/trainers/buttonElement.ts'
import type { TrainerPair } from '../../data/trainers/types.ts'

const props = defineProps<{
  pairs: TrainerPair[]
  leftOrder: string[]
  rightOrder: string[]
  matchedPairIds: string[]
  roundKey: string
}>()

const emit = defineEmits<{
  attempt: [leftPairId: string, rightPairId: string]
  roundComplete: []
}>()

type Side = 'left' | 'right'
type PointPair = { left: { x: number; y: number }; right: { x: number; y: number } }

const board = useTemplateRef<HTMLDivElement>('board')
const leftButtons = new Map<string, HTMLButtonElement>()
const rightButtons = new Map<string, HTMLButtonElement>()
const half = inject(draftControls, null)?.half ?? shallowRef<{ side: Side; id: string } | null>(null)
const selectedLeftId = computed(() => half.value?.side === 'left' ? half.value.id : null)
const selectedRightId = computed(() => half.value?.side === 'right' ? half.value.id : null)
const errorLeftId = shallowRef<string | null>(null)
const errorRightId = shallowRef<string | null>(null)
const liveMessage = shallowRef('')
const svgSize = shallowRef({ width: 0, height: 0 })
const connectionPoints = shallowRef<Record<string, PointPair>>({})
let resizeObserver: ResizeObserver | undefined
let errorTimer: number | undefined

const pairsById = computed(() => new Map(props.pairs.map((pair) => [pair.id, pair])))
const connections = computed(() => props.matchedPairIds
  .map((pairId) => ({ pairId, points: connectionPoints.value[pairId] }))
  .filter((connection): connection is { pairId: string; points: PointPair } => Boolean(connection.points)))

function orderedPairs(ids: string[]): TrainerPair[] {
  return ids.map((id) => pairsById.value.get(id)).filter((pair): pair is TrainerPair => Boolean(pair))
}

function setButtonElement(side: Side, id: string, element: unknown): void {
  const buttons = side === 'left' ? leftButtons : rightButtons
  const previous = buttons.get(id)
  const button = trainerButtonElement(element)
  if (previous === button) return
  if (previous) resizeObserver?.unobserve(previous)
  if (button) {
    buttons.set(id, button)
    resizeObserver?.observe(button)
  } else buttons.delete(id)
}

function clearErrorTimer(): void {
  if (errorTimer !== undefined) window.clearTimeout(errorTimer)
  errorTimer = undefined
}

function attemptMatch(leftPairId: string, rightPairId: string): void {
  half.value = null
  clearErrorTimer()

  if (leftPairId === rightPairId) {
    const pair = pairsById.value.get(leftPairId)
    liveMessage.value = pair ? `Верно: ${pair.prompt} — ${pair.answer}.` : 'Пара найдена.'
    errorLeftId.value = null
    errorRightId.value = null
  } else {
    errorLeftId.value = leftPairId
    errorRightId.value = rightPairId
    liveMessage.value = 'Эти элементы не образуют пару. Попробуйте ещё раз.'
    errorTimer = window.setTimeout(() => {
      errorLeftId.value = null
      errorRightId.value = null
      errorTimer = undefined
    }, 800)
  }

  emit('attempt', leftPairId, rightPairId)

  if (leftPairId === rightPairId) {
    void nextTick(() => {
      const nextPair = orderedPairs(props.leftOrder)
        .find((pair) => !props.matchedPairIds.includes(pair.id))
      if (nextPair) leftButtons.get(nextPair.id)?.focus()
      else if (props.matchedPairIds.length === props.pairs.length) emit('roundComplete')
    })
  }
}

function choose(side: Side, pairId: string): void {
  if (props.matchedPairIds.includes(pairId)) return
  errorLeftId.value = null
  errorRightId.value = null

  if (side === 'left' && selectedRightId.value) attemptMatch(pairId, selectedRightId.value)
  else if (side === 'right' && selectedLeftId.value) attemptMatch(selectedLeftId.value, pairId)
  else half.value = { side, id: pairId }
}

function focusFirstAvailable(): void {
  const pair = orderedPairs(props.leftOrder).find((item) => !props.matchedPairIds.includes(item.id))
  if (pair) leftButtons.get(pair.id)?.focus()
}

defineExpose({ focusFirstAvailable })

function measureConnections(): void {
  const element = board.value
  if (!element) return

  const bounds = element.getBoundingClientRect()
  const { width, height } = bounds
  if (!width || !height) return
  if (svgSize.value.width !== width || svgSize.value.height !== height) svgSize.value = { width, height }

  const nextPoints: Record<string, PointPair> = {}
  for (const pairId of props.matchedPairIds) {
    const left = leftButtons.get(pairId)?.getBoundingClientRect()
    const right = rightButtons.get(pairId)?.getBoundingClientRect()
    if (!left || !right) continue
    nextPoints[pairId] = {
      left: { x: left.right - bounds.left, y: (left.top + left.bottom) / 2 - bounds.top },
      right: { x: right.left - bounds.left, y: (right.top + right.bottom) / 2 - bounds.top },
    }
  }
  connectionPoints.value = nextPoints
}

async function refreshConnections(): Promise<void> {
  await nextTick()
  measureConnections()
}

watch(
  () => `${props.roundKey}:${props.matchedPairIds.join(',')}`,
  refreshConnections,
  { flush: 'post' },
)

onMounted(() => {
  void refreshConnections()
  if (board.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => measureConnections())
    resizeObserver.observe(board.value)
    for (const button of [...leftButtons.values(), ...rightButtons.values()]) resizeObserver.observe(button)
  }
  window.addEventListener('resize', measureConnections)
  document.fonts?.addEventListener('loadingdone', measureConnections)
  void document.fonts?.ready.then(measureConnections)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', measureConnections)
  document.fonts?.removeEventListener('loadingdone', measureConnections)
  clearErrorTimer()
})
</script>

<template>
  <div class="match-exercise">
    <p class="match-instructions" id="match-instructions">
      Выберите элемент в левой колонке, затем соответствующий ему в правой.
    </p>

    <div ref="board" class="match-board">
      <svg
        class="match-overlay"
        :viewBox="`0 0 ${svgSize.width} ${svgSize.height}`"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <line
          v-for="connection in connections"
          :key="connection.pairId"
          class="match-connector"
          :x1="connection.points.left.x"
          :y1="connection.points.left.y"
          :x2="connection.points.right.x"
          :y2="connection.points.right.y"
        />
      </svg>

      <div class="match-column" role="group" aria-label="Подсказки">
        <h3 class="match-column-title">Подсказка</h3>
        <div class="match-options">
          <Button
            v-for="pair in orderedPairs(leftOrder)"
            :key="`left-${pair.id}`"
            :ref="(element) => setButtonElement('left', pair.id, element)"
            class="trainer-option match-option"
            :class="{
              'is-selected': selectedLeftId === pair.id,
              'is-matched': matchedPairIds.includes(pair.id),
              'is-error': errorLeftId === pair.id,
            }"
            variant="outline"
            type="button"
            :disabled="matchedPairIds.includes(pair.id)"
            :aria-pressed="selectedLeftId === pair.id"
            :aria-label="`${pair.prompt}${matchedPairIds.includes(pair.id) ? ', пара найдена' : selectedLeftId === pair.id ? ', выбран' : ''}`"
            aria-describedby="match-instructions"
            @click="choose('left', pair.id)"
          >
            <span class="match-option-label" lang="ru">{{ pair.prompt }}</span>
            <Check v-if="matchedPairIds.includes(pair.id)" :size="16" aria-hidden="true" />
            <X v-else-if="errorLeftId === pair.id" :size="16" aria-hidden="true" />
            <CircleDot v-else-if="selectedLeftId === pair.id" :size="16" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div class="match-column" role="group" aria-label="Ответы на греческом">
        <h3 class="match-column-title">Ответ</h3>
        <div class="match-options">
          <Button
            v-for="pair in orderedPairs(rightOrder)"
            :key="`right-${pair.id}`"
            :ref="(element) => setButtonElement('right', pair.id, element)"
            class="trainer-option match-option match-option-greek"
            :class="{
              'is-selected': selectedRightId === pair.id,
              'is-matched': matchedPairIds.includes(pair.id),
              'is-error': errorRightId === pair.id,
            }"
            variant="outline"
            type="button"
            :disabled="matchedPairIds.includes(pair.id)"
            :aria-pressed="selectedRightId === pair.id"
            :aria-label="`${pair.answer}${matchedPairIds.includes(pair.id) ? ', пара найдена' : selectedRightId === pair.id ? ', выбран' : ''}`"
            aria-describedby="match-instructions"
            @click="choose('right', pair.id)"
          >
            <span class="match-option-label" lang="el">{{ pair.answer }}</span>
            <Check v-if="matchedPairIds.includes(pair.id)" :size="16" aria-hidden="true" />
            <X v-else-if="errorRightId === pair.id" :size="16" aria-hidden="true" />
            <CircleDot v-else-if="selectedRightId === pair.id" :size="16" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>

    <p class="match-live-message" role="status" aria-live="polite">{{ liveMessage }}</p>
  </div>
</template>

<style scoped>
.match-exercise { display: grid; min-width: 0; gap: var(--ui-space-3); }
.match-instructions, .match-live-message { color: var(--muted-foreground); font-size: .9375rem; }
.match-board { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(8px, 3vw, 36px); position: relative; isolation: isolate; }
.match-overlay { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.match-connector { stroke: var(--success); stroke-width: 2; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.match-column { display: grid; min-width: 0; align-content: start; gap: var(--ui-space-2); container-type: inline-size; }
.match-column-title { color: var(--muted-foreground); text-align: center; }
.match-options { display: grid; gap: var(--ui-space-2); }
.match-exercise .match-option {
  position: relative;
  width: 100%;
  padding: var(--ui-space-2) calc(16px + var(--ui-space-1));
  text-align: center;
  scroll-margin-block: var(--ui-space-2);
}
.match-option > svg { position: absolute; inset-inline-end: var(--ui-space-1); }
/* On narrow columns, keep the full line for the word and place the mark below it. */
@container (max-width: 8rem) {
  .match-exercise .match-option {
    padding: var(--ui-space-1) var(--ui-space-1) calc(16px + var(--ui-space-1));
  }
  .match-option-label { width: 100%; }
  .match-option > svg { inset-block-end: 2px; }
}
.match-option-label { display: block; min-width: 0; max-width: 100%; text-wrap: balance; hyphens: auto; hyphenate-limit-chars: 6 3 3; }
.match-option-greek .match-option-label { font-weight: 650; }
</style>
