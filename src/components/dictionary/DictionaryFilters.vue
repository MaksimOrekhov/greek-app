<script setup lang="ts">
import { computed, reactive, useTemplateRef } from 'vue'
import { PART_OF_SPEECH_LABELS } from '../../data/words'
import { defaultDictionaryFilters, DICTIONARY_STATUSES, type DictionaryFilters } from '../../lib/dictionaryFilters'
import { WORD_FREQUENCIES } from '../../lib/wordPreferences'
import type { StudyTheme } from '../../lib/studyCollections'

const props = defineProps<{ filters: DictionaryFilters; themes: StudyTheme[] }>()
const emit = defineEmits<{ apply: [filters: DictionaryFilters] }>()
const count = computed(() => Object.values(props.filters).filter(value => value !== 'all').length)
const draft = reactive(defaultDictionaryFilters())
const modal = useTemplateRef<HTMLDialogElement>('filter-dialog')

function open() {
  Object.assign(draft, props.filters)
  modal.value?.showModal()
}
function apply() {
  emit('apply', { ...draft })
  close()
}
function reset() {
  Object.assign(draft, defaultDictionaryFilters())
  apply()
}
function close() {
  modal.value?.close()
}
defineExpose({ close })
</script>

<template>
  <button type="button" class="secondary-action" aria-haspopup="dialog" @click="open">Фильтры<span v-if="count"> · {{ count }}</span></button>
  <dialog ref="filter-dialog" class="study-settings-dialog" aria-labelledby="dictionary-filter-title">
    <form class="study-settings-form" @submit.prevent="apply">
      <header>
        <h2 id="dictionary-filter-title">Фильтры словаря</h2>
        <button type="button" class="secondary-action settings-close" aria-label="Закрыть фильтры" autofocus @click="close">×</button>
      </header>
      <label for="dictionary-filter-type">Часть речи</label>
      <select id="dictionary-filter-type" v-model="draft.partOfSpeech">
        <option value="all">Все типы</option>
        <option v-for="(label, value) in PART_OF_SPEECH_LABELS" :key="value" :value="value">{{ label }}</option>
      </select>
      <label for="dictionary-filter-status">Статус</label>
      <select id="dictionary-filter-status" v-model="draft.status">
        <option value="all">Все статусы</option>
        <option v-for="(label, value) in DICTIONARY_STATUSES" :key="value" :value="value">{{ label }}</option>
      </select>
      <label for="dictionary-filter-frequency">Частота</label>
      <select id="dictionary-filter-frequency" v-model="draft.frequency">
        <option value="all">Все частоты</option>
        <option v-for="(option, value) in WORD_FREQUENCIES" :key="value" :value="value">{{ option.label }}</option>
        <option value="priority">В приоритетной очереди</option>
      </select>
      <label for="dictionary-filter-theme">Тема</label>
      <select id="dictionary-filter-theme" v-model="draft.theme">
        <option value="all">Все темы</option>
        <optgroup v-for="[kind, group] in [['collection', 'Мои темы'], ['category', 'Все категории']]" :key="kind" :label="group">
          <option v-for="theme in themes.filter(theme => theme.kind === kind)" :key="theme.key" :value="theme.key">{{ theme.name }}</option>
        </optgroup>
      </select>
      <div class="settings-actions">
        <button type="button" class="secondary-action" @click="reset">Сбросить фильтры</button>
        <button type="submit" class="primary-action">Применить</button>
      </div>
    </form>
  </dialog>
</template>
