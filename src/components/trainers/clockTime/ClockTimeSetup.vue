<script setup lang="ts">
import { shallowRef } from 'vue'
import Button from '../../ui/button/Button.vue'
import Card from '../../ui/Card.vue'
import Select from '../../ui/Select.vue'
import type { ClockSettings } from '../../../lib/trainers/clockTime/types.ts'

const props = defineProps<{ settings: ClockSettings }>()
const emit = defineEmits<{ start: [settings: ClockSettings] }>()
const mode = shallowRef(props.settings.mode)
const level = shallowRef(props.settings.level)

const modes = [
  { value: 'mixed', label: 'Смешанная тренировка' },
  { value: 'read', label: 'Прочитай часы' },
  { value: 'set', label: 'Установи время' },
  { value: 'event', label: 'Время события' },
] as const satisfies readonly { value: ClockSettings['mode']; label: string }[]
const levels = [
  { value: 'full', label: 'Полный уровень' },
  { value: 'basic', label: 'Базовый уровень' },
] as const satisfies readonly { value: ClockSettings['level']; label: string }[]

function changeMode(value: string) {
  const option = modes.find(item => item.value === value)
  if (option) mode.value = option.value
}

function changeLevel(value: string) {
  const option = levels.find(item => item.value === value)
  if (option) level.value = option.value
}
</script>

<template>
  <Card class="trainer-panel">
    <form class="clock-setup" @submit.prevent="emit('start', { mode, level })">
      <span id="clock-mode-label">Режим</span>
      <Select :model-value="mode" :options="modes" labelled-by="clock-mode-label" @update:model-value="changeMode" />
      <span id="clock-level-label">Сложность</span>
      <Select :model-value="level" :options="levels" labelled-by="clock-level-label" @update:model-value="changeLevel" />
      <Button type="submit" class="trainer-action">Начать тренировку</Button>
      <RouterLink class="clock-theory-link" to="/theory/telling-time">Как сказать, который час</RouterLink>
    </form>
  </Card>
</template>

<style scoped>
.clock-setup { display: grid; gap: var(--ui-space-2); }
.clock-setup .trainer-action { margin-block-start: var(--ui-space-2); }
.clock-theory-link, .clock-theory-link:visited { color: var(--primary-hover); text-underline-offset: .2em; justify-self: start; display: inline-flex; align-items: center; min-height: var(--ui-control); }
</style>
