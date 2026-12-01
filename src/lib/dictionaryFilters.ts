import { PART_OF_SPEECH_LABELS, type PartOfSpeech, type WordCard } from '../data/words.ts'
import { normalizeSearchText } from './searchNormalization.ts'
import type { WordFrequency } from './wordPreferences.ts'
import type { ThemeKey } from './studyCollections.ts'

export const DICTIONARY_STATUSES = {
  new: 'Новое', learning: 'В процессе', due: 'Повторить', learned: 'Выучено',
} as const
export interface DictionaryFilters {
  partOfSpeech: PartOfSpeech | 'all'
  status: keyof typeof DICTIONARY_STATUSES | 'all'
  frequency: WordFrequency | 'all' | 'priority'
  theme: ThemeKey | 'all'
}
export const defaultDictionaryFilters = (): DictionaryFilters => ({ partOfSpeech: 'all', status: 'all', frequency: 'all', theme: 'all' })

export interface DictionaryEntry extends WordCard {
  status: keyof typeof DICTIONARY_STATUSES
  frequency: WordFrequency
  prioritized: boolean
}

function searchableFields(word: WordCard) {
  return [word.greek, word.transliteration, word.russian, word.category,
    ...word.partOfSpeech.map(type => PART_OF_SPEECH_LABELS[type])].map(normalizeSearchText)
}

export function indexDictionaryWords(words: readonly WordCard[]) {
  return new Map(words.map(word => [word.greek, searchableFields(word)]))
}

export function matchingDictionaryEntries<T extends DictionaryEntry>(entries: readonly T[], filter: DictionaryFilters,
  search: string, themeIds?: ReadonlySet<string>, index?: ReturnType<typeof indexDictionaryWords>) {
  const query = normalizeSearchText(search)
  return entries.filter(entry => {
    if (filter.status !== 'all' && entry.status !== filter.status) return false
    if (filter.partOfSpeech !== 'all' && !entry.partOfSpeech.includes(filter.partOfSpeech)) return false
    if (filter.theme !== 'all' && !themeIds?.has(entry.greek)) return false
    const frequency = filter.frequency === 'priority' ? entry.prioritized && entry.frequency !== 'paused'
      : filter.frequency === 'all' || entry.frequency === filter.frequency
    return frequency && (!query || (index?.get(entry.greek) ?? searchableFields(entry)).some(value => value.includes(query)))
  })
}
