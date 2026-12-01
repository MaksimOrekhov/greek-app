<script setup lang="ts">
import { computed, shallowRef, useId, useTemplateRef } from 'vue'
import type { TopicEditSession } from '../../composables/useTopicEditor'
import { MAX_THEME_NAME, normalizeThemeName } from '../../lib/studyCollections'
import TopicPrioritySelect from './TopicPrioritySelect.vue'
import Input from '../ui/Input.vue'
import ResponsiveDialog from '../ui/ResponsiveDialog.vue'
import { Button } from '../ui/button'

const props = defineProps<{ session: TopicEditSession }>()
const emit = defineEmits<{ submit: [session: TopicEditSession, value: string]; close: [session: TopicEditSession] }>()
const value = shallowRef(props.session.mode === 'priority' ? props.session.priority : props.session.name)
const field = useTemplateRef<HTMLLabelElement>('name-field')
const id = useId()
const editingName = computed(() => props.session.mode === 'create' || props.session.mode === 'rename')
const title = computed(() => ({
  create: 'Новая тема', rename: 'Переименовать тему', priority: 'Изменить приоритет', delete: 'Удалить тему',
}[props.session.mode]))

function focusName(event: Event) {
  const input = field.value?.querySelector('input')
  if (!input) return
  event.preventDefault()
  input.focus()
}

function submit() {
  const normalized = editingName.value ? normalizeThemeName(value.value) : value.value
  if (normalized !== null) emit('submit', props.session, normalized)
}
</script>

<template>
  <ResponsiveDialog
    :open="true"
    :title="title"
    :description="session.mode === 'delete' ? 'Слова останутся в словаре, а прогресс изучения сохранится.' : undefined"
    :restore-focus="session.trigger"
    @open-auto-focus="focusName"
    @update:open="!$event && emit('close', session)"
  >
    <form class="topic-edit-form" @submit.prevent="submit">
      <label v-if="editingName" ref="name-field" :for="id">
        Название темы
        <Input :id="id" :model-value="value" type="text" required :maxlength="MAX_THEME_NAME"
          @update:model-value="value = String($event)" />
      </label>
      <template v-else>
        <p class="topic-edit-name">{{ session.name }}</p>
        <TopicPrioritySelect v-if="session.mode === 'priority'" v-model="value" />
      </template>
      <div class="topic-edit-actions">
        <Button type="button" variant="outline" @click="emit('close', session)">Отмена</Button>
        <Button type="submit" :variant="session.mode === 'delete' ? 'destructive' : 'primary'"
          :disabled="editingName && !normalizeThemeName(value)">
          {{ session.mode === 'delete' ? 'Удалить тему' : 'Сохранить тему' }}
        </Button>
      </div>
    </form>
  </ResponsiveDialog>
</template>

<style scoped>
.topic-edit-form, .topic-edit-form label { display: grid; gap: var(--ui-space-2); }
.topic-edit-form { gap: var(--ui-space-4); }
.topic-edit-name { margin: 0; font-weight: 650; }
.topic-edit-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--ui-space-2); }
</style>
