<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import { MAX_THEME_NAME, normalizeThemeName, type StudyTheme } from '../../lib/studyCollections'
import type { WordFrequency } from '../../lib/wordPreferences'

export type BulkAction =
  | { type: 'frequency'; frequency: WordFrequency }
  | { type: 'priority'; enabled: boolean }
  | { type: 'add'; id: string }
  | { type: 'create'; name: string }
  | { type: 'remove' }

const props = defineProps<{
  count: number
  optionsCount: number
  collections: StudyTheme[]
  currentCollection?: StudyTheme | null
  preferredTarget?: StudyTheme | null
}>()
const emit = defineEmits<{ selectAll: []; clear: []; finish: []; apply: [action: BulkAction] }>()
const dialog = useTemplateRef<HTMLDialogElement>('bulk-dialog')
const action = shallowRef<WordFrequency | 'add' | 'remove' | 'prioritize' | 'unprioritize'>('normal')
const target = shallowRef('')
const name = shallowRef('')
const showCreate = computed(() => action.value === 'add' && target.value === 'create')
const canApply = computed(() => props.count > 0 && (action.value !== 'add' ||
  (showCreate.value ? !!normalizeThemeName(name.value) : props.collections.some(item => item.id === target.value))))

function open() {
  action.value = props.preferredTarget ? 'add' : 'normal'
  target.value = props.preferredTarget?.id ?? props.collections[0]?.id ?? 'create'
  name.value = ''
  dialog.value?.showModal()
}
function close() {
  dialog.value?.close()
}
function apply() {
  if (!canApply.value) return
  if (action.value === 'add') {
    emit('apply', showCreate.value ? { type: 'create', name: name.value } : { type: 'add', id: target.value })
  } else if (action.value === 'prioritize' || action.value === 'unprioritize') {
    emit('apply', { type: 'priority', enabled: action.value === 'prioritize' })
  } else if (action.value === 'remove') emit('apply', { type: 'remove' })
  else emit('apply', { type: 'frequency', frequency: action.value })
  close()
}
defineExpose({ close })
</script>

<template>
  <section class="dictionary-bulk-actions" aria-label="Выбранные слова">
    <div class="bulk-count" role="status">Выбрано {{ count }}</div>
    <div class="bulk-buttons">
      <button type="button" class="secondary-action" :disabled="!optionsCount" @click="emit('selectAll')">Все результаты · {{ optionsCount }}</button>
      <button v-if="count" type="button" class="secondary-action" @click="emit('clear')">Снять выбор</button>
      <button type="button" class="primary-action" :disabled="!count" aria-haspopup="dialog" @click="open">Действия</button>
      <button type="button" class="secondary-action" @click="emit('finish')">Готово</button>
    </div>
  </section>
  <dialog ref="bulk-dialog" class="study-settings-dialog" aria-labelledby="dictionary-bulk-title">
    <form class="study-settings-form" @submit.prevent="apply">
      <header>
        <h2 id="dictionary-bulk-title">Выбрано слов: {{ count }}</h2>
        <button type="button" class="secondary-action settings-close" aria-label="Закрыть массовые действия" autofocus @click="close">×</button>
      </header>
      <label for="study-bulk-action">Действие</label>
      <select id="study-bulk-action" v-model="action">
        <option value="often">Повторять чаще</option>
        <option value="normal">Повторять обычно</option>
        <option value="rare">Повторять реже</option>
        <option value="paused">Не повторять</option>
        <option value="prioritize">Изучить следующими</option>
        <option value="unprioritize">Убрать из приоритетной очереди</option>
        <option value="add">Добавить в тему</option>
        <option v-if="currentCollection" value="remove">Удалить из текущей темы</option>
      </select>
      <template v-if="action === 'add'">
        <label for="study-bulk-target">Тема</label>
        <select id="study-bulk-target" v-model="target">
          <option v-for="item in collections" :key="item.id" :value="item.id">{{ item.name }}</option>
          <option value="create">Создать новую тему</option>
        </select>
      </template>
      <template v-if="showCreate">
        <label for="study-bulk-new-theme">Название темы</label>
        <input id="study-bulk-new-theme" v-model="name" :maxlength="MAX_THEME_NAME" required>
      </template>
      <p v-if="action === 'paused'" class="study-small-note">Выбранные слова будут исключены из автоматических занятий.</p>
      <div class="settings-actions">
        <button type="button" class="secondary-action" @click="close">Отмена</button>
        <button type="submit" class="primary-action" :disabled="!canApply">Применить</button>
      </div>
    </form>
  </dialog>
</template>
