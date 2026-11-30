<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue'
import {
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from 'reka-ui'
import { PART_OF_SPEECH_LABELS, type PartOfSpeech, type WordCard } from '../data/words'
import WordPreferenceDialog from './study/WordPreferenceDialog.vue'
import { planStorageScope } from '../composables/studyPlanState'
import { setWordFrequency, setWordPriority, wordPreferences, wordPreferenceSyncMessage } from '../composables/wordPreferenceState'
import { WORD_FREQUENCIES, wordFrequency, type WordFrequency } from '../lib/wordPreferences'
import type { ProgressByWord } from '../lib/studyRules'
import type { WordLearningStatus } from '../composables/useSpacedRepetition'

const props = defineProps<{
  words: WordCard[]
  getWordLearningStatus: (wordId: string) => WordLearningStatus
  hasIntroduced: (wordId: string) => boolean
  progress: ProgressByWord
  now: number
  canManage: () => boolean
}>()
const emit = defineEmits<{ preferencesChanged: [] }>()

type StatusFilter = 'all' | WordLearningStatus

const search = shallowRef('')
const statusFilter = shallowRef<StatusFilter>('all')
const partOfSpeechFilter = shallowRef<PartOfSpeech | 'all'>('all')
const frequencyFilter = shallowRef<WordFrequency | 'all' | 'priority'>('all')
const selectedId = shallowRef<string | null>(null)
const dialog = useTemplateRef('word-preference-dialog')
const searchInput = useTemplateRef<HTMLInputElement>('dictionary-search-input')
let selectedScope: string | undefined
let trigger: HTMLButtonElement | null = null
const statusOptions: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Все статусы' },
  { value: 'new', label: 'Новое' },
  { value: 'learning', label: 'В процессе' },
  { value: 'due', label: 'Повторить' },
  { value: 'learned', label: 'Выучено' },
]
const partOfSpeechOptions = [
  { value: 'all' as const, label: 'Все типы' },
  ...(Object.entries(PART_OF_SPEECH_LABELS) as [PartOfSpeech, string][]).map(([value, label]) => ({ value, label })),
]
const statusLabels: Record<WordLearningStatus, string> = {
  new: 'Новое',
  learning: 'В процессе',
  due: 'Повторить',
  learned: 'Выучено',
}

const entries = computed(() => props.words.map((word) => {
  const id = word.greek
  const status = props.getWordLearningStatus(id)
  const frequency = wordFrequency(wordPreferences.value, id)
  const newWord = status === 'new' && !props.hasIntroduced(id)
  return {
    ...word, status, frequency, newWord,
    prioritized: newWord && wordPreferences.value[id]?.priority?.value != null,
  }
}))
const selected = computed(() => entries.value.find((entry) => entry.greek === selectedId.value))

async function openWordSettings(id: string, event: MouseEvent) {
  if (!props.canManage()) return
  selectedScope = planStorageScope.value
  trigger = event.currentTarget as HTMLButtonElement
  selectedId.value = id
  await nextTick()
  if (props.canManage() && selectedScope === planStorageScope.value) dialog.value?.open()
}

function canEditSelected() {
  return props.canManage() && selectedScope === planStorageScope.value
}

function changeFrequency(frequency: WordFrequency) {
  if (canEditSelected() && selected.value && setWordFrequency(selected.value.greek, frequency)) emit('preferencesChanged')
}

function changePriority(enabled: boolean) {
  const entry = selected.value
  if (!canEditSelected() || !entry?.newWord || (enabled && entry.frequency === 'paused')) return
  if (setWordPriority(entry.greek, enabled)) emit('preferencesChanged')
}

async function restoreFocus() {
  await nextTick()
  if (trigger && !trigger.isConnected) searchInput.value?.focus({ preventScroll: true })
}

watch([props.canManage, planStorageScope], () => dialog.value?.close())

const counts = computed(() => ({
  total: entries.value.length,
  paused: entries.value.filter((entry) => entry.frequency === 'paused').length,
  new: entries.value.filter((entry) => entry.status === 'new').length,
  learning: entries.value.filter((entry) => entry.status === 'learning').length,
  due: entries.value.filter((entry) => entry.status === 'due').length,
  learned: entries.value.filter((entry) => entry.status === 'learned').length,
}))

