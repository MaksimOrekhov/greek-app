<script setup lang="ts">
import { shallowRef } from 'vue'
import Button from '../../ui/button/Button.vue'
import Card from '../../ui/Card.vue'
import type { ClockSettings } from '../../../lib/trainers/clockTime/types.ts'

const props = defineProps<{ settings: ClockSettings }>()
const emit = defineEmits<{ start: [settings: ClockSettings] }>()
const mode = shallowRef(props.settings.mode)
const level = shallowRef(props.settings.level)
</script>

<template>
  <Card class="trainer-panel">
    <form class="clock-setup" @submit.prevent="emit('start', { mode, level })">
      <label for="clock-mode">Режим</label>
      <select id="clock-mode" v-model="mode">
        <option value="mixed">Смешанная тренировка</option>
        <option value="read">Прочитай часы</option>
        <option value="set">Установи время</option>
        <option value="event">Время события</option>
      </select>
      <label for="clock-level">Сложность</label>
      <select id="clock-level" v-model="level">
        <option value="full">Полный уровень</option>
        <option value="basic">Базовый уровень</option>
      </select>
      <Button type="submit" class="trainer-action">Начать тренировку</Button>
      <RouterLink class="clock-theory-link" to="/theory/telling-time">Как сказать, который час</RouterLink>
    </form>
  </Card>
</template>

<style scoped>
.clock-setup { display: grid; gap: var(--ui-space-2); }
.clock-setup select {
  min-height: var(--ui-control);
  min-width: 0;
  max-width: 100%;
  border: 1px solid var(--control-border);
  border-radius: var(--ui-radius-control);
  padding: var(--ui-space-2);
  background: var(--surface);
  color: var(--foreground);
  font-size: 1rem;
}
.clock-setup select:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }
.clock-setup .trainer-action { margin-block-start: var(--ui-space-2); }
.clock-theory-link { justify-self: start; display: inline-flex; align-items: center; min-height: var(--ui-control); }
</style>
