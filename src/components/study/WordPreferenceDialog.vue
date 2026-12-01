<script setup lang="ts">
import { Check } from '@lucide/vue'
import { computed, shallowRef, watch } from 'vue'
import type { WordProgress } from '../../lib/studyRules'
import { formatPreferenceDue, WORD_FREQUENCIES, type WordFrequency } from '../../lib/wordPreferences'
import ResponsiveDialog from '../ui/ResponsiveDialog.vue'
import { Button } from '../ui/button'
import { wordFrequencyIcons } from './wordFrequencyIcons'

const props = defineProps<{
  word: string
  frequency: WordFrequency
  progress?: WordProgress
  now: number
  newWord?: boolean
  prioritized?: boolean
  practice?: boolean
}>()
const emit = defineEmits<{ frequency: [value: WordFrequency]; priority: [enabled: boolean]; closed: [] }>()
const isOpen = shallowRef(false)
const trigger = shallowRef<HTMLElement | null>(null)
const frequencies = Object.entries(WORD_FREQUENCIES) as [WordFrequency, typeof WORD_FREQUENCIES[WordFrequency]][]
const description = computed(() => {
  if (props.practice) return 'Частота влияет на автоматические занятия. Оценки свободной практики сохраняются отдельно.'
  return props.progress ? undefined : 'Срок появится после первой оценки'
})
const options = computed(() => frequencies.map(([value, option]) => ({
  value,
  ...option,
  icon: wordFrequencyIcons[value],
  due: props.progress ? formatPreferenceDue(props.progress, value, props.now) : null,
})))

watch(isOpen, (opened) => { if (!opened) emit('closed') })

function open(source?: EventTarget | null) {
  if (!props.word || isOpen.value) return
  const active = source ?? document.activeElement
  trigger.value = active instanceof HTMLElement ? active : null
  isOpen.value = true
}

function close() {
  isOpen.value = false
}

function changeFrequency(frequency: WordFrequency) {
  close()
  emit('frequency', frequency)
}

function togglePriority() {
  close()
  emit('priority', !props.prioritized)
}

defineExpose({ open, close })
</script>

<template>
  <ResponsiveDialog
    v-model:open="isOpen"
    title="Повторение слова"
    close-label="Закрыть настройки слова"
    :restore-focus="trigger"
    :description="description"
  >
    <template #title-detail><span class="word-preference-title" lang="el">{{ word }}</span></template>
    <div class="word-frequency-list" role="group" aria-label="Частота повторения">
      <Button
        v-for="option in options"
        :key="option.value"
        :variant="frequency === option.value ? 'secondary' : 'outline'"
        class="frequency-option"
        type="button"
        :aria-pressed="frequency === option.value"
        @click="changeFrequency(option.value)"
      >
        <component :is="option.icon" :size="18" aria-hidden="true" />
        <span class="frequency-option-text">
          <strong>{{ option.label }}</strong>
          <span>{{ option.description }}</span>
          <span v-if="option.due" class="word-preference-due"><span class="visually-hidden">До повторения </span>{{ option.due }}</span>
        </span>
        <Check v-if="frequency === option.value" :size="18" aria-hidden="true" />
      </Button>
    </div>
    <Button
      v-if="newWord && (frequency !== 'paused' || prioritized)"
      type="button"
      variant="outline"
      @click="togglePriority"
    >{{ prioritized ? 'Убрать из приоритетной очереди' : 'Изучить следующим' }}</Button>
  </ResponsiveDialog>
</template>

<style scoped>
.word-preference-title { display: block; color: var(--primary); }
.word-frequency-list { display: grid; gap: var(--ui-space-2); }
.frequency-option { justify-content: start; text-align: start; gap: var(--ui-space-3); }
.frequency-option-text { flex: 1; display: grid; gap: 2px; font-size: .8125rem; font-weight: 400; color: var(--muted-foreground); }
.frequency-option-text strong { font-size: .9375rem; color: var(--foreground); }
.word-preference-due { color: var(--primary); font-weight: 650; }
</style>
