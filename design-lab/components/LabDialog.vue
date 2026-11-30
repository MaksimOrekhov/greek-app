<script setup lang="ts">
import { X } from '@lucide/vue'
import { DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'
import { Button } from '@/components/ui/button'

defineProps<{ title: string; description?: string }>()
const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogTrigger as-child><slot name="trigger" /></DialogTrigger>
    <DialogPortal to="#lab-dialog-host">
      <DialogOverlay class="lab-dialog-overlay" />
      <DialogContent class="lab-dialog" v-bind="description ? {} : { 'aria-describedby': undefined }">
        <header class="lab-dialog-heading">
          <DialogTitle>{{ title }}</DialogTitle>
          <DialogClose as-child>
            <Button type="button" variant="ghost" size="icon" aria-label="Закрыть"><X :size="20" /></Button>
          </DialogClose>
        </header>
        <DialogDescription v-if="description" class="lab-dialog-description">{{ description }}</DialogDescription>
        <slot />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
