<script setup lang="ts">
import { Layers } from '@lucide/vue'
import Card from '../ui/Card.vue'
import Progress from '../ui/Progress.vue'

defineProps<{
  completed: number
  reviewGoal: number
  newCount: number
  newLimit: number
  newPaused: boolean
  due: number
  retries: number
}>()
</script>

<template>
  <Card class="study-metrics" aria-label="Дневной план">
    <dl>
      <div>
        <dt>Повторения</dt>
        <dd>{{ completed }} <span>/ {{ reviewGoal }}</span></dd>
        <dd class="study-metric-progress"><Progress :value="completed" :max="reviewGoal" label="Выполненные повторения" /></dd>
      </div>
      <div>
        <dt>Новые</dt>
        <dd>{{ newCount }} <span>/ {{ newLimit }}</span></dd>
        <dd v-if="newLimit" class="study-metric-progress"><Progress :value="newCount" :max="newLimit" label="Открытые новые слова" /></dd>
        <dd v-if="newPaused" class="study-metric-pause">На паузе</dd>
      </div>
      <div class="study-metric-queue">
        <dt>К повтору</dt>
        <dd><Layers :size="16" aria-hidden="true" />{{ due }}</dd>
        <dd v-if="retries" class="study-metric-retries">Из них к закреплению {{ retries }}</dd>
      </div>
    </dl>
  </Card>
</template>

<style scoped>
.study-metrics { padding: 4px 1px; border: 0; background: transparent; }
.study-metrics dl {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  align-items: start;
  gap: var(--ui-space-3);
  margin: 0;
}
.study-metrics dt { color: var(--muted-foreground); font-size: .75rem; }
.study-metrics dd { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 4px; margin: 2px 0 5px; font-size: .9375rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.study-metrics dd span { color: var(--muted-foreground); font-weight: 500; }
.study-metrics .study-metric-progress { display: block; margin: 0; }
.study-metrics .study-metric-pause, .study-metrics .study-metric-retries { font-size: .75rem; font-weight: 500; }
.study-metrics .study-metric-pause { color: var(--warning); }
.study-metrics .study-metric-retries { max-inline-size: 15ch; color: var(--muted-foreground); }
.study-metric-queue { padding-left: var(--ui-space-3); border-left: 1px solid var(--border); }
.study-metric-queue svg { color: var(--primary); }
@container (width < 17em) {
  .study-metrics dl { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
  .study-metrics dt { overflow-wrap: anywhere; }
  .study-metric-queue {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ui-space-2);
    grid-column: 1 / -1;
    padding: var(--ui-space-1) 0 0;
    border-left: 0;
    border-top: 1px solid var(--border);
  }
}
</style>
