<script setup lang="ts">
import { Search, X } from '@lucide/vue'
import { useTemplateRef } from 'vue'
import Input from '../ui/Input.vue'
import ToggleGroup from '../ui/ToggleGroup.vue'
import { Button } from '../ui/button'

const query = defineModel<string>('query', { required: true })
const display = defineModel<string | undefined>('display', { required: true })
const search = useTemplateRef<HTMLDivElement>('search')
const options = [
  { value: 'all', label: 'Все темы' },
  { value: 'mine', label: 'Мои темы' },
  { value: 'categories', label: 'Категории' },
]

function clear() {
  query.value = ''
  search.value?.querySelector('input')?.focus()
}
</script>

<template>
  <div class="topic-catalog-filters">
    <div ref="search" class="topic-search">
      <Search :size="20" aria-hidden="true" />
      <Input
        :model-value="query" type="search" aria-label="Поиск по темам и категориям"
        placeholder="Тема или слово" @update:model-value="query = String($event)"
      />
      <Button v-if="query" type="button" size="icon" variant="ghost" aria-label="Очистить поиск" @click="clear">
        <X :size="18" aria-hidden="true" />
      </Button>
    </div>
    <ToggleGroup v-model="display" :options="options" label="Показать темы" class="topic-display-filter" />
  </div>
</template>
