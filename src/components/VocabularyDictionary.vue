<script setup lang="ts">
import { ArrowLeft, ListChecks, Search, X } from '@lucide/vue'
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue'
import { PART_OF_SPEECH_LABELS, type WordCard } from '../data/words'
import DictionaryFilters from './dictionary/DictionaryFilters.vue'
import DictionaryBulkActions, { type BulkAction } from './dictionary/DictionaryBulkActions.vue'
import DictionaryRows from './dictionary/DictionaryRows.vue'
import DictionaryStats from './dictionary/DictionaryStats.vue'
import { defaultDictionaryFilters, DICTIONARY_STATUSES, indexDictionaryWords, matchingDictionaryEntries, type DictionaryFilters as Filters } from '../lib/dictionaryFilters'
import { collectionSyncMessage, createCollection, reconcileCollections, studyThemes, updateCollectionWords } from '../composables/studyCollectionState'
import type { StudyTheme } from '../lib/studyCollections'
import WordPreferenceDialog from './study/WordPreferenceDialog.vue'
import { planStorageScope, planUserId } from '../composables/studyPlanState'
import { bulkEditWordPreferences, setWordFrequency, setWordPriority, undoBulkWordPreferences, wordPreferences, wordPreferenceSyncMessage } from '../composables/wordPreferenceState'
import { WORD_FREQUENCIES, wordFrequency, type WordFrequency, type WordPreferenceUndo } from '../lib/wordPreferences'
import { getBrowserStorage } from '../lib/studyPlanStorage'
import { readWordPreferences } from '../lib/wordPreferenceStorage'
import { readCollections } from '../lib/studyCollectionStorage'
import type { ProgressByWord } from '../lib/studyRules'
import type { WordLearningStatus } from '../composables/useSpacedRepetition'
import Alert from './ui/Alert.vue'
import Input from './ui/Input.vue'
import { Button } from './ui/button'
import '../styles/dictionary.css'

const props = defineProps<{
  words: WordCard[]
  getWordLearningStatus: (wordId: string) => WordLearningStatus
  hasIntroduced: (wordId: string) => boolean
  progress: ProgressByWord
  now: number
  canManage: () => boolean
  topic?: StudyTheme
  preferredTargetId?: string
}>()
const emit = defineEmits<{ preferencesChanged: []; collectionsChanged: [] }>()

const search = shallowRef('')
const filters = shallowRef(defaultDictionaryFilters())
const statusFilter = computed({
  get: () => filters.value.status,
  set: status => applyFilters({ ...filters.value, status }),
})
const dialog = useTemplateRef('word-preference-dialog')
const bulkDialog = useTemplateRef('bulk-dialog')
const filterDialog = useTemplateRef('filter-dialog')
const searchHost = useTemplateRef('search-host')
const toolbar = useTemplateRef('toolbar-actions')
const context = computed(() => JSON.stringify([planStorageScope.value, props.topic?.key, props.preferredTargetId]))
const selecting = shallowRef(false)
const bulkHeight = shallowRef(0)
const selection = shallowRef(new Set<string>())
const message = shallowRef('')
const warning = shallowRef('')
const undo = shallowRef<WordPreferenceUndo[]>([])
let bulkEdit: { context: string; selected: Set<string> } | null = null
let undoContext: string | null = null
const selectedWord = shallowRef<{ id: string; context: string; trigger: HTMLElement } | null>(null)
const chosenTheme = computed(() => studyThemes.value.find(theme => theme.key === filters.value.theme))
const collections = computed(() => props.canManage() ? studyThemes.value.filter(theme => theme.kind === 'collection') : [])
const availableThemes = computed(() => props.canManage() ? studyThemes.value : studyThemes.value.filter(theme => theme.kind === 'category'))
const preferredTarget = computed(() => collections.value.find(theme => theme.id === props.preferredTargetId))
const currentCollection = computed(() => props.topic?.kind === 'collection' ? props.topic : null)

