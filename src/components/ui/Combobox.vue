<script setup lang="ts">
import { Check, ChevronDown } from '@lucide/vue'
import { computed, shallowRef, watch } from 'vue'
import {
  ComboboxAnchor, ComboboxContent, ComboboxEmpty, ComboboxGroup, ComboboxInput, ComboboxItem,
  ComboboxItemIndicator, ComboboxLabel, ComboboxRoot, ComboboxTrigger, ComboboxViewport,
} from 'reka-ui'
import { normalizeSearchText } from '../../lib/searchNormalization'

const props = defineProps<{
  id: string
  groups: readonly { label: string; options: readonly { value: string; label: string }[] }[]
  placeholder?: string
}>()
const model = defineModel<string>({ required: true })
const pending = defineModel<boolean>('pending', { required: true })
const text = shallowRef('')
const open = shallowRef(false)
const indexed = computed(() => props.groups.map(group => ({
  ...group, options: group.options.map(option => ({ ...option, search: normalizeSearchText(option.label) })),
})))
const selected = computed(() => props.groups.flatMap(group => group.options).find(option => option.value === model.value))
const visible = computed(() => {
  const query = pending.value ? normalizeSearchText(text.value) : ''
  return indexed.value.map(group => ({
    ...group, options: group.options.filter(option => option.search.includes(query)),
  })).filter(group => group.options.length)
})

function restoreConfirmed() {
  pending.value = false
  text.value = selected.value?.label ?? ''
}

watch([() => selected.value?.label, pending], ([label, searching]) => {
  if (!searching) text.value = label ?? ''
}, { immediate: true })

function confirm(value: string) {
  if (!props.groups.some(group => group.options.some(option => option.value === value))) return
  model.value = value
  pending.value = false
}

function cancelClosedSearch(event: KeyboardEvent) {
  if (open.value || !pending.value) return
  event.preventDefault()
  event.stopPropagation()
  restoreConfirmed()
}
</script>

<template>
  <ComboboxRoot v-model:open="open" :model-value="model" :ignore-filter="true"
    :reset-search-term-on-blur="false" :reset-search-term-on-select="false">
    <ComboboxAnchor class="ui-combobox-anchor">
      <ComboboxInput :id="id" v-model="text" :placeholder="placeholder" :aria-describedby="pending ? id + '-pending' : undefined"
        class="ui-combobox-input" data-ui-focus @input="pending = true" @keydown.esc="cancelClosedSearch" />
      <ComboboxTrigger class="ui-combobox-trigger" aria-label="Показать варианты" data-slot="combobox-trigger" data-ui-focus>
        <ChevronDown :size="18" aria-hidden="true" />
      </ComboboxTrigger>
    </ComboboxAnchor>
    <ComboboxContent class="ui-choice-list ui-combobox-list" @escape-key-down="restoreConfirmed">
      <ComboboxViewport>
        <ComboboxEmpty class="ui-combobox-empty">Ничего не найдено</ComboboxEmpty>
        <ComboboxGroup v-for="group in visible" :key="group.label">
          <ComboboxLabel v-if="group.label" class="ui-combobox-label">{{ group.label }}</ComboboxLabel>
          <ComboboxItem v-for="option in group.options" :key="option.value" :value="option.value"
            :text-value="option.label" class="ui-choice-item" @select="confirm(option.value)">
            <span>{{ option.label }}</span>
            <ComboboxItemIndicator><Check :size="16" aria-hidden="true" /></ComboboxItemIndicator>
          </ComboboxItem>
        </ComboboxGroup>
      </ComboboxViewport>
    </ComboboxContent>
    <p v-if="pending" :id="id + '-pending'" class="ui-combobox-hint" role="status">Выберите вариант из списка или отмените ввод клавишей Escape.</p>
  </ComboboxRoot>
</template>

<style>
.ui-combobox-anchor {
  display: flex;
  min-width: 0;
  border: 1px solid var(--control-border);
  border-radius: var(--ui-radius-control);
  background: var(--surface);
}
.ui-combobox-input {
  width: 100%;
  min-width: 0;
  min-height: var(--ui-control);
  padding: 8px 10px;
  border: 0;
  border-radius: var(--ui-radius-control);
  background: transparent;
  font: inherit;
  font-size: 1rem;
}
.ui-combobox-trigger {
  display: grid;
  place-items: center;
  flex: 0 0 var(--ui-control);
  min-height: var(--ui-control);
  border: 0;
  border-radius: var(--ui-radius-control);
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;
}
.ui-combobox-list { max-height: min(16rem, 33dvh); margin-top: 4px; }
.ui-combobox-label, .ui-combobox-empty { padding: 7px 9px; color: var(--muted-foreground); }
.ui-combobox-label { font-size: .8125rem; font-weight: 650; }
.ui-combobox-hint { margin: 4px 0 0; color: var(--muted-foreground); font-size: .875rem; }
</style>
