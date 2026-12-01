<script setup lang="ts">
import { Check, ChevronDown } from '@lucide/vue'
import { shallowRef } from 'vue'
import { SelectContent, SelectItem, SelectItemIndicator, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from 'reka-ui'

defineProps<{
  options: readonly { value: string; label: string }[]
  labelledBy: string
  describedBy?: string
  disabled?: boolean
  inline?: boolean
}>()
const model = defineModel<string>({ required: true })
const open = shallowRef(false)

function openOnClick(event: MouseEvent) {
  if (event.button === 0 && !event.ctrlKey) open.value = true
}
</script>

<template>
  <SelectRoot v-model="model" v-model:open="open" :disabled="disabled">
    <SelectTrigger
      class="ui-select-trigger"
      :aria-labelledby="labelledBy"
      :aria-describedby="describedBy"
      data-slot="select-trigger"
      data-ui-focus
      @click="openOnClick"
    >
      <SelectValue>{{ options.find(option => option.value === model)?.label }}</SelectValue>
      <ChevronDown :size="18" aria-hidden="true" />
    </SelectTrigger>
    <SelectPortal :disabled="inline">
      <SelectContent class="ui-choice-list ui-select-list" position="popper" :side-offset="4" :collision-padding="8" :body-lock="!inline">
        <SelectViewport>
          <SelectItem v-for="option in options" :key="option.value" class="ui-choice-item" :value="option.value">
            <SelectItemText>{{ option.label }}</SelectItemText>
            <SelectItemIndicator><Check :size="16" aria-hidden="true" /></SelectItemIndicator>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>

<style>
.ui-select-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ui-space-2);
  width: 100%;
  min-height: var(--ui-control);
  padding: 8px 12px;
  border: 1px solid var(--control-border);
  border-radius: var(--ui-radius-control);
  background: var(--surface);
  color: var(--foreground);
  font: inherit;
  font-size: 1rem;
  text-align: start;
  overflow-wrap: anywhere;
}
.ui-select-trigger svg { flex: none; }
.ui-select-trigger:not(:disabled) { cursor: pointer; }
.ui-select-list {
  width: var(--reka-select-trigger-width);
  max-width: var(--reka-select-content-available-width);
  max-height: var(--reka-select-content-available-height);
}
</style>
