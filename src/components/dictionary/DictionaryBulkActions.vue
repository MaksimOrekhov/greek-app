<script setup lang="ts">
import { ArrowDownToLine, ArrowLeft, ArrowUpToLine, Check, FolderInput, FolderMinus, FolderPlus, ListChecks, X, type LucideIcon } from '@lucide/vue'
import { useResizeObserver } from '@vueuse/core'
import { computed, nextTick, shallowRef, useId, useTemplateRef } from 'vue'
import { MAX_THEME_NAME, normalizeThemeName, type StudyTheme } from '../../lib/studyCollections'
import type { WordFrequency } from '../../lib/wordPreferences'
import { wordFrequencyIcons } from '../study/wordFrequencyIcons'
import Combobox from '../ui/Combobox.vue'
import Input from '../ui/Input.vue'
import ResponsiveDialog from '../ui/ResponsiveDialog.vue'
import { Button } from '../ui/button'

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
  preferredTargetId?: string
}>()
const emit = defineEmits<{ selectAll: []; clear: []; finish: []; open: []; apply: [action: BulkAction]; resize: [height: number] }>()
const id = useId()
const open = shallowRef(false)
const target = shallowRef('')
const pendingTarget = shallowRef(false)
const name = shallowRef('')
const step = shallowRef<Choice | null>(null)
const heading = useTemplateRef('step-heading')
const bar = useTemplateRef('selection-bar')
useResizeObserver(bar, ([entry]) => emit('resize', Math.ceil(entry.target.getBoundingClientRect().height)), { box: 'border-box' })

interface Choice {
  label: string
  action: BulkAction
  icon: LucideIcon
}
const addChoice: Choice = { label: 'Добавить в тему', action: { type: 'add', id: '' }, icon: FolderInput }
const groups = computed<{ label: string; choices: Choice[] }[]>(() => [
  { label: 'Частота повторения', choices: [
    { label: 'Повторять чаще', action: { type: 'frequency', frequency: 'often' }, icon: wordFrequencyIcons.often },
    { label: 'Повторять обычно', action: { type: 'frequency', frequency: 'normal' }, icon: wordFrequencyIcons.normal },
    { label: 'Повторять реже', action: { type: 'frequency', frequency: 'rare' }, icon: wordFrequencyIcons.rare },
    { label: 'Не повторять', action: { type: 'frequency', frequency: 'paused' }, icon: wordFrequencyIcons.paused },
  ] },
  { label: 'Приоритет новых слов', choices: [
    { label: 'Изучить следующими', action: { type: 'priority', enabled: true }, icon: ArrowUpToLine },
    { label: 'Убрать из приоритетной очереди', action: { type: 'priority', enabled: false }, icon: ArrowDownToLine },
  ] },
  { label: 'Темы', choices: [
    addChoice,
    { label: 'Создать новую тему', action: { type: 'create', name: '' }, icon: FolderPlus },
    ...(props.currentCollection ? [{ label: 'Удалить из текущей темы', action: { type: 'remove' }, icon: FolderMinus } as const] : []),
  ] },
])
const targetGroups = computed(() => [{
  label: 'Мои темы', options: props.collections.map(theme => ({ value: theme.id, label: theme.name })),
}])
const validTarget = computed(() => props.collections.some(theme => theme.id === target.value))
const isPause = computed(() => step.value?.action.type === 'frequency' && step.value.action.frequency === 'paused')
const canApply = computed(() => {
  const action = step.value?.action
  if (!props.count || !action) return false
  if (action.type === 'add') return !pendingTarget.value && validTarget.value
  if (action.type === 'create') return Boolean(normalizeThemeName(name.value))
  return action.type !== 'remove' || Boolean(props.currentCollection)
})

function setOpen(value: boolean) {
  if (value) {
    step.value = props.preferredTargetId !== undefined ? addChoice : null
    target.value = props.preferredTargetId ?? ''
    pendingTarget.value = false
    name.value = ''
    emit('open')
  }
  open.value = value
}
async function choose(choice: Choice | null) {
  step.value = choice
  pendingTarget.value = false
  await nextTick()
  heading.value?.focus({ preventScroll: true })
}
function close() { open.value = false }
function apply() {
  const action = step.value?.action
  if (!open.value || !canApply.value || !action) return
  close()
  emit('apply', action.type === 'add' ? { type: 'add', id: target.value }
    : action.type === 'create' ? { type: 'create', name: name.value } : action)
}
defineExpose({ close })
</script>

