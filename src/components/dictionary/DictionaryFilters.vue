<script setup lang="ts">
import { ListFilter } from '@lucide/vue'
import { computed, shallowRef, useId } from 'vue'
import { PART_OF_SPEECH_LABELS } from '../../data/words'
import { defaultDictionaryFilters, DICTIONARY_STATUSES, type DictionaryFilters } from '../../lib/dictionaryFilters'
import { groupCategories } from '../../lib/topicCatalog'
import { WORD_FREQUENCIES } from '../../lib/wordPreferences'
import type { StudyTheme } from '../../lib/studyCollections'
import Combobox from '../ui/Combobox.vue'
import ResponsiveDialog from '../ui/ResponsiveDialog.vue'
import Select from '../ui/Select.vue'
import { Button } from '../ui/button'

const props = defineProps<{ filters: DictionaryFilters; themes: StudyTheme[] }>()
const emit = defineEmits<{ apply: [filters: DictionaryFilters] }>()
const open = shallowRef(false)
const draft = shallowRef(defaultDictionaryFilters())
const pendingTheme = shallowRef(false)
const id = useId()
const count = computed(() => Object.values(props.filters).filter(value => value !== 'all').length)
const fields = [
  { key: 'partOfSpeech', label: 'Часть речи', options: [
    { value: 'all', label: 'Все типы' }, ...Object.entries(PART_OF_SPEECH_LABELS).map(([value, label]) => ({ value, label })),
  ] },
  { key: 'status', label: 'Статус', options: [
    { value: 'all', label: 'Все статусы' }, ...Object.entries(DICTIONARY_STATUSES).map(([value, label]) => ({ value, label })),
  ] },
  { key: 'frequency', label: 'Частота', options: [
    { value: 'all', label: 'Все частоты' }, ...Object.entries(WORD_FREQUENCIES).map(([value, { label }]) => ({ value, label })),
    { value: 'priority', label: 'В приоритетной очереди' },
  ] },
] as const
const groups = computed(() => [
  { label: '', options: [{ value: 'all', label: 'Все темы' }] },
  { label: 'Мои темы', options: props.themes.filter(theme => theme.kind === 'collection').map(theme => ({ value: theme.key, label: theme.name })) },
  ...groupCategories(props.themes).map(group => ({
    label: group.name, options: group.categories.map(theme => ({ value: theme.key, label: theme.name })),
  })),
])
const unavailable = computed(() => draft.value.theme !== 'all' && !props.themes.some(theme => theme.key === draft.value.theme))

function setField(key: typeof fields[number]['key'], value: string) {
  if (fields.find(field => field.key === key)?.options.some(option => option.value === value)) {
    draft.value = { ...draft.value, [key]: value }
  }
}

function setOpen(value: boolean) {
  if (value) {
    draft.value = { ...props.filters }
    pendingTheme.value = false
  }
  open.value = value
}
function apply() {
  if (pendingTheme.value || unavailable.value || !open.value) return
  emit('apply', draft.value)
  close()
}
function reset() {
  draft.value = defaultDictionaryFilters()
  pendingTheme.value = false
}
function close() { open.value = false }
defineExpose({ close })
</script>

<template>
  <ResponsiveDialog :open="open" title="Фильтры словаря" close-label="Закрыть фильтры" @update:open="setOpen">
    <template #trigger>
      <Button type="button" variant="outline"><ListFilter :size="18" aria-hidden="true" />Фильтры<span v-if="count">· {{ count }}</span></Button>
    </template>
    <form class="dictionary-dialog-form" @submit.prevent="apply">
      <div v-for="field in fields" :key="field.key" class="dictionary-dialog-field">
        <span :id="id + field.key">{{ field.label }}</span>
        <Select inline :labelled-by="id + field.key" :model-value="draft[field.key]" :options="field.options"
          @update:model-value="setField(field.key, $event)" />
      </div>
      <div class="dictionary-dialog-field">
        <label :for="id + '-theme'">Тема или категория</label>
        <Combobox :id="id + '-theme'" v-model:pending="pendingTheme" :model-value="draft.theme" :groups="groups" placeholder="Найти тему"
          @update:model-value="draft = { ...draft, theme: $event as DictionaryFilters['theme'] }" />
        <p v-if="unavailable" class="dictionary-note" role="status">Тема недоступна. Выберите другую тему или «Все темы».</p>
      </div>
      <div class="dictionary-dialog-buttons">
        <Button type="button" variant="ghost" @click="reset">Сбросить все</Button>
        <Button type="button" variant="outline" @click="close">Отмена</Button>
        <Button type="submit" :disabled="pendingTheme || unavailable">Применить</Button>
      </div>
    </form>
  </ResponsiveDialog>
</template>
