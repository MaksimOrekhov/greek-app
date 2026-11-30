import { canonicalWordId } from './studyRules.ts'
import {
  mergeWordPreference, pendingPreferenceChanges, sanitizeWordPreference, type WordPreference, type WordPreferences,
} from './wordPreferences.ts'

export interface WordPreferenceRow {
  word_id: string
  frequency: string | null
  frequency_updated_ms: number | null
  frequency_revision: string | null
  priority_queued_ms: number | null
  priority_updated_ms: number | null
  priority_revision: string | null
}

export function preferencesFromCloud(rows: WordPreferenceRow[]): WordPreferences {
  const result = new Map<string, WordPreference>()
  for (const row of rows) {
    const preference = sanitizeWordPreference({
      frequency: { value: row.frequency, at: Number(row.frequency_updated_ms), revision: row.frequency_revision },
      priority: { value: row.priority_queued_ms === null ? null : Number(row.priority_queued_ms),
        at: Number(row.priority_updated_ms), revision: row.priority_revision },
    })
    if (!preference.frequency && !preference.priority) continue
    const key = canonicalWordId(row.word_id)
    result.set(key, mergeWordPreference(result.get(key), preference))
  }
  return Object.fromEntries(result)
}

export function preferenceRows(local: WordPreferences, remote: WordPreferences): WordPreferenceRow[] {
  return pendingPreferenceChanges(local, remote).map(([id, value]) => ({
    word_id: id,
    frequency: value.frequency?.value ?? null,
    frequency_updated_ms: value.frequency?.at ?? null,
    frequency_revision: value.frequency?.revision ?? null,
    priority_queued_ms: value.priority?.value ?? null,
    priority_updated_ms: value.priority?.at ?? null,
    priority_revision: value.priority?.revision ?? null,
  }))
}

export async function synchronizePreferences(options: {
  read: () => Promise<WordPreferenceRow[]>
  send: (rows: WordPreferenceRow[]) => Promise<WordPreferenceRow[]>
  reconcile: (remote: WordPreferences) => WordPreferences
  onLoaded?: (preferences: WordPreferences) => void
  isActive: () => boolean
}) {
  if (!options.isActive()) return
  const remote = preferencesFromCloud(await options.read())
  if (!options.isActive()) return
  const local = options.reconcile(remote)
  options.onLoaded?.(local)
  const pending = preferenceRows(local, remote)
  for (let offset = 0; offset < pending.length; offset += 100) {
    const confirmed = await options.send(pending.slice(offset, offset + 100))
    if (!options.isActive()) return
    options.reconcile(preferencesFromCloud(confirmed))
  }
}