<template>
  <section ref="selection-bar" class="dictionary-bulk-actions" aria-label="Выбранные слова">
    <strong class="dictionary-bulk-count" role="status">Выбрано {{ count }}</strong>
    <div class="dictionary-selection-actions">
      <Button type="button" variant="ghost" :aria-label="'Все результаты · ' + optionsCount" :disabled="!optionsCount || count === optionsCount" @click="emit('selectAll')">
        <ListChecks :size="18" aria-hidden="true" /><span class="dictionary-selection-full">Все результаты · {{ optionsCount }}</span>
        <span class="dictionary-selection-short" aria-hidden="true">Все · {{ optionsCount }}</span>
      </Button>
      <Button v-if="count" type="button" variant="ghost" aria-label="Снять выбор" title="Снять выбор" @click="emit('clear')">
        <span class="dictionary-selection-full">Снять выбор</span><X :size="18" class="dictionary-selection-short" aria-hidden="true" />
      </Button>
    </div>
    <div class="dictionary-bulk-buttons">
      <ResponsiveDialog :open="open" :title="'Выбрано слов: ' + count" close-label="Закрыть массовые действия" @update:open="setOpen">
        <template #trigger>
          <Button type="button" :disabled="!count">Действия</Button>
        </template>
        <div v-if="!step" class="dictionary-dialog-form">
          <h3 ref="step-heading" tabindex="-1" class="dictionary-dialog-caption">Выберите действие</h3>
          <section v-for="group in groups" :key="group.label" class="dictionary-bulk-options">
            <h4>{{ group.label }}</h4>
            <Button v-for="choice in group.choices" :key="choice.label" type="button" variant="ghost" @click="choose(choice)">
              <component :is="choice.icon" :size="16" aria-hidden="true" />
              {{ choice.label }}
            </Button>
          </section>
        </div>
        <form v-else class="dictionary-dialog-form" @submit.prevent="apply">
          <Button type="button" variant="ghost" class="dictionary-dialog-back" @click="choose(null)">
            <ArrowLeft :size="18" aria-hidden="true" />К действиям
          </Button>
          <h3 ref="step-heading" tabindex="-1" class="dictionary-dialog-caption">{{ step.label }}</h3>
          <div v-if="step.action.type === 'add'" class="dictionary-dialog-field">
            <label :for="id + '-target'">Тема назначения</label>
            <Combobox :id="id + '-target'" v-model="target" v-model:pending="pendingTarget" :groups="targetGroups" placeholder="Найти личную тему" />
            <p v-if="target && !validTarget" class="dictionary-note" role="status">Выбранная тема недоступна.</p>
            <p v-else-if="!collections.length" class="dictionary-note">Создайте тему, чтобы добавить в неё слова.</p>
          </div>
          <label v-else-if="step.action.type === 'create'" class="dictionary-dialog-field" :for="id + '-name'">
            Название темы
            <Input :id="id + '-name'" :model-value="name" type="text" :maxlength="MAX_THEME_NAME" required
              @update:model-value="name = String($event)" />
          </label>
          <p v-if="isPause" class="dictionary-note" role="status">Слов будет исключено из автоматических занятий: {{ count }}. Прогресс сохранится.</p>
          <p v-if="step.action.type === 'remove'" class="dictionary-note">Слова останутся в словаре, а прогресс изучения сохранится.</p>
          <div class="dictionary-dialog-buttons">
            <Button type="button" variant="outline" @click="close">Отмена</Button>
            <Button type="submit" :variant="isPause || step.action.type === 'remove' ? 'destructive' : 'primary'" :disabled="!canApply">Применить</Button>
          </div>
        </form>
      </ResponsiveDialog>
      <Button type="button" variant="outline" aria-label="Готово" title="Готово" @click="emit('finish')">
        <span class="dictionary-selection-full">Готово</span><Check :size="18" class="dictionary-selection-short" aria-hidden="true" />
      </Button>
    </div>
  </section>
</template>
