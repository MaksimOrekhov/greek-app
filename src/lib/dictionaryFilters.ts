import { PART_OF_SPEECH_LABELS, type PartOfSpeech, type WordCard } from '../data/words.ts'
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

interface DictionaryEntry extends WordCard {
  status: keyof typeof DICTIONARY_STATUSES
  frequency: WordFrequency
  prioritized: boolean
}

export function matchingDictionaryEntries<T extends DictionaryEntry>(entries: readonly T[], filter: DictionaryFilters,
  search: string, themeIds?: ReadonlySet<string>) {
  const query = search.trim().toLocaleLowerCase('ru')
  return entries.filter(entry => {
    if (filter.status !== 'all' && entry.status !== filter.status) return false
    if (filter.partOfSpeech !== 'all' && !entry.partOfSpeech.includes(filter.partOfSpeech)) return false
    if (filter.theme !== 'all' && !themeIds?.has(entry.greek)) return false
    const frequency = filter.frequency === 'priority' ? entry.prioritized && entry.frequency !== 'paused'
      : filter.frequency === 'all' || entry.frequency === filter.frequency
    return frequency && (!query || [entry.greek, entry.transliteration, entry.russian, entry.category,
      ...entry.partOfSpeech.map(type => PART_OF_SPEECH_LABELS[type])].some(value => value.toLocaleLowerCase('ru').includes(query)))
  })
}
