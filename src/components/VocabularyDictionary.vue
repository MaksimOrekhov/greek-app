<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue'
import { PART_OF_SPEECH_LABELS, type WordCard } from '../data/words'
import DictionaryFilters from './dictionary/DictionaryFilters.vue'
import DictionaryBulkActions, { type BulkAction } from './dictionary/DictionaryBulkActions.vue'
import { defaultDictionaryFilters, DICTIONARY_STATUSES, matchingDictionaryEntries } from '../lib/dictionaryFilters'
import { collectionSyncMessage, createCollection, studyThemes, updateCollectionWords } from '../composables/studyCollectionState'
import type { StudyTheme } from '../lib/studyCollections'
import WordPreferenceDialog from './study/WordPreferenceDialog.vue'
import { planStorageScope } from '../composables/studyPlanState'
import { bulkEditWordPreferences, setWordFrequency, setWordPriority, undoBulkWordPreferences, wordPreferences, wordPreferenceSyncMessage } from '../composables/wordPreferenceState'
import { WORD_FREQUENCIES, wordFrequency, type WordFrequency, type WordPreferenceUndo } from '../lib/wordPreferences'
import type { ProgressByWord } from '../lib/studyRules'
import type { WordLearningStatus } from '../composables/useSpacedRepetition'

const props = defineProps<{
  words: WordCard[]
  getWordLearningStatus: (wordId: string) => WordLearningStatus
  hasIntroduced: (wordId: string) => boolean
  progress: ProgressByWord
  now: number
  canManage: () => boolean
  topic?: StudyTheme
  preferredTarget?: StudyTheme
}>()
const emit = defineEmits<{ preferencesChanged: []; collectionsChanged: [] }>()

const search = shallowRef('')
const filters = shallowRef(defaultDictionaryFilters())
const statusFilter = computed({
  get: () => filters.value.status,
  set: status => { filters.value = { ...filters.value, status } },
})
const selectedId = shallowRef<string | null>(null)
const dialog = useTemplateRef('word-preference-dialog')
const bulkDialog = useTemplateRef('bulk-dialog')
const filterDialog = useTemplateRef('filter-dialog')
const searchInput = useTemplateRef<HTMLInputElement>('dictionary-search-input')
let selectedScope: string | undefined
let trigger: HTMLButtonElement | null = null
const selecting = shallowRef(false)
const selection = shallowRef(new Set<string>())
const message = shallowRef('')
const undo = shallowRef<WordPreferenceUndo[]>([])
let bulkScope: string | null = null
let undoScope: string | null = null
const collections = computed(() => studyThemes.value.filter(theme => theme.kind === 'collection'))
const chosenTheme = computed(() => studyThemes.value.find(theme => theme.key === filters.value.theme))
const currentCollection = computed(() => props.topic?.kind === 'collection' ? props.topic : null)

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
  if (props.canManage() && selectedScope === planStorageScope.value) dialog.value?.open(trigger)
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
const counts = computed(() => ({
  total: entries.value.length,
  paused: entries.value.filter((entry) => entry.frequency === 'paused').length,
  new: entries.value.filter((entry) => entry.status === 'new').length,
  learning: entries.value.filter((entry) => entry.status === 'learning').length,
  due: entries.value.filter((entry) => entry.status === 'due').length,
  learned: entries.value.filter((entry) => entry.status === 'learned').length,
}))

const visibleEntries = computed(() => matchingDictionaryEntries(entries.value, filters.value, search.value, chosenTheme.value?.ids))
const visibleIds = computed(() => new Set(visibleEntries.value.map(entry => entry.greek)))
const entryById = computed(() => new Map(entries.value.map(entry => [entry.greek, entry])))

function clearSelection() {
  selection.value = new Set()
  bulkDialog.value?.close()
}
function finishSelection() {
  clearSelection()
  selecting.value = false
  bulkScope = null
}
function startSelection() {
  if (!props.canManage()) return
  bulkScope = planStorageScope.value
  selecting.value = true
}
function resetSelectionContext() {
  finishSelection()
  undo.value = []
  message.value = ''
  dialog.value?.close()
  filterDialog.value?.close()
}
watch([props.canManage, planStorageScope, () => props.topic?.key], resetSelectionContext)
watch([props.canManage, () => props.preferredTarget?.key], ([ready, target]) => {
  if (ready && target) startSelection()
}, { immediate: true })
watch([search, filters], clearSelection)
watch(visibleIds, (visible) => {
  if ([...selection.value].some(id => !visible.has(id))) clearSelection()
})

function toggleSelection(id: string) {
  if (!selecting.value || !props.canManage()) return
  const next = new Set(selection.value)
  if (next.has(id)) next.delete(id)
  else if (visibleIds.value.has(id)) next.add(id)
  selection.value = next
}

function matchingSelection() {
  return [...selection.value].filter(id => visibleIds.value.has(id))
}

