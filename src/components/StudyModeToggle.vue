<script setup lang="ts">
import { computed } from 'vue'
import ToggleGroup from './ui/ToggleGroup.vue'

export type StudyLanguage = 'greek' | 'russian'
const model = defineModel<StudyLanguage>({ required: true })
const language = computed<string | undefined>({
  get: () => model.value,
  set: (value) => {
    if (value === 'greek' || value === 'russian') model.value = value
  },
})
const options = [
  { value: 'greek', label: 'Ελληνικά', lang: 'el' },
  { value: 'russian', label: 'Русский', lang: 'ru' },
]
</script>

<template>
  <div class="study-language-control">
    <span>Сначала показывать</span>
    <ToggleGroup v-model="language" :options="options" label="Язык на лицевой стороне карточки" />
  </div>
</template>

<style scoped>
.study-language-control { display: grid; gap: var(--ui-space-1); }
.study-language-control > span { color: var(--muted-foreground); font-size: .875rem; font-weight: 600; }
.study-language-control :deep([data-slot='toggle-group']) {
  grid-auto-flow: row;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 7rem), 1fr));
}
.study-language-control :deep(button) { white-space: nowrap; }
</style>
