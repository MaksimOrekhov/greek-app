<script setup lang="ts">
import { useId } from 'vue'
import { THEME_PRIORITIES } from '../../lib/studyCollections'
import Select from '../ui/Select.vue'

defineProps<{ disabled?: boolean }>()
const model = defineModel<string>({ required: true })
const id = useId()
const options = Object.entries(THEME_PRIORITIES).map(([value, label]) => ({ value, label }))
</script>

<template>
  <div class="topic-priority-field">
    <strong :id="id">Приоритет новых слов</strong>
    <Select v-model="model" :options="options" :labelled-by="id" :described-by="id + '-help'" :disabled="disabled" />
    <p :id="id + '-help'">Приоритет влияет на новые слова в общем плане. Для общих слов «Изучать сейчас» имеет преимущество перед «Изучать позже».</p>
  </div>
</template>

<style scoped>
.topic-priority-field { display: grid; min-width: 0; gap: var(--ui-space-2); }
.topic-priority-field p { margin: 0; color: var(--muted-foreground); font-size: .875rem; line-height: 1.45; }
</style>
