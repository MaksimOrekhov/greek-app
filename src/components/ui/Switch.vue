<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from 'reka-ui'

const model = defineModel<boolean>({ required: true })
</script>

<template>
  <SwitchRoot v-model="model" data-slot="switch" data-ui-focus class="ui-switch" type="button">
    <span class="ui-switch-track">
      <SwitchThumb class="ui-switch-thumb" />
    </span>
  </SwitchRoot>
</template>

<style scoped>
.ui-switch {
  display: inline-grid;
  place-items: center;
  flex: 0 0 auto;
  min-width: var(--ui-control);
  min-height: var(--ui-control);
  border: 0;
  background: transparent;
  cursor: pointer;
}
.ui-switch-track {
  display: flex;
  align-items: center;
  width: 38px;
  height: 22px;
  padding: 2px;
  border: 1px solid var(--control-border);
  border-radius: 99px;
  background: var(--muted);
}
.ui-switch-thumb {
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--muted-foreground);
  transition: transform var(--ui-transition);
}
.ui-switch[data-state='checked'] .ui-switch-track { border-color: var(--primary); background: var(--primary); }
.ui-switch[data-state='checked'] .ui-switch-thumb { transform: translateX(16px); background: var(--primary-foreground); }
.ui-switch:disabled { cursor: not-allowed; opacity: .55; }
</style>
