import { canonicalWordId, type IntroductionsByWord, type ProgressByWord, type WordProgress } from './studyRules.ts'
import { effectiveSchedule, wordFrequency, type WordPreferences } from './wordPreferences.ts'
import type { ThemePriorities } from './studyCollections.ts'

export const DAY_MS = 86_400_000
export const EXTRA_REVIEWS = 10

export const DEFAULT_STUDY_LIMITS = { reviewLimit: 30, newLimit: 5, adaptive: true }
export type StudyLimits = typeof DEFAULT_STUDY_LIMITS
export type PlanMode = 'today' | 'review' | 'new' | 'retry'

export interface StudySettings extends StudyLimits {
  timeZone: string
  updatedAt: number
  revision: string
}

export interface StudyReview {
  id: string
  wordId: string
  at: number
  day: string
  kind: 'primary' | 'retry' | 'initial'
}

export interface StudyReviewRecord extends StudyReview {
  progress?: WordProgress
}

interface PortionPosition {
  day: string
  ids: string[]
  position: number
  lastRatingId?: string
}

export type PrimaryPortion = PortionPosition & { mode: Exclude<PlanMode, 'retry'> }
export type DailyPortion = PrimaryPortion | (PortionPosition & { mode: 'retry'; resume?: PrimaryPortion })

const formatters = new Map<string, Intl.DateTimeFormat>()

export function studyDay(at: number, timeZone: string) {
  let formatter = formatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone, calendar: 'gregory', numberingSystem: 'latn',
      year: 'numeric', month: '2-digit', day: '2-digit',
    })
    formatters.set(timeZone, formatter)
  }
  const parts = formatter.formatToParts(at)
  const part = (type: string) => parts.find((item) => item.type === type)?.value
  return [part('year'), part('month'), part('day')].join('-')
}

export function defaultStudySettings(timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): StudySettings {
  return { ...DEFAULT_STUDY_LIMITS, timeZone, updatedAt: 0, revision: '00000000-0000-0000-0000-000000000000' }
}

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
export const isStudyDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)

export function isStudySettings(value: unknown): value is StudySettings {
  const item = value as Partial<StudySettings> | null
  if (!item || !Number.isInteger(item.reviewLimit) || item.reviewLimit! < 10 || item.reviewLimit! > 200
    || item.reviewLimit! % 5 !== 0 || !Number.isInteger(item.newLimit) || item.newLimit! < 0 || item.newLimit! > 30
    || typeof item.adaptive !== 'boolean' || typeof item.timeZone !== 'string'
    || typeof item.revision !== 'string' || !uuidPattern.test(item.revision)
    || !Number.isSafeInteger(item.updatedAt) || item.updatedAt! < 0 || item.updatedAt! > 8.64e15) return false
  try { studyDay(0, item.timeZone); return true } catch { return false }
}

export function latestStudySettings(local: StudySettings, remote: StudySettings) {
  return remote.updatedAt > local.updatedAt
    || (remote.updatedAt === local.updatedAt && remote.revision > local.revision) ? remote : local
}

export function isStudyReview(value: unknown): value is StudyReview {
  const item = value as Partial<StudyReview> | null
  return !!item && typeof item.id === 'string' && uuidPattern.test(item.id)
    && typeof item.wordId === 'string' && item.wordId.length > 0 && item.wordId.length <= 256
    && Number.isSafeInteger(item.at) && item.at! > 0 && item.at! <= 8.64e15 && isStudyDay(item.day)
    && (item.kind === 'primary' || item.kind === 'retry' || item.kind === 'initial')
}

export function isRetry(progress: WordProgress, day: string, timeZone: string) {
  return studyDay(progress.lastReviewedAt, timeZone) === day
}

export function classifyReview(previous: WordProgress | undefined, introducedAt: number | undefined,
  day: string, timeZone: string, alreadyCounted: boolean): StudyReview['kind'] {
  if (!previous) return 'initial'
  const introduction = introducedAt ?? previous.introducedAt
  if (alreadyCounted || isRetry(previous, day, timeZone)
    || (introduction !== undefined && studyDay(introduction, timeZone) === day)) return 'retry'
  return 'primary'
}

export function completedReviews(reviews: Iterable<StudyReview>, day: string, timeZone: string, introductions: IntroductionsByWord) {
  const completed = new Set<string>()
  for (const review of reviews) {
    if (review.kind !== 'primary' || studyDay(review.at, timeZone) !== day) continue
    const wordId = canonicalWordId(review.wordId)
    const introduction = introductions[wordId]
    if (introduction !== undefined && studyDay(introduction, timeZone) === day) continue
    completed.add(wordId)
  }
  return completed
}

export function nextExtraBudget(goal: number, extra: number, completed: number) {
  return Math.max(extra, completed - goal) + EXTRA_REVIEWS
}

export function mergeExtraBudget(local: number, remote: number) {
  return Math.max(local, remote)
}

