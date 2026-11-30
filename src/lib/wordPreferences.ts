import { formatInterval, type WordProgress } from './studyRules.ts'

export const WORD_FREQUENCIES = {
  often: { label: 'Чаще', description: 'Сокращённый интервал' },
  normal: { label: 'Обычно', description: 'Стандартное расписание' },
  rare: { label: 'Реже', description: 'Увеличенный интервал после закрепления' },
  paused: { label: 'Не повторять', description: 'Исключить из автоматического плана' },
} as const

export type WordFrequency = keyof typeof WORD_FREQUENCIES
export type PreferenceField<T> = { value: T; at: number; revision: string }
export interface WordPreference {
  frequency?: PreferenceField<WordFrequency>
  priority?: PreferenceField<number | null>
}
export type WordPreferences = Readonly<Record<string, WordPreference>>

const DAY_MS = 86_400_000

export function isWordFrequency(value: unknown): value is WordFrequency {
  return typeof value === 'string' && Object.hasOwn(WORD_FREQUENCIES, value)
}

export function effectiveInterval(baseDays: number, frequency: WordFrequency) {
  if (frequency === 'paused') return null
  if (baseDays === 0) return 0
  if (frequency === 'often') return Math.max(1, Math.ceil(baseDays / 2))
  if (frequency === 'rare' && baseDays >= 7) return Math.min(365, baseDays * 2)
  return baseDays
}

export function effectiveSchedule(progress: WordProgress, frequency: WordFrequency) {
  const intervalDays = effectiveInterval(progress.intervalDays, frequency)
  if (intervalDays === null) return null
  const dueAt = intervalDays === progress.intervalDays
    ? progress.dueAt : progress.lastReviewedAt + intervalDays * DAY_MS
  return { intervalDays, dueAt }
}

export function formatPreferenceDue(progress: WordProgress, frequency: WordFrequency, now: number) {
  const schedule = effectiveSchedule(progress, frequency)
  if (!schedule) return null
  const remaining = schedule.dueAt - now
  if (remaining <= 0) return '0 дней'
  if (remaining >= DAY_MS) return formatInterval(Math.ceil(remaining / DAY_MS))
  const minutes = Math.ceil(remaining / 60_000)
  const hours = Math.floor(minutes / 60)
  if (!hours) return `${minutes} мин`
  const rest = minutes % 60
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`
}

export function wordFrequency(preferences: WordPreferences, id: string): WordFrequency {
  return preferences[id]?.frequency?.value ?? 'normal'
}

export function comparePreferenceVersion(a: PreferenceField<unknown>, b: PreferenceField<unknown>) {
  return a.at - b.at || Number(a.revision > b.revision) - Number(a.revision < b.revision)
}

function newerField<T>(a?: PreferenceField<T>, b?: PreferenceField<T>) {
  if (!a || !b) return a ?? b
  const order = comparePreferenceVersion(a, b)
  // The server can clear an obsolete priority when an introduction is already known.
  return order < 0 || (order === 0 && b.value === null) ? b : a
}

export function mergeWordPreference(a: WordPreference | undefined, b: WordPreference): WordPreference {
  return { frequency: newerField(a?.frequency, b.frequency), priority: newerField(a?.priority, b.priority) }
}

export function isPreferenceVersion(value: unknown): value is PreferenceField<unknown> {
  const field = value as Partial<PreferenceField<unknown>> | null
  return !!field && Number.isSafeInteger(field.at) && field.at! > 0 && field.at! <= 8.64e15
    && typeof field.revision === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(field.revision)
}

export function sanitizeWordPreference(value: unknown): WordPreference {
  const item = value as Partial<WordPreference> | null
  const frequency = item?.frequency
  const priority = item?.priority
  return {
    frequency: isPreferenceVersion(frequency) && isWordFrequency(frequency.value) ? frequency : undefined,
    priority: isPreferenceVersion(priority) && (priority.value === null
      || typeof priority.value === 'number' && Number.isSafeInteger(priority.value) && priority.value > 0 && priority.value <= priority.at)
      ? priority : undefined,
  }
}

export function nextPreferenceField<T>(value: T, previous: PreferenceField<unknown> | undefined, now: number, revision: string): PreferenceField<T> {
  return { value, at: Math.max(now, (previous?.at ?? 0) + 1), revision }
}

export function pendingPreferenceChanges(local: WordPreferences, remote: WordPreferences): [string, WordPreference][] {
  return Object.entries(local).flatMap(([id, value]) => {
    const synced = remote[id]
    const frequency = value.frequency && (!synced?.frequency || comparePreferenceVersion(value.frequency, synced.frequency) > 0)
      ? value.frequency : undefined
    const priority = value.priority && (!synced?.priority || comparePreferenceVersion(value.priority, synced.priority) > 0)
      ? value.priority : undefined
    return frequency || priority ? [[id, { frequency, priority }]] : []
  })
}

export type WordPreferenceEdit = { frequency: WordFrequency } | { priority: boolean }
export interface WordPreferenceUndo {
  id: string
  field: 'frequency' | 'priority'
  changed: PreferenceField<WordFrequency | number | null>
  previous: WordFrequency | number | null
}

export function batchWordPreferenceChanges(current: WordPreferences, ids: Iterable<string>, edit: WordPreferenceEdit,
  now: number, revision: () => string) {
  const patches: [string, WordPreference][] = []
  const undo: WordPreferenceUndo[] = []
  for (const id of new Set(ids)) {
    if ('frequency' in edit) {
      const previous = current[id]?.frequency
      if ((previous?.value ?? 'normal') === edit.frequency) continue
      const changed = nextPreferenceField(edit.frequency, previous, now, revision())
      patches.push([id, { frequency: changed }])
      undo.push({ id, field: 'frequency', changed, previous: previous?.value ?? 'normal' })
    } else {
      const previous = current[id]?.priority
      if ((previous?.value != null) === edit.priority) continue
      const changed = nextPreferenceField(edit.priority ? now : null, previous, now, revision())
      patches.push([id, { priority: changed }])
      undo.push({ id, field: 'priority', changed, previous: previous?.value ?? null })
    }
  }
  return { patches: Object.fromEntries(patches), undo }
}

function nextRevision(revision: string) {
  const next = (BigInt('0x' + revision.replaceAll('-', '')) + 1n).toString(16).padStart(32, '0')
  if (next.length !== 32) return null
  return [next.slice(0, 8), next.slice(8, 12), next.slice(12, 16), next.slice(16, 20), next.slice(20)].join('-')
}

export function undoWordPreferenceChanges(current: WordPreferences, undo: readonly WordPreferenceUndo[],
  canRestorePriority: (id: string) => boolean) {
  return Object.fromEntries(undo.flatMap(({ id, field, changed, previous }): [string, WordPreference][] => {
    const currentField = current[id]?.[field]
    if (!currentField || comparePreferenceVersion(currentField, changed) !== 0 || currentField.value !== changed.value) return []
    const revision = nextRevision(changed.revision)
    if (!revision) return []
    // An undo only succeeds directly after its own revision. Subsequent edits
    // still win on reconnect even if the undo happened offline.
    const version = { at: changed.at, revision }
    if (field === 'frequency' && isWordFrequency(previous)) return [[id, { frequency: { ...version, value: previous } }]]
    if (field === 'priority' && (previous === null || typeof previous === 'number' && canRestorePriority(id))) {
      return [[id, { priority: { ...version, value: previous } }]]
    }
    return []
  }))
}
