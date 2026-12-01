<script setup lang="ts">
import { Check, ChevronDown } from '@lucide/vue'
import { computed, shallowRef } from 'vue'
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
const text = shallowRef('')
const indexed = computed(() => props.groups.map(group => ({
  ...group, options: group.options.map(option => ({ ...option, search: normalizeSearchText(option.label) })),
})))
const selected = computed(() => props.groups.flatMap(group => group.options).find(option => option.value === model.value))
const visible = computed(() => {
  const query = text.value === selected.value?.label ? '' : normalizeSearchText(text.value)
  return indexed.value.map(group => ({
    ...group, options: group.options.filter(option => option.search.includes(query)),
  })).filter(group => group.options.length)
})

function displayValue(value: unknown) {
  return props.groups.flatMap(group => group.options).find(option => option.value === value)?.label ?? ''
}

function update(value: unknown) {
  if (typeof value === 'string' && props.groups.some(group => group.options.some(option => option.value === value))) model.value = value
}
</script>

<template>
  <ComboboxRoot :model-value="model || undefined" :ignore-filter="true" @update:model-value="update">
    <ComboboxAnchor class="ui-combobox-anchor">
      <ComboboxInput :id="id" v-model="text" :display-value="displayValue" :placeholder="placeholder"
        class="ui-combobox-input" data-ui-focus />
      <ComboboxTrigger class="ui-combobox-trigger" aria-label="Показать варианты" data-ui-focus>
        <ChevronDown :size="18" aria-hidden="true" />
      </ComboboxTrigger>
    </ComboboxAnchor>
    <ComboboxContent class="ui-choice-list ui-combobox-list">
      <ComboboxViewport>
        <ComboboxEmpty class="ui-combobox-empty">Ничего не найдено</ComboboxEmpty>
        <ComboboxGroup v-for="group in visible" :key="group.label">
          <ComboboxLabel v-if="group.label" class="ui-combobox-label">{{ group.label }}</ComboboxLabel>
          <ComboboxItem v-for="option in group.options" :key="option.value" :value="option.value"
            :text-value="option.label" class="ui-choice-item">
            <span>{{ option.label }}</span>
            <ComboboxItemIndicator><Check :size="16" aria-hidden="true" /></ComboboxItemIndicator>
          </ComboboxItem>
        </ComboboxGroup>
      </ComboboxViewport>
    </ComboboxContent>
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
  cursor: pointer;
}
.ui-combobox-list { max-height: min(16rem, 33dvh); margin-top: 4px; }
.ui-combobox-label, .ui-combobox-empty { padding: 7px 9px; color: var(--muted-foreground); }
.ui-combobox-label { font-size: .8125rem; font-weight: 650; }
</style>
