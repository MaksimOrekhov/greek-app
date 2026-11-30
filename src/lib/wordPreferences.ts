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
  if (schedule.dueAt <= now) return 'Срок уже наступил'
  const minutes = Math.ceil((schedule.dueAt - now) / 60_000)
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor(minutes / 60) % 24
  const parts = []
  if (days) parts.push(formatInterval(days))
  if (hours) parts.push(`${hours} ч`)
  else if (minutes % 60) parts.push(`${minutes % 60} мин`)
  return `Через ${parts.join(' ')}`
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
