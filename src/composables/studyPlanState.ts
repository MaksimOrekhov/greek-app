import { shallowRef } from 'vue'
import {
  DAY_MS, isStudyReview, latestStudySettings, mergeExtraBudget, studyDay,
  type StudyReviewRecord, type StudySettings,
} from '../lib/dailyStudy'
import {
  getBrowserStorage, mergeStudyRecords, readExtraBudget, readStudyReviews, readStudySettings,
  saveStudySettings, studyScopeKey, writeLocalValue,
} from '../lib/studyPlanStorage'

export type StudyProfileStatus = 'loading' | 'ready' | 'error'

export const planUserId = shallowRef<string | null>(null)
export const planStorageScope = shallowRef(studyScopeKey(null))
export const studySettings = shallowRef(readStudySettings(getBrowserStorage(), planStorageScope.value))
export const studyReviews = shallowRef(readStudyReviews(getBrowserStorage(), planStorageScope.value))
export const extraBudget = shallowRef<{ day: string; value: number } | null>(null)
export const planSyncPending = shallowRef(false)
export const volatileReviewIds = new Set<string>()

export function activateStudyPlan(userId: string | null) {
  if (planUserId.value === userId) return
  const scope = studyScopeKey(userId)
  studySettings.value = readStudySettings(getBrowserStorage(), scope)
  studyReviews.value = readStudyReviews(getBrowserStorage(), scope)
  extraBudget.value = null
  volatileReviewIds.clear()
  planSyncPending.value = false
  planStorageScope.value = scope
  planUserId.value = userId
}

export function refreshStudyStorage(now: number) {
  const scope = planStorageScope.value
  const storage = getBrowserStorage()
  const settings = readStudySettings(storage, scope)
  studySettings.value = latestStudySettings(studySettings.value, settings)
  studyReviews.value = mergeStudyRecords(studyReviews.value.values(), readStudyReviews(storage, scope).values())
  for (const id of volatileReviewIds) {
    const record = studyReviews.value.get(id)
    if (record && writeLocalValue(storage, scope + 'review:' + id, record)) volatileReviewIds.delete(id)
  }
  const day = studyDay(now, studySettings.value.timeZone)
  const value = readExtraBudget(storage, scope, day)
  extraBudget.value = { day, value: Math.max(value, extraBudget.value?.day === day ? extraBudget.value.value : 0) }
}

export function updateStudySettings(next: StudySettings, confirmedZone?: string) {
  const latest = latestStudySettings(studySettings.value, next)
  studySettings.value = saveStudySettings(getBrowserStorage(), planStorageScope.value, latest, confirmedZone)
}

export function updateExtraBudget(day: string, requested: number) {
  const storage = getBrowserStorage()
  const key = planStorageScope.value + 'extra:'
  const stored = readExtraBudget(storage, planStorageScope.value, day)
  const current = extraBudget.value?.day === day ? extraBudget.value.value : 0
  const value = mergeExtraBudget(mergeExtraBudget(stored, current), requested)
  extraBudget.value = { day, value }
  writeLocalValue(storage, key + day, value)
}

export function recordStudyReview(record: StudyReviewRecord) {
  const storage = getBrowserStorage()
  if (!writeLocalValue(storage, planStorageScope.value + 'review:' + record.id, record)) {
    volatileReviewIds.add(record.id)
  }
  const next = new Map(studyReviews.value)
  next.set(record.id, record)
  studyReviews.value = next
}

export function confirmStudyReviews(records: Iterable<unknown>, durableProgress: boolean) {
  const next = new Map(studyReviews.value)
  const storage = getBrowserStorage()
  const scope = planStorageScope.value
  const cutoff = Date.now() - 7 * DAY_MS
  for (const record of records) {
    if (!isStudyReview(record)) continue
    const item = next.get(record.id)
    if (item?.progress && !durableProgress) continue
    writeLocalValue(storage, scope + 'review:' + record.id, record)
    next.set(record.id, record)
  }
  for (const [id, record] of next) {
    if (record.progress || record.at >= cutoff) continue
    try { storage?.removeItem(scope + 'review:' + id) } catch { /* Keep history available in memory. */ }
    next.delete(id)
  }
  studyReviews.value = next
}