const visibleEntries = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('ru')
  return entries.value.filter((entry) => {
    const matchesStatus = statusFilter.value === 'all' || entry.status === statusFilter.value
    const matchesPartOfSpeech = partOfSpeechFilter.value === 'all' || entry.partOfSpeech.includes(partOfSpeechFilter.value)
    const matchesQuery = !query || [entry.greek, entry.transliteration, entry.russian, entry.category, ...entry.partOfSpeech.map((type) => PART_OF_SPEECH_LABELS[type])]
      .some((value) => value.toLocaleLowerCase('ru').includes(query))
    const matchesFrequency = frequencyFilter.value === 'all' || (frequencyFilter.value === 'priority'
      ? entry.prioritized && entry.frequency !== 'paused'
      : entry.frequency === frequencyFilter.value)
    return matchesStatus && matchesPartOfSpeech && matchesQuery && matchesFrequency
  })
})
</script>

<template>
  <div class="dictionary-view">
    <section class="dictionary-stats" aria-label="Статистика словаря">
      <button class="dictionary-stat dictionary-stat-total" :class="{ 'is-selected': statusFilter === 'all' }" :aria-pressed="statusFilter === 'all'" aria-label="Показать все слова" @click="statusFilter = 'all'">
        <span>Всего слов</span>
        <strong>{{ counts.total }}</strong>
      </button>
      <button class="dictionary-stat dictionary-stat-learned" :class="{ 'is-selected': statusFilter === 'learned' }" :aria-pressed="statusFilter === 'learned'" aria-label="Показать выученные слова" @click="statusFilter = 'learned'">
        <span>Выучено</span>
        <strong>{{ counts.learned }}</strong>
      </button>
      <button class="dictionary-stat dictionary-stat-due" :class="{ 'is-selected': statusFilter === 'due' }" :aria-pressed="statusFilter === 'due'" aria-label="Показать слова, которые пора повторить" @click="statusFilter = 'due'">
        <span>Пора повторить</span>
        <strong>{{ counts.due }}</strong>
      </button>
      <button class="dictionary-stat dictionary-stat-learning" :class="{ 'is-selected': statusFilter === 'learning' }" :aria-pressed="statusFilter === 'learning'" aria-label="Показать слова в процессе изучения" @click="statusFilter = 'learning'">
        <span>В процессе</span>
        <strong>{{ counts.learning }}</strong>
      </button>
      <button class="dictionary-stat dictionary-stat-new" :class="{ 'is-selected': statusFilter === 'new' }" :aria-pressed="statusFilter === 'new'" aria-label="Показать новые слова" @click="statusFilter = 'new'">
        <span>Новые</span>
        <strong>{{ counts.new }}</strong>
      </button>
    </section>

    <p class="dictionary-note dictionary-activity">Активных слов {{ counts.total - counts.paused }} · исключено {{ counts.paused }}</p>
    <p v-if="wordPreferenceSyncMessage" class="dictionary-note" role="status">{{ wordPreferenceSyncMessage }}</p>
    <p class="dictionary-note">«Выучено» — базовый интервал повторения достиг 21 дня. Настройка частоты не меняет уровень знания слова. Слова, которым уже пора на повтор, показаны отдельно.</p>

    <section class="dictionary-panel" aria-label="Общий словарь">
      <div class="dictionary-toolbar">
        <label class="dictionary-search">
          <span class="visually-hidden">Поиск по словарю</span>
          <span aria-hidden="true">⌕</span>
          <input ref="dictionary-search-input" v-model="search" type="search" placeholder="Найти слово или перевод">
        </label>
        <div class="dictionary-filter-group">
          <div class="dictionary-filter">
            <span>Тип</span>
            <SelectRoot v-model="partOfSpeechFilter" class="dictionary-type-combobox">
              <SelectTrigger class="dictionary-type-trigger" aria-label="Фильтр по типу слова">
                <SelectValue placeholder="Все типы" />
                <span class="verb-combobox-chevron" aria-hidden="true"></span>
              </SelectTrigger>
              <SelectPortal>
                <SelectContent class="verb-combobox-content" position="popper" :side-offset="6" :avoid-collisions="true">
                  <SelectViewport>
                    <SelectItem
                      v-for="option in partOfSpeechOptions"
                      :key="option.value"
                      :value="option.value"
                      class="verb-combobox-item dictionary-type-option"
                    ><SelectItemText>{{ option.label }}</SelectItemText></SelectItem>
                  </SelectViewport>
                </SelectContent>
              </SelectPortal>
            </SelectRoot>
          </div>
          <div class="dictionary-filter">
            <span>Статус</span>
            <SelectRoot v-model="statusFilter" class="dictionary-type-combobox">
              <SelectTrigger class="dictionary-type-trigger" aria-label="Фильтр по статусу">
                <SelectValue placeholder="Все статусы" />
                <span class="verb-combobox-chevron" aria-hidden="true"></span>
              </SelectTrigger>
              <SelectPortal>
                <SelectContent class="verb-combobox-content" position="popper" :side-offset="6" :avoid-collisions="true">
                  <SelectViewport>
                    <SelectItem
                      v-for="option in statusOptions"
                      :key="option.value"
                      :value="option.value"
                      class="verb-combobox-item dictionary-type-option"
                    ><SelectItemText>{{ option.label }}</SelectItemText></SelectItem>
                  </SelectViewport>
                </SelectContent>
              </SelectPortal>
            </SelectRoot>
          </div>
          <label class="dictionary-filter">
            <span>Частота</span>
            <select v-model="frequencyFilter" class="dictionary-type-trigger" aria-label="Фильтр по частоте">
              <option value="all">Все частоты</option>
              <option v-for="(option, value) in WORD_FREQUENCIES" :key="value" :value="value">{{ option.label }}</option>
              <option value="priority">В приоритетной очереди</option>
            </select>
          </label>
        </div>
      </div>

      <div class="dictionary-table-scroll">
        <table class="dictionary-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Греческий</th>
              <th scope="col" role="columnheader">Как читать</th>
              <th scope="col" role="columnheader">Перевод</th>
              <th scope="col" role="columnheader">Тип слова</th>
              <th scope="col" role="columnheader">Статус</th>
              <th scope="col" role="columnheader">Настройки</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr v-for="entry in visibleEntries" :key="entry.greek" class="dictionary-word-row" role="row">
              <td class="dictionary-greek" role="cell" lang="el">{{ entry.greek }}</td>
              <td class="dictionary-transliteration" role="cell">{{ entry.transliteration }}</td>
              <td class="dictionary-translation" role="cell">{{ entry.russian }}</td>
              <td class="dictionary-part-of-speech" role="cell">{{ entry.partOfSpeech.map((type) => PART_OF_SPEECH_LABELS[type]).join(', ') }}</td>
              <td class="dictionary-word-status" role="cell">
                <span class="dictionary-status" :class="`status-${entry.status}`">{{ statusLabels[entry.status] }}</span>
                <span v-if="entry.frequency !== 'normal'" class="dictionary-word-frequency">{{ WORD_FREQUENCIES[entry.frequency].label }}</span>
                <span v-if="entry.prioritized && entry.frequency !== 'paused'" class="dictionary-word-frequency">В приоритетной очереди</span>
              </td>
              <td class="dictionary-word-actions" role="cell">
                <button
                  type="button"
                  class="word-menu-trigger"
                  :aria-label="`Настройки слова ${entry.greek}`"
                  aria-haspopup="dialog"
                  :disabled="!canManage()"
                  @click="openWordSettings(entry.greek, $event)"
                ><span aria-hidden="true">⋯</span></button>
              </td>
            </tr>
            <tr v-if="!visibleEntries.length" role="row">
              <td colspan="6" class="dictionary-empty" role="cell">Ничего не найдено. Измените запрос или фильтр.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="dictionary-result-count">Показано слов: {{ visibleEntries.length }}</p>
    </section>
    <WordPreferenceDialog
      ref="word-preference-dialog"
      :word="selected?.greek ?? ''"
      :frequency="selected?.frequency ?? 'normal'"
      :progress="selected ? progress[selected.greek] : undefined"
      :now="now"
      :new-word="selected?.newWord"
      :prioritized="selected?.prioritized"
      @frequency="changeFrequency"
      @priority="changePriority"
      @closed="restoreFocus"
    />
  </div>
</template>