export function dailyAvailability(wordIds: readonly string[], progress: ProgressByWord, introductions: IntroductionsByWord,
  completed: ReadonlySet<string>, settings: StudySettings, extra: number, now: number, preferences: WordPreferences = {},
  theme: { priorities?: ThemePriorities; ids?: ReadonlySet<string> } = {}) {
  const day = studyDay(now, settings.timeZone)
  const goal = settings.reviewLimit + extra
  const remainingReviews = Math.max(0, goal - completed.size)
  const primary = []
  const retries = []
  const unfinished = []
  const unseen: { id: string; tier: number; queuedAt: number }[] = []
  let newCount = 0
  let globalPrimaryCount = 0
  let deferred = 0
  for (const id of new Set(wordIds)) {
    const item = progress[id]
    const introduced = introductions[id] ?? item?.introducedAt
    const introducedToday = introduced !== undefined && studyDay(introduced, settings.timeZone) === day
    if (introducedToday) newCount++
    const frequency = wordFrequency(preferences, id)
    if (frequency === 'paused') continue
    const inScope = !theme.ids || theme.ids.has(id)
    if (!item) {
      if (!inScope) continue
      if (introduced !== undefined) unfinished.push(id)
      else {
        const queuedAt = preferences[id]?.priority?.value
        const priority = theme.priorities?.get(id)
        if (!theme.ids && priority === 'later' && queuedAt == null && frequency !== 'often') {
          deferred++
          continue
        }
        const tier = queuedAt != null ? 0 : frequency === 'often' ? 1
          : frequency === 'rare' ? 4 : priority === 'focus' ? 2 : 3
        unseen.push({ id, tier, queuedAt: queuedAt ?? 0 })
      }
    } else if (effectiveSchedule(item, frequency)!.dueAt <= now) {
      if (completed.has(id) || introducedToday || isRetry(item, day, settings.timeZone)) {
        if (inScope) retries.push(id)
      } else {
        globalPrimaryCount++
        if (inScope) primary.push(id)
      }
    }
  }
  const newPaused = settings.adaptive && globalPrimaryCount > remainingReviews && unseen.length > 0 && newCount < settings.newLimit
  const fresh = newPaused ? [] : unseen.sort((a, b) => a.tier - b.tier || a.queuedAt - b.queuedAt)
    .slice(0, Math.max(0, settings.newLimit - newCount)).map(({ id }) => id)
  return { goal, remainingReviews, globalPrimaryCount, primary, retries, unfinished, fresh, newPaused, newCount,
    newDeferred: deferred > 0 && unseen.length === 0, due: primary.length + retries.length }
}

type Availability = ReturnType<typeof dailyAvailability>

function compareId(left: string, right: string) {
  return left < right ? -1 : Number(left > right)
}

export function prioritizeReviews(ids: readonly string[], progress: ProgressByWord, limit: number, now: number, preferences: WordPreferences = {}) {
  const ranked = [...new Set(ids)].flatMap((id) => {
    const item = progress[id]
    const frequency = wordFrequency(preferences, id)
    const schedule = item && effectiveSchedule(item, frequency)
    if (!schedule || schedule.dueAt > now) return []
    const overdue = (now - schedule.dueAt) / DAY_MS
    const interval = Math.max(1, schedule.intervalDays)
    const sinceReview = Math.max(0, now - item.lastReviewedAt) / DAY_MS
    const recentLapse = item.lapses > 0 && item.repetitions <= 1 ? Math.exp(-sinceReview / 14) : 0
    const score = 2 * Math.log1p(overdue / interval) + 3 / Math.sqrt(interval)
      + 0.5 * Math.log1p(overdue) + recentLapse + (frequency === 'often' ? 0.25 : 0)
    return [{ id, dueAt: schedule.dueAt, score }]
  })
  const size = Math.min(limit, ranked.length)
  const oldestFirst = (left: typeof ranked[number], right: typeof ranked[number]) =>
    left.dueAt - right.dueAt || compareId(left.id, right.id)
  const reserved = ranked.sort(oldestFirst).slice(0, Math.ceil(size / 5))
  const reservedIds = new Set(reserved.map(({ id }) => id))
  const prioritized = ranked.filter(({ id }) => !reservedIds.has(id))
    .sort((left, right) => right.score - left.score || oldestFirst(left, right))
    .slice(0, size - reserved.length)
  return [...reserved, ...prioritized].map(({ id }) => id)
}

export function planWordIds(mode: PlanMode, available: Availability, progress: ProgressByWord, now: number, preferences: WordPreferences = {}) {
  const reviews = () => prioritizeReviews(available.primary, progress, available.remainingReviews, now, preferences)
  if (mode === 'retry') {
    const dueAt = (id: string) => effectiveSchedule(progress[id], wordFrequency(preferences, id))!.dueAt
    return [...available.retries].sort((a, b) => dueAt(a) - dueAt(b) || compareId(a, b))
  }
  if (mode === 'review') return reviews()
  const newWords = [...available.unfinished, ...available.fresh]
  return mode === 'new' ? newWords : [...reviews(), ...newWords]
}

export function shuffleRemaining(portion: DailyPortion, random = Math.random): DailyPortion {
  const { position, ids } = portion
  const result = [...ids]
  for (let index = result.length - 1; index > position; index--) {
    const other = position + Math.floor(random() * (index - position + 1))
    ;[result[index], result[other]] = [result[other], result[index]]
  }
  if (result.length > position + 1 && result.slice(position).every((id, index) => id === ids[position + index])) {
    ;[result[position], result[position + 1]] = [result[position + 1], result[position]]
  }
  return { ...portion, ids: result }
}
