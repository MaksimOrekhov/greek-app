import { readLocalValue, studyScopeKey, writeLocalValue } from './studyPlanStorage.ts'
import { canonicalWordId } from './studyRules.ts'
import { mergeWordPreference, sanitizeWordPreference, type WordPreferences, type WordPreference } from './wordPreferences.ts'

export function wordPreferenceStorageKey(userId: string | null) {
  return studyScopeKey(userId) + 'word-preferences'
}

export function readWordPreferences(storage: Storage | undefined, userId: string | null): WordPreferences {
  const raw = readLocalValue(storage, wordPreferenceStorageKey(userId))
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const entries = new Map<string, WordPreference>()
  for (const [id, value] of Object.entries(raw)) {
    if (!id || Array.from(id).length > 256) continue
    const entry = sanitizeWordPreference(value)
    if (!entry.frequency && !entry.priority) continue
    const key = canonicalWordId(id)
    entries.set(key, mergeWordPreference(entries.get(key), entry))
  }
  return Object.fromEntries(entries)
}

export function writeWordPreferences(storage: Storage | undefined, userId: string | null, preferences: WordPreferences) {
  return writeLocalValue(storage, wordPreferenceStorageKey(userId), preferences)
}
