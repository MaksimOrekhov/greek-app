<script setup lang="ts" generic="T extends string">
import { Ellipsis } from '@lucide/vue'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui'
import { Button } from './button'

defineProps<{ label: string; disabled?: boolean; items: readonly { id: T; label: string; destructive?: boolean }[] }>()
const emit = defineEmits<{ select: [id: T, trigger: HTMLElement] }>()
let handingOff = false
let trigger: HTMLElement | null = null

function rememberTrigger(event: Event) {
  if (event.currentTarget instanceof HTMLElement) trigger = event.currentTarget
}

function select(id: T) {
  if (!trigger?.isConnected) return
  handingOff = true
  emit('select', id, trigger)
}

function onCloseAutoFocus(event: Event) {
  if (handingOff) event.preventDefault()
  handingOff = false
}
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger as-child :disabled="disabled">
      <Button type="button" size="icon" variant="ghost" :aria-label="label" @focus="rememberTrigger" @pointerdown="rememberTrigger" @keydown="rememberTrigger">
        <Ellipsis :size="20" aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent align="end" :side-offset="4" :collision-padding="8" class="ui-choice-list ui-menu-list" @close-auto-focus="onCloseAutoFocus">
        <DropdownMenuItem v-for="item in items" :key="item.id" class="ui-choice-item" :data-destructive="item.destructive || undefined" @select="select(item.id)">
          {{ item.label }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style>
.ui-menu-list {
  width: max-content;
  min-width: min(12rem, var(--reka-dropdown-menu-content-available-width));
  max-width: var(--reka-dropdown-menu-content-available-width);
  max-height: var(--reka-dropdown-menu-content-available-height);
}
</style>