const searchIndex = computed(() => indexDictionaryWords(props.words))
const entries = computed(() => props.words.map(word => {
  const id = word.greek
  const status = props.getWordLearningStatus(id)
  const frequency = wordFrequency(wordPreferences.value, id)
  const newWord = status === 'new' && !props.hasIntroduced(id)
  return { ...word, status, frequency, newWord, prioritized: newWord && wordPreferences.value[id]?.priority?.value != null }
}))
const counts = computed(() => {
  const result = { all: entries.value.length, paused: 0, new: 0, learning: 0, due: 0, learned: 0 }
  for (const entry of entries.value) {
    result[entry.status]++
    if (entry.frequency === 'paused') result.paused++
  }
  return result
})
const visibleEntries = computed(() => matchingDictionaryEntries(entries.value, filters.value, search.value, chosenTheme.value?.ids, searchIndex.value))
const visibleIds = computed(() => new Set(visibleEntries.value.map(entry => entry.greek)))
const entryById = computed(() => new Map(entries.value.map(entry => [entry.greek, entry])))
const selected = computed(() => selectedWord.value && entryById.value.get(selectedWord.value.id))
const activeFilters = computed(() => {
  const { partOfSpeech, status, frequency, theme } = filters.value
  return [
    { key: 'partOfSpeech', label: partOfSpeech === 'all' ? '' : PART_OF_SPEECH_LABELS[partOfSpeech] },
    { key: 'status', label: status === 'all' ? '' : DICTIONARY_STATUSES[status] },
    { key: 'frequency', label: frequency === 'all' ? '' : frequency === 'priority' ? 'В приоритетной очереди' : WORD_FREQUENCIES[frequency].label },
    { key: 'theme', label: theme === 'all' ? '' : chosenTheme.value?.name ?? '' },
  ].filter(item => item.label)
})

function applyFilters(value: Filters) {
  if (value.theme !== 'all' && !availableThemes.value.some(theme => theme.key === value.theme)) return
  if (Object.entries(value).some(([key, next]) => filters.value[key as keyof Filters] !== next)) filters.value = value
}

function clearSearch() {
  search.value = ''
  focusSearch()
}

function focusSearch() {
  searchHost.value?.querySelector('input')?.focus({ preventScroll: true })
}

async function openWordSettings(id: string, event: MouseEvent) {
  if (!props.canManage() || !(event.currentTarget instanceof HTMLElement)) return
  dialog.value?.close()
  const target = { id, context: context.value, trigger: event.currentTarget }
  selectedWord.value = target
  await nextTick()
  if (props.canManage() && selectedWord.value === target && target.context === context.value && visibleIds.value.has(id)) {
    dialog.value?.open(target.trigger)
  }
}

const wordActions = computed(() => {
  const target = selectedWord.value
  const canEdit = () => props.canManage() && !!target && target === selectedWord.value && target.context === context.value
  return {
    frequency(frequency: WordFrequency) {
      if (canEdit() && selected.value && setWordFrequency(selected.value.greek, frequency)) emit('preferencesChanged')
    },
    priority(enabled: boolean) {
      const entry = selected.value
      if (canEdit() && entry?.newWord && (!enabled || entry.frequency !== 'paused') && setWordPriority(entry.greek, enabled)) {
        emit('preferencesChanged')
      }
    },
    async closed() {
      await nextTick()
      if (target && target === selectedWord.value && !target.trigger.isConnected) focusSearch()
    },
  }
})

function clearSelection() {
  selection.value = new Set()
  bulkEdit = null
  bulkDialog.value?.close()
}
function finishSelection() {
  clearSelection()
  selecting.value = false
}
async function finishAndFocus() {
  finishSelection()
  await nextTick()
  toolbar.value?.querySelector<HTMLElement>('[data-selection-start]')?.focus({ preventScroll: true })
}
function startSelection() {
  if (props.canManage()) selecting.value = true
}
function resetContext() {
  finishSelection()
  undo.value = []
  message.value = ''
  warning.value = ''
  selectedWord.value = null
  dialog.value?.close()
  filterDialog.value?.close()
}
watch([props.canManage, context], resetContext, { flush: 'sync' })
watch([props.canManage, () => preferredTarget.value?.id], ([ready, target], [wasReady, oldTarget]) => {
  if (ready && target) startSelection()
  else if (wasReady && oldTarget) finishSelection()
}, { immediate: true })
watch([search, filters], clearSelection, { flush: 'sync' })
watch(chosenTheme, theme => {
  if (!theme && filters.value.theme !== 'all') applyFilters({ ...filters.value, theme: 'all' })
})
watch(visibleIds, visible => {
  if ([...selection.value].some(id => !visible.has(id))) clearSelection()
  if (selectedWord.value && !visible.has(selectedWord.value.id)) dialog.value?.close()
})

