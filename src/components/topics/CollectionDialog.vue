<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import { MAX_THEME_NAME, normalizeThemeName } from '../../lib/studyCollections'

const props = defineProps<{ mode: 'create' | 'rename' | 'delete'; initialName?: string }>()
const emit = defineEmits<{ save: [name: string]; remove: [] }>()
const dialog = useTemplateRef<HTMLDialogElement>('collection-dialog')
const name = shallowRef('')
const title = computed(() => ({ create: 'Новая тема', rename: 'Переименовать тему', delete: 'Удалить тему' }[props.mode]))

function open() {
  name.value = props.initialName ?? ''
  dialog.value?.showModal()
}
function close() {
  dialog.value?.close()
}
function submit() {
  if (props.mode === 'delete') emit('remove')
  else {
    const normalized = normalizeThemeName(name.value)
    if (!normalized) return
    emit('save', normalized)
  }
  close()
}
defineExpose({ open, close })
</script>

<template>
  <dialog ref="collection-dialog" class="study-settings-dialog" aria-labelledby="collection-dialog-title">
    <form class="study-settings-form" @submit.prevent="submit">
      <header>
        <h2 id="collection-dialog-title">{{ title }}</h2>
        <button type="button" class="secondary-action settings-close" aria-label="Закрыть" @click="close">×</button>
      </header>
      <template v-if="mode === 'delete'">
        <p class="collection-delete-name">{{ initialName }}</p>
        <p>Слова останутся в словаре, а прогресс изучения сохранится.</p>
      </template>
      <template v-else>
        <label for="collection-name">Название темы</label>
        <input id="collection-name" v-model="name" required maxlength="60" autofocus>
      </template>
      <div class="settings-actions">
        <button type="button" class="secondary-action" @click="close">Отмена</button>
        <button type="submit" class="primary-action" :disabled="mode !== 'delete' && !normalizeThemeName(name)">
          {{ mode === 'delete' ? 'Удалить тему' : 'Сохранить тему' }}
        </button>
      </div>
    </form>
  </dialog>
</template>
