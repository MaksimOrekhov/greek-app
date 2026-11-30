import { onMounted, onUnmounted, shallowRef } from 'vue'
import { canImportAnonymousProgress, formatInterval, mergeProgressSnapshots, nextInterval, normalizeIntroductionIds, normalizeProgressIds, type IntroductionsByWord, type ProgressByWord, type ReviewRating, type WordProgress } from '../lib/studyRules'

import { activateStudyPlan, confirmStudyReviews, recordStudyReview, refreshStudyStorage, studyReviews, volatileReviewIds } from './studyPlanState'
import { DAY_MS, type StudyReview } from '../lib/dailyStudy'
import { getBrowserStorage, readLocalValue, studyScopeKey, writeLocalValue } from '../lib/studyPlanStorage'
import { effectiveInterval, effectiveSchedule, wordFrequency } from '../lib/wordPreferences'
import { clearIntroducedPriorities, wordPreferences } from './wordPreferenceState'

export { formatInterval, nextInterval }
export type { ProgressByWord, ReviewRating, WordProgress }
export type WordLearningStatus = 'new' | 'learning' | 'due' | 'learned'

const STORAGE_KEY = 'greek-flashcards:spaced-repetition:v1'
const ANONYMOUS_IMPORT_KEY = 'greek-flashcards:spaced-repetition:anonymous-imported'
const INTRODUCTIONS_KEY = 'greek-flashcards:word-introductions:v1'
const MINUTE = 60_000
const accountKey = (key: string, userId: string) => `${key}:user:${userId}`
const profileCacheKey = (userId: string) => studyScopeKey(userId) + 'profile-loaded'

function isWordProgress(value: unknown): value is WordProgress {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<WordProgress>
  return Number.isFinite(item.dueAt)
    && Number.isFinite(item.intervalDays)
    && Number.isFinite(item.repetitions)
    && Number.isFinite(item.lapses)
    && Number.isFinite(item.lastReviewedAt)
    && item.intervalDays! >= 0
    && item.repetitions! >= 0
    && item.lapses! >= 0
    && (item.introducedAt === undefined || Number.isFinite(item.introducedAt))
    && (item.reviewId === undefined || typeof item.reviewId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(item.reviewId))
}

function readProgress(key: string): ProgressByWord {
  try {
    const stored = localStorage.getItem(key)
    if (!stored) return {}
    const parsed: unknown = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const normalized = normalizeProgressIds(Object.fromEntries(Object.entries(parsed).filter(([, item]) => isWordProgress(item))))
    if (Object.keys(normalized).length !== Object.keys(parsed).length || Object.keys(normalized).some((wordId) => !(wordId in parsed))) {
      try { localStorage.setItem(key, JSON.stringify(normalized)) } catch { /* Keep the normalized progress available in memory. */ }
    }
    return normalized
  } catch {
    return {}
  }
}

const progress = shallowRef<ProgressByWord>(readProgress(STORAGE_KEY))
function readIntroductions(key: string): IntroductionsByWord {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const normalized = normalizeIntroductionIds(Object.fromEntries(Object.entries(parsed).filter(([, value]) => Number.isFinite(value) && Number(value) > 0)) as IntroductionsByWord)
    if (Object.keys(normalized).length !== Object.keys(parsed).length || Object.keys(normalized).some((wordId) => !(wordId in parsed))) {
      try { localStorage.setItem(key, JSON.stringify(normalized)) } catch { /* Keep the normalized introductions available in memory. */ }
    }
    return normalized
  } catch { return {} }
}
function introductionsFromProgress(snapshot: ProgressByWord): IntroductionsByWord {
  return Object.fromEntries(Object.entries(snapshot).flatMap(([id, item]) => item.introducedAt ? [[id, item.introducedAt]] : []))
}
function mergeIntroductionMaps(...maps: IntroductionsByWord[]): IntroductionsByWord {
  const merged: IntroductionsByWord = {}
  for (const map of maps) for (const [id, timestamp] of Object.entries(map)) merged[id] = Math.min(merged[id] ?? timestamp, timestamp)
  return merged
}
const introductions = shallowRef<IntroductionsByWord>(mergeIntroductionMaps(introductionsFromProgress(progress.value), readIntroductions(INTRODUCTIONS_KEY)))
let activeStorageKey = STORAGE_KEY
let activeIntroductionsKey = INTRODUCTIONS_KEY
let scopedUserId: string | null = null

function persistableProgress(snapshot: ProgressByWord) {
  if (!volatileReviewIds.size) return snapshot
  const durable = readProgress(activeStorageKey)
  const next = { ...snapshot }
  for (const [wordId, item] of Object.entries(snapshot)) {
    if (!item.reviewId || !volatileReviewIds.has(item.reviewId)) continue
    if (durable[wordId]) next[wordId] = durable[wordId]
    else delete next[wordId]
  }
  return next
}