function selectWord(id: string, checked: boolean) {
  if (!selecting.value || !props.canManage() || !visibleIds.value.has(id)) return
  const next = new Set(selection.value)
  if (checked) next.add(id)
  else next.delete(id)
  selection.value = next
}

function openBulk() {
  bulkEdit = { context: context.value, selected: selection.value }
}

function reportPreferences(changes: WordPreferenceUndo[]) {
  if (!changes.length) return
  const saved = readWordPreferences(getBrowserStorage(), planUserId.value)
  if (changes.some(({ id, field }) => saved[id]?.[field]?.revision !== wordPreferences.value[id]?.[field]?.revision)) {
    warning.value = 'Изменения применены в сеансе. Сохранение на устройстве не подтверждено.'
  }
}

function applyPreferences(action: Extract<BulkAction, { type: 'frequency' | 'priority' }>, ids: string[]) {
  const addingPriority = action.type === 'priority' && action.enabled
  const eligible = addingPriority
    ? ids.filter(id => entryById.value.get(id)?.newWord && wordFrequency(wordPreferences.value, id) !== 'paused') : ids
  undo.value = bulkEditWordPreferences(eligible, action.type === 'frequency' ? { frequency: action.frequency } : { priority: action.enabled })
  undoContext = context.value
  if (undo.value.length) emit('preferencesChanged')
  reportPreferences(undo.value)
  const skipped = ids.length - undo.value.length
  if (!warning.value) message.value = `Обновлено слов: ${undo.value.length}.`
  if (skipped) message.value += ` Пропущено: ${skipped}. ` + (addingPriority
    ? 'Слова уже открыты, исключены или находятся в очереди.' : 'У слов уже была такая настройка.')
}

function applyMembership(action: Extract<BulkAction, { type: 'create' | 'add' | 'remove' }>, ids: string[]) {
  const target = action.type === 'add' ? action.id : currentCollection.value?.id
  const id = action.type === 'create' ? createCollection(action.name) : collections.value.find(theme => theme.id === target)?.id
  if (!id) {
    warning.value = 'Тема недоступна. Выбранные слова сохранены для другой операции.'
    return false
  }
  const include = action.type !== 'remove'
  const changed = updateCollectionWords(id, ids, include)
  if (changed || action.type === 'create') emit('collectionsChanged')
  const saved = readCollections(getBrowserStorage(), planUserId.value)
  if ((changed || action.type === 'create') && (!saved.collections[id] || saved.collections[id].deleted ||
    ids.some(wordId => (saved.words[id]?.[wordId]?.value ?? false) !== include))) {
    warning.value = 'Изменения применены в сеансе. Сохранение на устройстве не подтверждено.'
  }
  if (!warning.value) message.value = include ? `Добавлено в тему: ${changed}.` : `Удалено из темы: ${changed}.`
  if (ids.length > changed) message.value += ` Пропущено: ${ids.length - changed}. ` +
    (include ? 'Слова уже входят в тему.' : 'Слов уже нет в теме.')
  return true
}

function applyBulk(action: BulkAction) {
  const edit = bulkEdit
  if (!props.canManage() || !selecting.value || edit?.context !== context.value || edit.selected !== selection.value || !edit.selected.size) return
  reconcileCollections()
  if (edit.context !== context.value || !props.canManage() || edit !== bulkEdit || [...edit.selected].some(id => !visibleIds.value.has(id))) return
  const ids = [...edit.selected]
  undo.value = []
  warning.value = ''
  message.value = ''
  if (action.type === 'frequency' || action.type === 'priority') applyPreferences(action, ids)
  else if (!applyMembership(action, ids)) return
  void finishAndFocus()
}

function undoBulk() {
  if (!props.canManage() || undoContext !== context.value) return
  const pending = undo.value
  const count = undoBulkWordPreferences(pending, id => !props.hasIntroduced(id) && !props.progress[id])
  if (count) emit('preferencesChanged')
  const skipped = pending.length - count
  undo.value = []
  warning.value = ''
  if (count) reportPreferences(pending)
  message.value = (warning.value ? '' : `Отменено: ${count}.`) + (skipped ? ` Пропущено: ${skipped}. Настройки или состояние слов успели измениться.` : '')
}
</script>

