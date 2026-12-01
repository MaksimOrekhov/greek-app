<script setup lang="ts">
import { CalendarDays, Plus, RefreshCw } from '@lucide/vue'
import type { DailyPortion, PrimaryPortion } from '../../lib/dailyStudy'
import Card from '../ui/Card.vue'
import Progress from '../ui/Progress.vue'
import { Button } from '../ui/button'

defineProps<{ portion: DailyPortion | null }>()
const emit = defineEmits<{ select: [mode: PrimaryPortion['mode']] }>()

const modes = [
  { id: 'today', label: 'Сегодня', icon: CalendarDays },
  { id: 'review', label: 'Повторить', icon: RefreshCw },
  { id: 'new', label: 'Новые', icon: Plus },
] as const
</script>

<template>
  <template v-if="portion?.mode === 'retry'">
    <Card v-if="portion.position < portion.ids.length" class="retry-mode" role="region" aria-labelledby="retry-mode-title">
      <div class="retry-mode-heading">
        <h2 id="retry-mode-title"><RefreshCw :size="18" aria-hidden="true" />Закрепление слов</h2>
        <span>{{ portion.position + 1 }} из {{ portion.ids.length }}</span>
      </div>
      <Progress :value="portion.position + 1" :max="portion.ids.length" label="Позиция в порции закрепления" />
      <p>Не расходует дневной лимит повторений</p>
    </Card>
  </template>
  <div v-else class="study-mode-bar">
    <div class="study-card-modes" role="group" aria-label="Режим занятий">
      <Button
        v-for="item in modes"
        :key="item.id"
        type="button"
        variant="ghost"
        :aria-pressed="(portion?.mode ?? 'today') === item.id"
        @click="emit('select', item.id)"
      >
        <component :is="item.icon" :size="16" aria-hidden="true" />
        <span>{{ item.label }}</span>
      </Button>
    </div>
  </div>
</template>

<style scoped>
.study-mode-bar { container-type: inline-size; font-size: 1rem; }
.study-card-modes {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ui-space-1);
  border-radius: var(--ui-radius-control);
  padding: var(--ui-space-1);
  background: var(--muted);
}
.study-card-modes button[aria-pressed='true'] {
  background: var(--surface);
  color: var(--primary);
  box-shadow: var(--ui-shadow-selection);
}
.study-card-modes button {
  flex: 1 1 min(100%, 5.625rem);
  font-size: .875rem;
  padding-inline: var(--ui-space-1);
  white-space: nowrap;
}
@container (17em <= width < 24em) {
  .study-card-modes button { flex-direction: column; gap: var(--ui-space-1); }
}
.retry-mode {
  display: grid;
  gap: var(--ui-space-2);
  padding: var(--ui-space-3);
}
.retry-mode-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ui-space-1) var(--ui-space-3);
}
.retry-mode h2 {
  display: flex;
  align-items: center;
  gap: var(--ui-space-2);
  margin: 0;
  font-size: 1rem;
  font-weight: 650;
}
.retry-mode h2 svg { flex: none; color: var(--primary); }
.retry-mode-heading span { font-size: .875rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
.retry-mode p { margin: 0; color: var(--muted-foreground); font-size: .8125rem; }
</style>
