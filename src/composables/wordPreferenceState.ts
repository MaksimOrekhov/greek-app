import { computed, shallowRef } from 'vue'
import { getBrowserStorage } from '../lib/studyPlanStorage'
import { canonicalWordId, type IntroductionsByWord, type ProgressByWord } from '../lib/studyRules'
import { readWordPreferences, writeWordPreferences } from '../lib/wordPreferenceStorage'
import {
  mergeWordPreference, nextPreferenceField, type WordFrequency, type WordPreference, type WordPreferences,
} from '../lib/wordPreferences'

let activeUserId: string | null = null
export const wordPreferences = shallowRef<WordPreferences>(readWordPreferences(getBrowserStorage(), null))
export const wordPreferenceSyncStatus = shallowRef<'synced' | 'local' | 'legacy'>('synced')
export const wordPreferenceSyncMessage = computed(() => ({
  synced: '',
  local: 'Настройки слов сохранены на устройстве. Синхронизация ожидается.',
  legacy: 'Синхронизация настроек слов пока недоступна. Они сохранены на устройстве.',
}[wordPreferenceSyncStatus.value]))

export function activateWordPreferences(userId: string | null) {
  activeUserId = userId
  wordPreferences.value = readWordPreferences(getBrowserStorage(), userId)
  wordPreferenceSyncStatus.value = 'synced'
}

function mergeSnapshots(local: WordPreferences, incoming: WordPreferences): WordPreferences {
  const merged = new Map(Object.entries(local))
  for (const [id, entry] of Object.entries(incoming)) {
    const key = canonicalWordId(id)
    merged.set(key, mergeWordPreference(merged.get(key), entry))
  }
  return Object.fromEntries(merged)
}

export function mergeWordPreferences(incoming: WordPreferences = {}) {
  const storage = getBrowserStorage()
  const stored = readWordPreferences(storage, activeUserId)
  const merged = mergeSnapshots(mergeSnapshots(wordPreferences.value, stored), incoming)
  if (JSON.stringify(merged) !== JSON.stringify(wordPreferences.value)) wordPreferences.value = merged
  if (JSON.stringify(merged) !== JSON.stringify(stored)) writeWordPreferences(storage, activeUserId, merged)
  return merged
}

export function setWordFrequency(id: string, value: WordFrequency) {
  const preferences = mergeWordPreferences()
  const previous = preferences[id]?.frequency
  if ((previous?.value ?? 'normal') === value) return undefined
  const field = nextPreferenceField(value, previous, Date.now(), crypto.randomUUID())
  mergeWordPreferences({ [id]: { frequency: field } })
  return field
}

export function setWordPriority(id: string, enabled: boolean) {
  const preferences = mergeWordPreferences()
  const previous = preferences[id]?.priority
  if ((previous?.value != null) === enabled) return false
  const now = Date.now()
  mergeWordPreferences({ [id]: { priority: nextPreferenceField(enabled ? now : null, previous, now, crypto.randomUUID()) } })
  return true
}

export function clearIntroducedPriorities(introductions: IntroductionsByWord, progress: ProgressByWord) {
  const resets = Object.entries(wordPreferences.value).flatMap(([id, preference]): [string, WordPreference][] => {
    const previous = preference.priority
    if (previous?.value == null || (introductions[id] === undefined && !progress[id])) return []
    return [[id, { priority: nextPreferenceField(null, previous, Date.now(), crypto.randomUUID()) }]]
  })
  if (resets.length) mergeWordPreferences(Object.fromEntries(resets))
  return resets.length > 0
}