function applyBulk(action: BulkAction) {
  if (!props.canManage() || !selecting.value || bulkScope !== planStorageScope.value) return
  const selected = matchingSelection()
  if (!selected.length) return
  undo.value = []
  undoScope = planStorageScope.value
  if (action.type === 'frequency' || action.type === 'priority') {
    const eligible = action.type === 'priority' && action.enabled
      ? selected.filter(id => entryById.value.get(id)?.newWord && wordFrequency(wordPreferences.value, id) !== 'paused') : selected
    undo.value = bulkEditWordPreferences(eligible, action.type === 'frequency' ? { frequency: action.frequency } : { priority: action.enabled })
    if (undo.value.length) emit('preferencesChanged')
    if (action.type === 'priority' && action.enabled) {
      const skipped = selected.length - undo.value.length
      message.value = `В очередь добавлено: ${undo.value.length}. Пропущено: ${skipped}.`
      if (skipped) message.value += ' Среди пропущенных уже открытые, исключённые или уже поставленные в очередь слова.'
    } else message.value = `Обновлено слов: ${undo.value.length}.`
  } else {
    const id = action.type === 'create' ? createCollection(action.name)
      : action.type === 'add' ? action.id : currentCollection.value?.id
    if (!id) return
    const changed = updateCollectionWords(id, selected, action.type !== 'remove')
    if (changed || action.type === 'create') emit('collectionsChanged')
    message.value = action.type === 'remove' ? `Удалено из темы: ${changed}.` : `Добавлено в тему: ${changed}.`
  }
  finishSelection()
}

function undoBulk() {
  if (!props.canManage() || undoScope !== planStorageScope.value) return
  const count = undoBulkWordPreferences(undo.value, id => !props.hasIntroduced(id) && !props.progress[id])
  if (count) emit('preferencesChanged')
  const skipped = undo.value.length - count
  undo.value = []
  message.value = `Отменено: ${count}.` + (skipped ? ` Пропущено: ${skipped}.` : '')
}
</script>

<template>
  <div class="dictionary-view">
    <section v-if="!topic" class="dictionary-stats" aria-label="Статистика словаря">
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

    <p v-if="!topic" class="dictionary-note dictionary-activity">Активных слов {{ counts.total - counts.paused }} · исключено {{ counts.paused }}</p>
    <p v-if="wordPreferenceSyncMessage" class="dictionary-note" role="status">{{ wordPreferenceSyncMessage }}</p>
    <p v-if="collectionSyncMessage" class="dictionary-note" role="status">{{ collectionSyncMessage }}</p>
    <p v-if="!topic" class="dictionary-note">«Выучено» — базовый интервал повторения достиг 21 дня. Настройка частоты не меняет уровень знания слова. Слова, которым уже пора на повтор, показаны отдельно.</p>

    <section class="dictionary-panel" aria-label="Общий словарь">
      <div class="dictionary-toolbar">
        <label class="dictionary-search">
          <span class="visually-hidden">Поиск по словарю</span>
          <span aria-hidden="true">⌕</span>
          <input ref="dictionary-search-input" v-model="search" type="search" placeholder="Найти слово или перевод">
        </label>
        <div class="dictionary-toolbar-actions">
          <DictionaryFilters ref="filter-dialog" :key="planStorageScope" :themes="studyThemes" :filters="filters" @apply="filters = $event" />
          <RouterLink v-if="!topic" class="secondary-action study-link-button" :to="{ name: 'topics' }">Темы</RouterLink>
          <button v-if="!selecting" type="button" class="secondary-action" :disabled="!canManage()" @click="startSelection">Выбрать слова</button>
        </div>
      </div>
      <p v-if="selecting" class="dictionary-selection-note">Выбор сбрасывается при изменении поиска или фильтров.</p>
      <div v-if="message" class="dictionary-bulk-result">
        <span role="status">{{ message }}</span>
        <button v-if="undo.length" type="button" class="secondary-action" @click="undoBulk">Отменить</button>
      </div>

      <div class="dictionary-table-scroll">
        <table class="dictionary-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th v-if="selecting" scope="col" role="columnheader">Выбор</th>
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
              <td v-if="selecting" class="dictionary-word-select" role="cell">
                <label><input type="checkbox" :aria-label="`Выбрать ${entry.greek}`" :checked="selection.has(entry.greek)" @change="toggleSelection(entry.greek)"></label>
              </td>
              <td class="dictionary-greek" role="cell" lang="el">{{ entry.greek }}</td>
              <td class="dictionary-transliteration" role="cell">{{ entry.transliteration }}</td>
              <td class="dictionary-translation" role="cell">{{ entry.russian }}</td>
              <td class="dictionary-part-of-speech" role="cell">{{ entry.partOfSpeech.map((type) => PART_OF_SPEECH_LABELS[type]).join(', ') }}</td>
              <td class="dictionary-word-status" role="cell">
                <span class="dictionary-status" :class="`status-${entry.status}`">{{ DICTIONARY_STATUSES[entry.status] }}</span>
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
              <td :colspan="selecting ? 7 : 6" class="dictionary-empty" role="cell">Ничего не найдено. Измените запрос или фильтр.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="dictionary-result-count">Показано слов: {{ visibleEntries.length }}</p>
    </section>
    <DictionaryBulkActions v-if="selecting" ref="bulk-dialog" :count="selection.size" :options-count="visibleEntries.length"
      :collections="collections" :preferred-target="preferredTarget" :current-collection="currentCollection"
      @select-all="selection = new Set(visibleIds)" @clear="clearSelection" @finish="finishSelection" @apply="applyBulk" />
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