<template>
  <div class="dictionary-view" :style="{ '--dictionary-bulk-height': selecting ? bulkHeight + 'px' : '0px' }">
    <Alert v-if="preferredTargetId !== undefined" :variant="preferredTarget ? 'info' : 'warning'" class="dictionary-target">
      <span v-if="preferredTarget">Добавление слов в тему: <strong>{{ preferredTarget.name }}</strong></span>
      <span v-else>{{ canManage() ? 'Тема для добавления слов недоступна.' : 'Загружаем тему для добавления слов.' }}</span>
      <Button v-if="preferredTarget" as-child variant="ghost">
        <RouterLink :to="{ name: 'topic', params: { theme: preferredTarget.key } }"><ArrowLeft :size="18" aria-hidden="true" />К теме</RouterLink>
      </Button>
      <Button v-else as-child variant="ghost"><RouterLink :to="{ name: 'topics' }">К темам</RouterLink></Button>
    </Alert>

    <div class="dictionary-toolbar">
      <div ref="search-host" class="dictionary-search">
        <Search :size="20" aria-hidden="true" />
        <Input :model-value="search" type="search" aria-label="Поиск по словарю" placeholder="Слово, перевод или транскрипция"
          @update:model-value="search = String($event)" />
        <Button v-if="search" type="button" variant="ghost" size="icon" aria-label="Очистить поиск" @click="clearSearch">
          <X :size="18" aria-hidden="true" />
        </Button>
      </div>
      <div ref="toolbar-actions" class="dictionary-toolbar-actions">
        <DictionaryFilters ref="filter-dialog" :key="context" :themes="availableThemes" :filters="filters" @apply="applyFilters" />
        <Button v-if="!selecting" variant="outline" type="button" data-selection-start :disabled="!canManage()" @click="startSelection">
          <ListChecks :size="18" aria-hidden="true" />Выбрать слова
        </Button>
      </div>
    </div>

    <DictionaryStats v-if="!topic" v-model="statusFilter" :counts="counts" />
    <div v-if="activeFilters.length" class="dictionary-chips" aria-label="Активные фильтры">
      <Button v-for="chip in activeFilters" :key="chip.key" type="button" variant="secondary" :aria-label="'Снять фильтр ' + chip.label"
        @click="applyFilters({ ...filters, [chip.key]: 'all' })">
        {{ chip.label }} <X :size="16" aria-hidden="true" />
      </Button>
      <Button type="button" variant="ghost" @click="applyFilters(defaultDictionaryFilters())">Сбросить все</Button>
    </div>
    <p v-if="wordPreferenceSyncMessage" class="dictionary-note" role="status">{{ wordPreferenceSyncMessage }}</p>
    <p v-if="collectionSyncMessage" class="dictionary-note" role="status">{{ collectionSyncMessage }}</p>
    <p v-if="selecting" class="dictionary-note">Выбор сбрасывается при изменении поиска или фильтров.</p>
    <Alert v-if="message || warning" :variant="warning ? 'warning' : 'info'" class="dictionary-result">
      <span role="status">{{ message }} {{ warning }}</span>
      <Button v-if="undo.length" type="button" variant="outline" @click="undoBulk">Отменить</Button>
    </Alert>

    <section class="dictionary-panel" :aria-label="topic ? 'Слова темы' : 'Общий словарь'">
      <p class="dictionary-result-count" role="status">Найдено слов: {{ visibleEntries.length }}</p>
      <DictionaryRows v-if="visibleEntries.length" :entries="visibleEntries" :selection="selection" :selecting="selecting"
        :can-manage="canManage()" @select="selectWord" @settings="openWordSettings" />
      <p v-else class="dictionary-empty">Ничего не найдено. Измените запрос или фильтры.</p>
    </section>
    <DictionaryBulkActions v-if="selecting" ref="bulk-dialog" :count="selection.size" :options-count="visibleEntries.length"
      :collections="collections" :preferred-target-id="preferredTargetId" :current-collection="currentCollection"
      @select-all="selection = new Set(visibleIds)" @clear="clearSelection" @finish="finishAndFocus"
      @open="openBulk" @apply="applyBulk" @resize="bulkHeight = $event" />
    <WordPreferenceDialog ref="word-preference-dialog" :word="selected?.greek ?? ''" :frequency="selected?.frequency ?? 'normal'"
      :progress="selected ? progress[selected.greek] : undefined" :now="now" :new-word="selected?.newWord"
      :prioritized="selected?.prioritized" v-on="wordActions" />
  </div>
</template>