function saveProgress(nextProgress: ProgressByWord) {
  progress.value = nextProgress
  try {
    localStorage.setItem(activeStorageKey, JSON.stringify(persistableProgress(nextProgress)))
    return volatileReviewIds.size === 0
  } catch {
    return false // Keep the current session usable when browser storage is unavailable.
  }
}

export function persistProgressSnapshot() {
  return saveProgress(progress.value)
}

export function getUploadableProgress() {
  return persistableProgress(progress.value)
}

export function getProgressSnapshot(): ProgressByWord {
  return { ...progress.value }
}

export function checkAccountProfileCache(userId: string) {
  const storage = getBrowserStorage()
  const key = profileCacheKey(userId)
  const loaded = readLocalValue(storage, key)
  if (loaded === false) return false
  const progressKey = accountKey(STORAGE_KEY, userId)
  const introductionsKey = accountKey(INTRODUCTIONS_KEY, userId)
  if (loaded === true && [progressKey, introductionsKey].every((key) => {
    const snapshot = readLocalValue(storage, key)
    return snapshot !== null && typeof snapshot === 'object' && !Array.isArray(snapshot)
  })) return true

  // Earlier versions already cached account data. Check it before importing
  // guest work so an attempted first sign-in never creates its own cache proof.
  const legacyCache = loaded !== true
    && (Object.keys(readProgress(progressKey)).length > 0 || Object.keys(readIntroductions(introductionsKey)).length > 0)
  writeLocalValue(storage, key, legacyCache)
  return legacyCache
}

export function rememberLoadedAccountProfile(userId: string) {
  writeLocalValue(getBrowserStorage(), profileCacheKey(userId), true)
}

export function activateProgressScope(userId: string | null): ProgressByWord {
  activateStudyPlan(userId)
  scopedUserId = userId
  if (!userId) {
    activeStorageKey = STORAGE_KEY
    activeIntroductionsKey = INTRODUCTIONS_KEY
    progress.value = readProgress(STORAGE_KEY)
    introductions.value = mergeIntroductionMaps(introductionsFromProgress(progress.value), readIntroductions(INTRODUCTIONS_KEY))
    refreshLocalProgress()
    return getProgressSnapshot()
  }

  const accountStorageKey = accountKey(STORAGE_KEY, userId)
  const accountIntroductionsKey = accountKey(INTRODUCTIONS_KEY, userId)
  let accountProgress = readProgress(accountStorageKey)
  let accountIntroductions = readIntroductions(accountIntroductionsKey)
  accountIntroductions = mergeIntroductionMaps(accountIntroductions, introductionsFromProgress(accountProgress))
  try {
    const importOwner = localStorage.getItem(ANONYMOUS_IMPORT_KEY)
    if (canImportAnonymousProgress(importOwner, userId)) {
      const anonymousProgress = readProgress(STORAGE_KEY)
      for (const [wordId, item] of Object.entries(anonymousProgress)) {
        const existing = accountProgress[wordId]
        if (!existing || item.lastReviewedAt > existing.lastReviewedAt) accountProgress[wordId] = item
        else if (item.introducedAt !== undefined) accountProgress[wordId] = {
          ...existing,
          introducedAt: existing.introducedAt === undefined ? item.introducedAt : Math.min(existing.introducedAt, item.introducedAt),
        }
      }
      for (const [wordId, timestamp] of Object.entries(readIntroductions(INTRODUCTIONS_KEY))) {
        accountIntroductions[wordId] = Math.min(accountIntroductions[wordId] ?? timestamp, timestamp)
      }
      localStorage.setItem(accountStorageKey, JSON.stringify(accountProgress))
      localStorage.setItem(accountIntroductionsKey, JSON.stringify(accountIntroductions))
      localStorage.setItem(ANONYMOUS_IMPORT_KEY, userId)
    }
  } catch {
    // If storage is unavailable, keep the in-memory progress for this session.
  }

  activeStorageKey = accountStorageKey
  activeIntroductionsKey = accountIntroductionsKey
  progress.value = accountProgress
  introductions.value = accountIntroductions
  refreshLocalProgress()
  return getProgressSnapshot()
}

export function refreshLocalProgress(now = Date.now()) {
  refreshStudyStorage(now)
  const pending: ProgressByWord = {}
  const guestJournal = []
  for (const { progress: item, ...record } of studyReviews.value.values()) {
    if (!item) continue
    const existing = pending[record.wordId]
    if (!existing || item.lastReviewedAt > existing.lastReviewedAt
      || (item.lastReviewedAt === existing.lastReviewedAt && record.id > (existing.reviewId ?? ''))) {
      pending[record.wordId] = item
    }
    if (!scopedUserId) guestJournal.push(record)
  }
  const merged = mergeProgressSnapshots(mergeProgressSnapshots(progress.value, readProgress(activeStorageKey)), pending)
  const changed = JSON.stringify(merged) !== JSON.stringify(progress.value)
  if (changed || guestJournal.length) {
    const durable = saveProgress(merged)
    if (guestJournal.length && durable) confirmStudyReviews(guestJournal, true)
  }
  const next = mergeIntroductionMaps(introductions.value, readIntroductions(activeIntroductionsKey), introductionsFromProgress(merged))
  if (JSON.stringify(next) !== JSON.stringify(introductions.value)) mergeIntroductions(next)
  clearIntroducedPriorities(next, merged)
}

