<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import type { WordProgress } from '../../lib/studyRules'
import { formatPreferenceDue, WORD_FREQUENCIES, type WordFrequency } from '../../lib/wordPreferences'

const props = defineProps<{
  word: string
  frequency: WordFrequency
  progress?: WordProgress
  now: number
  newWord?: boolean
  prioritized?: boolean
}>()
const emit = defineEmits<{ frequency: [value: WordFrequency]; priority: [enabled: boolean]; closed: [] }>()
const titleId = useId()
const dialog = useTemplateRef<HTMLDialogElement>('word-dialog')
const frequencies = Object.entries(WORD_FREQUENCIES) as [WordFrequency, typeof WORD_FREQUENCIES[WordFrequency]][]
const options = computed(() => frequencies.map(([value, option]) => ({
  value,
  ...option,
  due: props.progress ? formatPreferenceDue(props.progress, value, props.now) : null,
})))

function open() {
  if (props.word && !dialog.value?.open) dialog.value?.showModal()
}

function close() {
  dialog.value?.close()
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
  <dialog ref="word-dialog" class="study-settings-dialog word-preference-dialog" :aria-labelledby="titleId" @close="emit('closed')">
    <div class="word-preference-content">
      <header>
        <h2 :id="titleId">Повторение слова <span lang="el">{{ word }}</span></h2>
        <button type="button" class="secondary-action settings-close" aria-label="Закрыть настройки слова" autofocus @click="close">×</button>
      </header>
      <p v-if="!progress" class="word-preference-timing">Срок появится после первой оценки</p>
      <div class="word-frequency-options" role="group" aria-label="Частота повторения">
        <button
          v-for="option in options"
          :key="option.value"
          type="button"
          :aria-pressed="frequency === option.value"
          @click="changeFrequency(option.value)"
        >
          <span>
            <strong>{{ option.label }}</strong>
            <small>{{ option.description }}</small>
            <small v-if="option.due" class="word-preference-due"><span class="visually-hidden">До повторения </span>{{ option.due }}</small>
          </span>
          <span v-if="frequency === option.value" class="word-frequency-check" aria-hidden="true">✓</span>
        </button>
      </div>
      <button
        v-if="newWord && (frequency !== 'paused' || prioritized)"
        type="button"
        class="secondary-action word-priority-action"
        @click="togglePriority"
      >{{ prioritized ? 'Убрать из приоритетной очереди' : 'Изучить следующим' }}</button>
    </div>
  </dialog>
</template>
