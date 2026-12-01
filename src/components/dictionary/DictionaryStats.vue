<script setup lang="ts">
import { Info } from '@lucide/vue'
import { shallowRef } from 'vue'
import type { DictionaryFilters } from '../../lib/dictionaryFilters'
import Card from '../ui/Card.vue'
import ResponsiveDialog from '../ui/ResponsiveDialog.vue'
import { Button } from '../ui/button'

type Status = DictionaryFilters['status']
defineProps<{ counts: Record<Status | 'paused', number> }>()
const model = defineModel<Status>({ required: true })
const open = shallowRef(false)
const labels = {
  all: 'Всего слов', learned: 'Выучено', due: 'Пора повторить', learning: 'В процессе', new: 'Новые',
} as const

function setStatus(status: Status) {
  model.value = status
  open.value = false
}
</script>

<template>
  <Card role="region" aria-label="Статистика словаря" class="dictionary-stats">
    <div class="dictionary-stat-grid">
      <Button v-for="(label, status) in labels" :key="status" type="button" variant="ghost" class="dictionary-stat"
        :data-mobile="status === 'all' || status === 'due'" :aria-pressed="model === status"
        @click="setStatus(status)">
        <span>{{ label }}</span><strong>{{ counts[status] }}</strong>
      </Button>
      <ResponsiveDialog v-model:open="open" title="Статистика словаря">
        <template #trigger>
          <Button type="button" variant="ghost" size="icon" aria-label="Подробнее о статистике">
            <Info :size="20" aria-hidden="true" />
          </Button>
        </template>
        <div class="dictionary-dialog-stats">
          <Button v-for="(label, status) in labels" :key="status" type="button" variant="ghost"
            :aria-pressed="model === status" @click="setStatus(status)">{{ label }} <strong>{{ counts[status] }}</strong></Button>
        </div>
        <p class="dictionary-note">«Выучено» — базовый интервал достиг 21 дня. Слова, которым пора на повтор, показаны отдельно. Частота повторения не меняет уровень знания слова.</p>
      </ResponsiveDialog>
    </div>
    <p class="dictionary-note">Активных {{ counts.all - counts.paused }} · исключено {{ counts.paused }}. В статусах учтены все слова.</p>
  </Card>
</template>
