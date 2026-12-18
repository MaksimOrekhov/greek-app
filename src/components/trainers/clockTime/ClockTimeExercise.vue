<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import Button from '../../ui/button/Button.vue'
import TrainerAnswerMark from '../TrainerAnswerMark.vue'
import TrainerFeedback from '../TrainerFeedback.vue'
import ClockFace from './ClockFace.vue'
import type { ClockRoundItem } from '../../../lib/trainers/clockTime/session.ts'
import {
  analogMinute, CLOCK_STEP, explainClockTime, formatClockTime, greekClockAlternatives, greekClockTime, russianClockTime,
} from '../../../lib/trainers/clockTime/time.ts'

const props = defineProps<{ item: ClockRoundItem; continueLabel: string }>()
const emit = defineEmits<{ select: [minute: number]; check: []; advance: [] }>()

const heading = useTemplateRef<HTMLHeadingElement>('heading')
onMounted(() => heading.value?.focus())
const question = computed(() => props.item.question)
const checked = computed(() => props.item.correct !== null)
const instruction = computed(() => {
  const item = question.value
  if (item.mechanic === 'read') return 'Как сказать это время по-гречески?'
  if (item.mechanic === 'set') return 'Установи указанное время.'
  return item.prompt
})
const clockShown = computed(() => question.value.mechanic === 'set' ? props.item.selected! : question.value.minute)
const alternatives = computed(() => question.value.mechanic === 'event' ? [] : greekClockAlternatives(question.value.minute))
const options = computed(() => {
  const item = question.value
  if (item.mechanic === 'set') return []
  return item.options.map(value => ({
    value,
    label: item.mechanic === 'read' ? 'Είναι ' + greekClockTime(value) + '.' : formatClockTime(value, item.dayClock),
  }))
})
const correctTime = computed(() => {
  const item = question.value
  return formatClockTime(item.minute, item.mechanic === 'event' && item.dayClock)
})
const correctGreek = computed(() => 'Είναι ' + greekClockTime(question.value.minute) + '.')

function changeClockPart(part: 'hour' | 'minute', direction: number) {
  const value = props.item.selected!
  const minute = value % 60
  const nextMinute = (minute + direction * CLOCK_STEP + 60) % 60
  emit('select', part === 'hour' ? analogMinute(value + direction * 60) : value - minute + nextMinute)
}
</script>

<template>
  <section class="trainer-exercise clock-exercise" aria-labelledby="clock-instruction">
    <h2 id="clock-instruction" ref="heading" class="trainer-instruction" tabindex="-1">{{ instruction }}</h2>

    <p v-if="question.mechanic === 'set'" class="clock-phrase" lang="el">{{ correctGreek }}</p>
    <p v-if="question.mechanic === 'event'" class="clock-phrase" lang="el">{{ question.text }}</p>
    <ClockFace v-else :time="clockShown" />

    <template v-if="question.mechanic === 'set'">
      <output aria-live="polite" class="clock-answer">{{ formatClockTime(clockShown) }}</output>
      <div class="clock-adjustments">
        <div v-for="part in (['hour', 'minute'] as const)" :key="part"
          class="clock-control" role="group" :aria-label="part === 'hour' ? 'Часы' : 'Минуты'">
          <span>{{ part === 'hour' ? 'Часы' : 'Минуты' }}</span>
          <div class="clock-stepper">
            <Button type="button" variant="outline" :disabled="checked"
              :aria-label="part === 'hour' ? 'Уменьшить часы' : 'Уменьшить минуты'"
              @click="changeClockPart(part, -1)">−</Button>
            <Button type="button" variant="outline" :disabled="checked"
              :aria-label="part === 'hour' ? 'Увеличить часы' : 'Увеличить минуты'"
              @click="changeClockPart(part, 1)">+</Button>
          </div>
        </div>
      </div>
    </template>

    <div v-else class="trainer-options clock-options" role="group" aria-label="Варианты ответа">
      <Button v-for="option in options" :key="option.value" variant="outline" class="trainer-option"
        type="button" :disabled="checked" :aria-pressed="item.selected === option.value"
        :class="{
          'is-selected': !checked && item.selected === option.value,
          'is-correct': checked && question.minute === option.value,
          'is-incorrect': checked && item.selected === option.value && question.minute !== option.value,
        }" @click="emit('select', option.value)">
        <span class="trainer-option-body">
          <span :lang="question.mechanic === 'read' ? 'el' : undefined">{{ option.label }}</span>
          <TrainerAnswerMark v-if="checked && question.minute === option.value" state="correct" />
          <TrainerAnswerMark v-else-if="checked && item.selected === option.value" state="wrong" />
          <TrainerAnswerMark v-else-if="item.selected === option.value" state="selected" />
        </span>
      </Button>
    </div>

    <TrainerFeedback v-if="checked" :tone="item.correct ? 'success' : 'error'"
      :title="item.correct ? 'Верно!' : 'Пока неверно'">
      <p v-if="question.mechanic === 'set'">Твоё время — {{ formatClockTime(clockShown) }}.</p>
      <p v-else-if="!item.correct">Твой ответ — {{ options.find(option => option.value === item.selected)?.label }}</p>
      <p>Правильное время — <strong>{{ correctTime }}</strong>.</p>
      <template v-if="question.mechanic === 'event'">
        <p>{{ question.translation }}</p>
        <p class="clock-event-explanation">{{ question.explanation }}</p>
      </template>
      <p v-else><strong lang="el">{{ correctGreek }}</strong> — {{ russianClockTime(question.minute) }}. {{ explainClockTime(question.minute) }}</p>
      <p v-if="alternatives.length">Также можно сказать <span lang="el">{{ alternatives.join(' / ') }}</span>.</p>
    </TrainerFeedback>
    <Button v-if="!checked" class="trainer-action" type="button" :disabled="item.selected === null" @click="emit('check')">
      Проверить
    </Button>
    <Button v-else class="trainer-action" type="button" @click="emit('advance')">{{ continueLabel }}</Button>
  </section>
</template>

<style scoped>
.clock-exercise { min-width: 0; }
.clock-exercise .trainer-instruction { font-size: .9375rem; }
.clock-phrase {
  background: var(--muted);
  border-radius: var(--ui-radius-control);
  padding: var(--ui-space-3);
  line-height: 1.5;
  font-size: 1.125rem;
  overflow-wrap: anywhere;
}
.clock-options { display: grid; gap: var(--ui-space-2); }
.clock-options :deep(.trainer-option-body) { min-width: 0; overflow-wrap: anywhere; }
@media (min-width: 760px) {
  .clock-options { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.clock-answer { text-align: center; font-size: 1.4rem; font-variant-numeric: tabular-nums; }
.clock-adjustments { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--ui-space-3); }
.clock-control { display: grid; justify-items: center; gap: var(--ui-space-1); }
.clock-stepper { display: flex; gap: var(--ui-space-2); }
.clock-stepper button { min-width: var(--ui-control); min-height: var(--ui-control); }
</style>
