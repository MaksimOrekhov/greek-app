<script setup lang="ts">
import { Search, X } from '@lucide/vue'
import { useTemplateRef } from 'vue'
import { useTheoryCatalog } from '../../composables/useTheoryCatalog'
import Alert from '../ui/Alert.vue'
import Card from '../ui/Card.vue'
import CollapsiblePanel from '../ui/CollapsiblePanel.vue'
import Input from '../ui/Input.vue'
import ToggleGroup from '../ui/ToggleGroup.vue'
import { Button } from '../ui/button'
import TheoryLinks from './TheoryLinks.vue'

const { query, category, expanded, setExpanded, searchable, groups, loading, results, indexFailed } = useTheoryCatalog()
const search = useTemplateRef('theory-search')
const options = [
  { value: 'all', label: 'Все материалы' },
  { value: 'Грамматика', label: 'Грамматика' },
  { value: 'Числительные', label: 'Числительные' },
  { value: 'Произношение', label: 'Произношение' },
]

function clear() {
  query.value = ''
  search.value?.querySelector('input')?.focus()
}
</script>

<template>
  <div class="theory-catalog">
    <div class="theory-filters">
      <div ref="theory-search" class="theory-search">
        <Search :size="20" aria-hidden="true" />
        <Input :model-value="query" type="search" aria-label="Поиск по теории"
          placeholder="Название, правило или пример" @update:model-value="query = String($event)" />
        <Button v-if="query" type="button" size="icon" variant="ghost" aria-label="Очистить поиск" @click="clear">
          <X :size="18" aria-hidden="true" />
        </Button>
      </div>
      <ToggleGroup v-model="category" :options="options" label="Разделы теории" class="theory-filter" />
    </div>

    <section v-if="searchable" class="theory-catalog-results" aria-labelledby="theory-results-title">
      <h2 id="theory-results-title" aria-live="polite">{{ loading ? 'Ищем в материалах…' : `Найдено · ${results.length}` }}</h2>
      <Alert v-if="indexFailed" variant="warning">Поиск по тексту статей недоступен. Показаны совпадения по названиям и описаниям.</Alert>
      <Card v-if="!loading && results.length"><TheoryLinks :items="results" /></Card>
      <Alert v-else-if="!loading" role="status">Материалы не найдены. Попробуйте другое слово или раздел.</Alert>
    </section>
    <div v-else class="theory-groups">
      <template v-for="group in groups" :key="group.key">
        <CollapsiblePanel v-if="group.items.length > 1" class="theory-group"
          :open="expanded.has(group.key)" @update:open="setExpanded(group.key, $event)">
          <template #heading>
            <strong>{{ group.label }}</strong>
            <span class="theory-group-count">{{ group.items.length }}</span>
          </template>
          <TheoryLinks :items="group.items" />
        </CollapsiblePanel>
        <Card v-else class="theory-single">
          <h2>{{ group.label }}</h2>
          <TheoryLinks :items="group.items" />
        </Card>
      </template>
    </div>
  </div>
</template>
