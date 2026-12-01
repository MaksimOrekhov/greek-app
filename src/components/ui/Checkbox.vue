<script setup lang="ts">
import { Check } from '@lucide/vue'
import { CheckboxIndicator, CheckboxRoot } from 'reka-ui'

defineProps<{ label: string; disabled?: boolean }>()
const model = defineModel<boolean>({ required: true })
</script>

<template>
  <CheckboxRoot :model-value="model" :disabled="disabled" :aria-label="label" class="ui-checkbox" data-slot="checkbox" data-ui-focus
    @update:model-value="model = $event === true">
    <span class="ui-checkbox-mark" aria-hidden="true"><CheckboxIndicator><Check :size="16" /></CheckboxIndicator></span>
  </CheckboxRoot>
</template>

<style>
.ui-checkbox {
  display: grid;
  place-items: center;
  min-width: var(--ui-control);
  min-height: var(--ui-control);
  border: 0;
  border-radius: var(--ui-radius-control);
  background: transparent;
  color: var(--primary-foreground);
  cursor: pointer;
}
.ui-checkbox-mark {
  display: grid;
  place-items: center;
  width: 21px;
  height: 21px;
  border: 1px solid var(--control-border);
  border-radius: 5px;
  background: var(--surface);
}
.ui-checkbox-mark svg { display: block; }
.ui-checkbox[data-state='checked'] .ui-checkbox-mark {
  border-color: var(--primary);
  background: var(--primary);
}
.ui-checkbox:disabled { cursor: not-allowed; }
.ui-checkbox:disabled[data-state='checked'] .ui-checkbox-mark {
  border-color: var(--muted-foreground);
  background: var(--muted-foreground);
}
</style>
