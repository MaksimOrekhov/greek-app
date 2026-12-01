<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'

const open = defineModel<boolean>('open', { required: true })
</script>

<template>
  <CollapsibleRoot v-model:open="open" class="ui-collapsible">
    <CollapsibleTrigger class="ui-collapsible-trigger" type="button" data-ui-focus>
      <slot name="heading" />
      <ChevronDown :size="18" class="ui-collapsible-chevron" aria-hidden="true" />
    </CollapsibleTrigger>
    <CollapsibleContent class="ui-collapsible-content"><slot /></CollapsibleContent>
  </CollapsibleRoot>
</template>

<style>
.ui-collapsible {
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-panel);
  background: var(--surface);
}
.ui-collapsible-trigger {
  display: grid;
  width: 100%;
  min-height: var(--ui-control);
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--ui-space-3);
  padding: var(--ui-space-3);
  border: 0;
  border-radius: inherit;
  background: transparent;
  text-align: start;
  cursor: pointer;
}
.ui-collapsible-trigger:hover { background: var(--muted); }
.ui-collapsible-trigger[data-state='open'] .ui-collapsible-chevron { transform: rotate(180deg); }
.ui-collapsible-content { padding: 0 var(--ui-space-3) var(--ui-space-3); }
</style>
