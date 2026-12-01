import {
  defaultStudySettings, isStudyDay, isStudyReview, isStudySettings, latestStudySettings,
  type DailyPortion, type StudyReviewRecord, type StudySettings,
} from './dailyStudy.ts'

const PREFIX = 'greek-flashcards:study-plan:v1'
export const studyScopeKey = (userId: string | null) => `${PREFIX}:${userId ? `user:${userId}` : 'guest'}:`

export function readLocalValue(storage: Storage | undefined, key: string): unknown {
  try { return JSON.parse(storage?.getItem(key) ?? 'null') } catch { return null }
}

export function writeLocalValue(storage: Storage | undefined, key: string, value: unknown) {
  try {
    if (!storage) return false
    storage.setItem(key, JSON.stringify(value))
    return true
  } catch { return false }
}

export function getBrowserStorage() {
  try { return globalThis.localStorage } catch { return undefined }
}

export function readStudySettings(storage: Storage | undefined, scope: string): StudySettings {
  const value = readLocalValue(storage, scope + 'settings')
  if (isStudySettings(value)) return value
  const defaults = defaultStudySettings()
  writeLocalValue(storage, scope + 'settings', defaults)
  return defaults
}

export function readExtraBudget(storage: Storage | undefined, scope: string, day: string) {
  const value = readLocalValue(storage, scope + 'extra:' + day)
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647 ? value : 0
}

function parsePortion(value: unknown): DailyPortion | null {
  const item = value as Partial<DailyPortion> | null
  if (!item || !isStudyDay(item.day) || !['today', 'review', 'new', 'retry'].includes(item.mode ?? '')
    || !Array.isArray(item.ids) || item.ids.some((id) => typeof id !== 'string')
    || new Set(item.ids).size !== item.ids.length || !Number.isInteger(item.position)
    || item.position! < 0 || item.position! > item.ids.length) return null
  const { day, mode, ids, position } = item as DailyPortion
  const lastRatingId = typeof item.lastRatingId === 'string' ? item.lastRatingId : undefined
  return lastRatingId ? { day, mode, ids, position, lastRatingId } : { day, mode, ids, position }
}

export function readPortion(storage: Storage | undefined, scope: string): DailyPortion | null {
  const value = readLocalValue(storage, scope + 'portion')
  const portion = parsePortion(value)
  if (portion?.mode !== 'retry') return portion
  const resume = parsePortion((value as { resume?: unknown }).resume)
  if (resume && resume.mode !== 'retry' && resume.day === portion.day) return { ...portion, resume }
  return portion
}

export function mergeStudyRecords(local: Iterable<StudyReviewRecord>, remote: Iterable<StudyReviewRecord>) {
  const merged = new Map<string, StudyReviewRecord>()
  for (const item of [...local, ...remote]) {
    const present = merged.get(item.id)
    if (!present || item.progress) merged.set(item.id, item)
  }
  return merged
}

export function readStudyReviews(storage: Storage | undefined, scope: string) {
  const prefix = scope + 'review:'
  const records = new Map<string, StudyReviewRecord>()
  try {
    for (let index = 0; storage && index < storage.length; index++) {
      const key = storage.key(index)
      if (!key?.startsWith(prefix)) continue
      const item = readLocalValue(storage, key)
      if (!isStudyReview(item)) continue
      const progress = (item as StudyReviewRecord).progress
      if (progress && (progress.reviewId !== item.id || progress.lastReviewedAt !== item.at
        || !Number.isFinite(progress.dueAt) || !Number.isFinite(progress.introducedAt)
        || ![progress.intervalDays, progress.lapses, progress.repetitions].every((n) => Number.isSafeInteger(n) && n >= 0))) continue
      records.set(item.id, item)
    }
  } catch { /* Storage may be unavailable. */ }
  return records
}

export function saveStudySettings(storage: Storage | undefined, scope: string, settings: StudySettings, confirmedZone?: string) {
  const current = readStudySettings(storage, scope)
  const next = { ...latestStudySettings(current, settings), timeZone: confirmedZone ?? current.timeZone }
  writeLocalValue(storage, scope + 'settings', next)
  return next
}
