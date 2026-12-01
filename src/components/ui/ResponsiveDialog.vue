<script setup lang="ts">
import { X } from '@lucide/vue'
import { DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'
import { Button } from './button'

const props = withDefaults(defineProps<{
  title: string
  description?: string
  closeLabel?: string
  restoreFocus?: HTMLElement | null
}>(), { closeLabel: 'Закрыть' })
const emit = defineEmits<{ openAutoFocus: [event: Event] }>()
const open = defineModel<boolean>('open', { default: false })

function onCloseAutoFocus(event: Event) {
  if (!props.restoreFocus?.isConnected) return
  event.preventDefault()
  props.restoreFocus.focus({ preventScroll: true })
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogTrigger v-if="$slots.trigger" as-child><slot name="trigger" /></DialogTrigger>
    <DialogPortal>
      <DialogOverlay class="ui-dialog-overlay" />
      <DialogContent
        data-slot="dialog-content"
        class="ui-dialog"
        v-bind="description ? {} : { 'aria-describedby': undefined }"
        @open-auto-focus="emit('openAutoFocus', $event)"
        @close-auto-focus="onCloseAutoFocus"
      >
        <div class="ui-dialog-head">
          <DialogTitle class="ui-dialog-title">{{ title }}<slot name="title-detail" /></DialogTitle>
          <DialogClose as-child>
            <Button variant="icon" size="icon" type="button" :aria-label="closeLabel"><X :size="20" aria-hidden="true" /></Button>
          </DialogClose>
        </div>
        <DialogDescription v-if="description" class="ui-dialog-description">{{ description }}</DialogDescription>
        <slot />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style>
.ui-dialog-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--ui-layer-overlay);
  background: var(--overlay);
}
.ui-dialog {
  position: fixed;
  inset: auto 0 0;
  z-index: var(--ui-layer-dialog);
  display: grid;
  align-content: start;
  gap: var(--ui-space-3);
  max-height: calc(100dvh - 16px - env(safe-area-inset-top, 0px));
  overflow: auto;
  overscroll-behavior: contain;
  padding: var(--ui-space-4) max(var(--ui-space-4), env(safe-area-inset-right)) calc(var(--ui-space-4) + var(--ui-safe-bottom)) max(var(--ui-space-4), env(safe-area-inset-left));
  border: 1px solid var(--border);
  border-radius: var(--ui-radius-card) var(--ui-radius-card) 0 0;
  color: var(--foreground);
  background: var(--surface);
  font: 400 1rem/1.5 var(--font-app);
  overflow-wrap: anywhere;
}
.ui-dialog-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--ui-space-2); }
.ui-dialog-title { margin: 8px 0 0; font: 650 1.25rem/1.3 var(--font-app); }
.ui-dialog-description { margin: 0; color: var(--muted-foreground); font-size: .875rem; }
@media (min-width: 640px) {
  .ui-dialog {
    inset: 50% auto auto 50%;
    width: min(440px, calc(100% - 32px));
    max-height: calc(100dvh - 32px);
    transform: translate(-50%, -50%);
    padding: var(--ui-space-5);
    border-radius: var(--ui-radius-card);
  }
}
</style>