export function getIntroductionsSnapshot(): IntroductionsByWord { return { ...introductions.value } }

export function mergeIntroductions(remote: IntroductionsByWord): IntroductionsByWord {
  const merged = normalizeIntroductionIds(introductions.value)
  for (const [wordId, timestamp] of Object.entries(normalizeIntroductionIds(remote))) {
    if (Number.isFinite(timestamp) && timestamp > 0) merged[wordId] = Math.min(merged[wordId] ?? timestamp, timestamp)
  }
  introductions.value = merged
  try { localStorage.setItem(activeIntroductionsKey, JSON.stringify(merged)) } catch { /* local session remains usable */ }
  return { ...merged }
}

export function markWordIntroduced(wordId: string, timestamp = Date.now()) {
  if (introductions.value[wordId] !== undefined) return
  const next = { ...introductions.value, [wordId]: timestamp }
  introductions.value = next
  try {
    localStorage.setItem(activeIntroductionsKey, JSON.stringify(next))
    if (scopedUserId === null && localStorage.getItem(ANONYMOUS_IMPORT_KEY) === null) localStorage.setItem(ANONYMOUS_IMPORT_KEY, 'pending')
  } catch { /* local session remains usable */ }
  clearIntroducedPriorities(next, progress.value)
}

export function mergeProgress(remoteProgress: ProgressByWord): ProgressByWord {
  const merged = mergeProgressSnapshots(progress.value, remoteProgress)
  saveProgress(merged)
  mergeIntroductions(Object.fromEntries(Object.entries(merged).flatMap(([id, item]) => item.introducedAt ? [[id, item.introducedAt]] : [])))
  return getProgressSnapshot()
}

export function useSpacedRepetition() {
  const now = shallowRef(Date.now())
  let clock: number | undefined
  const refreshNow = () => { now.value = Date.now() }

  onMounted(() => {
    clock = window.setInterval(refreshNow, 30_000)
    window.addEventListener('focus', refreshNow)
    document.addEventListener('visibilitychange', refreshNow)
  })

  onUnmounted(() => {
    if (clock !== undefined) window.clearInterval(clock)
    window.removeEventListener('focus', refreshNow)
    document.removeEventListener('visibilitychange', refreshNow)
  })

  function getWordLearningStatus(wordId: string): WordLearningStatus {
    const item = progress.value[wordId]
    if (!item) return 'new'
    const schedule = effectiveSchedule(item, wordFrequency(wordPreferences.value, wordId))
    if (schedule && schedule.dueAt <= now.value) return 'due'
    if (item.intervalDays >= 21) return 'learned'
    return 'learning'
  }

  function getNextIntervalDays(wordId: string, rating: ReviewRating) {
    const base = nextInterval(rating, progress.value[wordId]?.intervalDays ?? 0)
    return effectiveInterval(base, wordFrequency(wordPreferences.value, wordId)) ?? base
  }

  function rateWord(wordId: string, rating: ReviewRating, review: StudyReview) {
    const previous = progress.value[wordId]
    const intervalDays = nextInterval(rating, previous?.intervalDays ?? 0)
    const dueAt = review.at + (rating === 'again' ? 10 * MINUTE : intervalDays * DAY_MS)
    const item = {
      dueAt,
      intervalDays,
      repetitions: rating === 'again' ? 0 : (previous?.repetitions ?? 0) + 1,
      lapses: (previous?.lapses ?? 0) + Number(rating === 'again'),
      lastReviewedAt: review.at,
      introducedAt: introductions.value[wordId] ?? previous?.introducedAt ?? previous?.lastReviewedAt ?? review.at,
      reviewId: review.id,
    }

    // Persist the whole action first. The snapshot can be recovered from it
    // even if the browser closes before either of the existing writes.
    recordStudyReview({ ...review, progress: item })
    markWordIntroduced(wordId, item.introducedAt)
    const durable = saveProgress({ ...progress.value, [wordId]: item })
    if (!scopedUserId && durable) confirmStudyReviews([review], true)
  }

  function nextDueDate(wordIds?: string[]) {
    const futureDates = (wordIds ?? Object.keys(progress.value)).flatMap((id) => {
      const item = progress.value[id]
      const schedule = item && effectiveSchedule(item, wordFrequency(wordPreferences.value, id))
      return schedule && schedule.dueAt > now.value ? [schedule.dueAt] : []
    })
    return futureDates.length ? Math.min(...futureDates) : null
  }

  return {
    progress,
    now,
    refreshNow,
    getWordLearningStatus,
    getNextIntervalDays,
    rateWord,
    nextDueDate,
    getProgressSnapshot,
    activateProgressScope,
    mergeProgress,
    introductions,
    markWordIntroduced,
    getIntroductionsSnapshot,
    mergeIntroductions,
  }
}
