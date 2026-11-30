<script setup lang="ts">
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import { Button } from './button'

defineProps<{ options: readonly { value: string; label: string; lang?: string }[]; label: string }>()
const model = defineModel<string | undefined>({ required: true })
</script>

<template>
  <ToggleGroupRoot
    data-slot="toggle-group"
    class="grid auto-cols-fr grid-flow-col gap-1 rounded-panel bg-muted p-1"
    :model-value="model"
    :aria-label="label"
    type="single"
    :loop="false"
    @update:model-value="model = typeof $event === 'string' && $event ? $event : model"
  >
    <ToggleGroupItem v-for="option in options" :key="option.value" :value="option.value" as-child>
      <Button
        :variant="model === option.value ? 'primary' : 'ghost'"
        :lang="option.lang"
        class="px-1"
        type="button"
      >{{ option.label }}</Button>
    </ToggleGroupItem>
  </ToggleGroupRoot>
</template>
