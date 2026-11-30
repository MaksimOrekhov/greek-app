<script setup lang="ts">
import { Check, ChevronDown, Search, SlidersHorizontal } from '@lucide/vue'
import { computed, shallowRef } from 'vue'
import {
  CheckboxIndicator, CheckboxRoot,
  ComboboxAnchor, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxItemIndicator, ComboboxRoot, ComboboxTrigger, ComboboxViewport,
  SelectContent, SelectItem, SelectItemIndicator, SelectItemText, SelectRoot, SelectTrigger, SelectValue, SelectViewport,
} from 'reka-ui'
import Input from '@/components/ui/Input.vue'
import { Button } from '@/components/ui/button'
import { dictionaryWords, frequencies, type Frequency } from '../content'

const props = defineProps<{ preferences: Record<string, Frequency> }>()
const search = shallowRef('')
const status = shallowRef('all')
const category = shallowRef<string>('Все категории')
const categorySearch = shallowRef('')
const selection = shallowRef<string[]>([])
const categories = ['Все категории', ...new Set(dictionaryWords.map(word => word.category))]
const filters = [
  { id: 'all', label: 'Любой статус' },
  { id: 'due', label: 'Повторить' },
  { id: 'new', label: 'Новое' },
  { id: 'known', label: 'Изучено' },
] as const
const rows = dictionaryWords.map((word, index) => ({
  word, status: filters[index % 3 + 1],
  frequency: ['Обычно', 'Чаще', 'Обычно', 'Реже'][index % 4],
}))
const frequencyLabels = Object.fromEntries(frequencies.map(item => [item.id, item.label]))
const normalize = (value: string) => value.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim()
const categoryMatches = computed(() => categories.filter(name => normalize(name).includes(normalize(categorySearch.value))))
const matchingRows = computed(() => rows.filter(({ word, status: itemStatus }) =>
  (status.value === 'all' || itemStatus.id === status.value)
  && (category.value === 'Все категории' || category.value === word.category)
  && normalize(`${word.greek} ${word.russian}`).includes(normalize(search.value)),
))

function selectWord(word: string, checked: boolean | 'indeterminate') {
  selection.value = checked === true ? [...new Set([...selection.value, word])] : selection.value.filter(item => item !== word)
}
</script>

<template>
  <section class="dictionary-screen" aria-labelledby="dictionary-title">
    <header class="screen-heading">
      <div>
        <h1 id="dictionary-title">Словарь</h1>
        <p class="screen-subtitle">Греческие слова и выражения</p>
      </div>
    </header>
    <div class="dictionary-layout">
      <div class="dictionary-filters">
        <label class="dictionary-search">
          <Search :size="20" aria-hidden="true" />
          <Input v-model="search" type="search" aria-label="Поиск по словарю" placeholder="Слово или перевод" />
        </label>
        <div class="lab-field">
          <label for="lab-status">Статус</label>
          <SelectRoot v-model="status">
            <SelectTrigger id="lab-status" class="lab-field-trigger">
              <SlidersHorizontal :size="16" aria-hidden="true" /><SelectValue /><ChevronDown :size="16" aria-hidden="true" />
            </SelectTrigger>
            <SelectContent class="lab-options" position="popper" :side-offset="5">
              <SelectViewport>
                <SelectItem v-for="filter in filters" :key="filter.id" :value="filter.id" class="lab-option">
                  <SelectItemText>{{ filter.label }}</SelectItemText><SelectItemIndicator><Check :size="16" /></SelectItemIndicator>
                </SelectItem>
              </SelectViewport>
            </SelectContent>
          </SelectRoot>
        </div>
        <div class="lab-field">
          <label for="lab-category">Категория</label>
          <ComboboxRoot v-model="category" :ignore-filter="true" :open-on-focus="true" :reset-search-term-on-blur="true">
            <ComboboxAnchor class="lab-combobox-anchor">
              <ComboboxInput id="lab-category" v-model="categorySearch" autocomplete="off" placeholder="Найти категорию" />
              <ComboboxTrigger aria-label="Открыть категории"><ChevronDown :size="16" aria-hidden="true" /></ComboboxTrigger>
            </ComboboxAnchor>
            <ComboboxContent class="lab-options" position="popper" :side-offset="5">
              <ComboboxViewport>
                <ComboboxEmpty class="lab-option-empty">Категории не найдены</ComboboxEmpty>
                <ComboboxItem v-for="name in categoryMatches" :key="name" :value="name" class="lab-option">
                  <span>{{ name }}</span><ComboboxItemIndicator><Check :size="16" /></ComboboxItemIndicator>
                </ComboboxItem>
              </ComboboxViewport>
            </ComboboxContent>
          </ComboboxRoot>
        </div>
      </div>

      <div class="dictionary-content">
        <div class="dictionary-results">
          <span role="status">Слов найдено: {{ matchingRows.length }}</span>
          <Button v-if="selection.length" type="button" variant="ghost" @click="selection = []">Снять выбор · {{ selection.length }}</Button>
        </div>
        <ul v-if="matchingRows.length" class="dictionary-list">
          <li v-for="{ word, status: item, frequency } in matchingRows" :key="word.greek" class="dictionary-entry">
            <div class="dictionary-word">
              <strong lang="el">{{ word.greek }}</strong>
              <small>{{ word.transliteration }}</small>
            </div>
            <span class="dictionary-meaning">{{ word.russian }}</span>
            <div class="dictionary-meta">
              <span class="dictionary-status" :data-status="item.id">{{ item.label }}</span>
              <span>{{ frequencyLabels[props.preferences[word.greek]] ?? frequency }}</span>
            </div>
            <CheckboxRoot class="dictionary-check" :aria-label="`Выбрать ${word.greek}`" :model-value="selection.includes(word.greek)" @update:model-value="selectWord(word.greek, $event)">
              <span class="check-box"><CheckboxIndicator><Check :size="15" aria-hidden="true" /></CheckboxIndicator></span>
            </CheckboxRoot>
          </li>
        </ul>
        <p v-else class="dictionary-empty">Слов с такими фильтрами нет.</p>
      </div>
    </div>
  </section>
</template>
