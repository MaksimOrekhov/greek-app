import { onMounted, onUnmounted, shallowRef } from 'vue'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { progressRow, syncDailyStudy } from '../lib/studyPlanSync'
import { getBrowserStorage, readExtraBudget } from '../lib/studyPlanStorage'
import {
  confirmStudyReviews, extraBudget, planStorageScope, planSyncPending, studyReviews,
  studySettings, updateExtraBudget, updateStudySettings, volatileReviewIds,
} from './studyPlanState'
import {
  activateProgressScope,
  getUploadableProgress,
  getIntroductionsSnapshot,
  mergeProgress,
  mergeIntroductions,
  persistProgressSnapshot,
  refreshLocalProgress,
  type ProgressByWord,
} from './useSpacedRepetition'

export type CloudStatus = 'local' | 'loading' | 'synced' | 'syncing' | 'link-sent' | 'error'

interface CloudWordProgress {
  word_id: string
  due_at: string
  interval_days: number
  repetitions: number
  lapses: number
  last_reviewed_at: string
  introduced_at: string | null
  review_id?: string | null
}

interface CloudIntroduction { word_id: string; first_introduced_at: string }

const user = shallowRef<User | null>(null)
const readyUserId = shallowRef<string | null>(null)
const status = shallowRef<CloudStatus>('local')
const errorMessage = shallowRef('')
let activeUserId: string | null | undefined
let sessionRevision = 0
let uploadQueue = Promise.resolve()
let retryTimer: number | undefined
let retryCount = 0

function scheduleRetry(userId: string, revision: number) {
  if (retryTimer !== undefined || retryCount >= 3 || revision !== sessionRevision) return
  const delay = 5_000 * 2 ** retryCount++
  retryTimer = window.setTimeout(() => {
    retryTimer = undefined
    if (navigator.onLine && revision === sessionRevision && user.value?.id === userId) void syncAccount(userId, revision)
  }, delay)
}

function fromCloud(rows: CloudWordProgress[]): ProgressByWord {
  return Object.fromEntries(rows.flatMap((row) => {
    const item = {
      dueAt: Date.parse(row.due_at),
      intervalDays: Number(row.interval_days),
      repetitions: Number(row.repetitions),
      lapses: Number(row.lapses),
      lastReviewedAt: Date.parse(row.last_reviewed_at),
      introducedAt: row.introduced_at ? Date.parse(row.introduced_at) : undefined,
      reviewId: row.review_id ?? undefined,
    }
    return Number.isFinite(item.dueAt) && Number.isFinite(item.lastReviewedAt)
      && Number.isFinite(item.intervalDays) && item.intervalDays >= 0
      && Number.isFinite(item.repetitions) && item.repetitions >= 0
      && Number.isFinite(item.lapses) && item.lapses >= 0
      && (item.introducedAt === undefined || Number.isFinite(item.introducedAt))
      ? [[row.word_id, item]]
      : []
  }))
}

function toCloud(userId: string) {
  return Object.entries(getUploadableProgress()).map(([wordId, item]) => progressRow(userId, wordId, item))
}

async function readCloudRows<T>(table: string, columns: string, userId: string, order: string, since?: number) {
  const client = supabase!
  const rows: T[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const query = client.from(table).select(columns).eq('user_id', userId)
    if (since !== undefined) query.gte('reviewed_at', new Date(since).toISOString())
    const { data, error } = await query.order(order).range(offset, offset + pageSize - 1)
    if (error) return { data: null, error }
    const page = (data ?? []) as unknown as T[]
    rows.push(...page)
    if (page.length < pageSize) return { data: rows, error: null }
  }
}

const progressColumns = 'word_id, due_at, interval_days, repetitions, lapses, last_reviewed_at, introduced_at, review_id'
const readCloudProgress = (userId: string) => readCloudRows<CloudWordProgress>('word_progress', progressColumns, userId, 'word_id')
const readCloudIntroductions = (userId: string) => readCloudRows<CloudIntroduction>('word_introductions', 'word_id, first_introduced_at', userId, 'word_id')

interface CloudStudyReview {
  action_id: string
  word_id: string
  reviewed_at: string
  study_day: string
  kind: 'primary' | 'retry' | 'initial'
}

let planQueue = Promise.resolve()
let planRetryTimer: number | undefined
let planRetryCount = 0

function syncPlan(userId: string, revision: number) {
  const client = supabase
  if (!client) return Promise.resolve()
  const isActive = () => revision === sessionRevision && user.value?.id === userId
  const run = async () => {
    if (!isActive()) return
    refreshLocalProgress()
    try {
      await syncDailyStudy({
        userId,
        now: Date.now(),
        isActive,
        settings: studySettings.value,
        getBudget: (day) => extraBudget.value?.day === day
          ? extraBudget.value.value : readExtraBudget(getBrowserStorage(), planStorageScope.value, day),
        getReviews: () => studyReviews.value.values(),
        onSettings: (settings) => updateStudySettings(settings, settings.timeZone),
        onBudget: updateExtraBudget,
        onReviews: (reviews) => {
          // A cloud acknowledgement makes the review durable even if a
          // local write was unavailable when the rating was recorded.
          for (const review of reviews) volatileReviewIds.delete(review.id)
          confirmStudyReviews(reviews, persistProgressSnapshot())
        },
        transport: {
          async mergeSettings(settings) {
            const { data, error } = await client.rpc('merge_study_settings', {
              p_user_id: userId, p_review_limit: settings.reviewLimit, p_new_limit: settings.newLimit,
              p_adaptive: settings.adaptive, p_time_zone: settings.timeZone,
              p_updated_at_ms: settings.updatedAt, p_revision: settings.revision,
            }).single()
            if (error) throw error
            const row = data as { review_limit: number; new_limit: number; adaptive: boolean; time_zone: string; updated_at_ms: number; revision: string }
            return { reviewLimit: row.review_limit, newLimit: row.new_limit, adaptive: row.adaptive,
              timeZone: row.time_zone, updatedAt: Number(row.updated_at_ms), revision: row.revision }
          },
          async mergeBudget(day, amount) {
            if (!amount) {
              const { data, error } = await client.from('study_extra_budget').select('extra_reviews')
                .eq('user_id', userId).eq('study_day', day).maybeSingle()
              if (error) throw error
              return data?.extra_reviews ?? 0
            }
            const { data, error } = await client.rpc('merge_study_extra_budget', { p_user_id: userId, p_study_day: day, p_extra_reviews: amount })
            if (error) throw error
            return Number(data)
          },
          async sendReviews(rows) {
            const { error } = await client.rpc('merge_study_reviews', { p_rows: rows })
            if (error) throw error
          },
          async readReviews(since) {
            const { data, error } = await readCloudRows<CloudStudyReview>('study_reviews',
              'action_id, word_id, reviewed_at, study_day, kind', userId, 'action_id', since)
            if (error) throw error
            return (data ?? []).map((row) => ({ id: row.action_id, wordId: row.word_id,
              at: Date.parse(row.reviewed_at), day: row.study_day, kind: row.kind }))
          },
        },
      })
      if (!isActive()) return
      planSyncPending.value = false
      planRetryCount = 0
      if (planRetryTimer !== undefined) window.clearTimeout(planRetryTimer)
      planRetryTimer = undefined
    } catch {
      if (!isActive()) return
      planSyncPending.value = true
      if (planRetryTimer !== undefined || planRetryCount >= 3) return
      planRetryTimer = window.setTimeout(() => {
        planRetryTimer = undefined
        if (isActive() && navigator.onLine) void syncPlan(userId, revision)
      }, 5000 * 2 ** planRetryCount++)
    }
  }
  const queued = planQueue.then(run, run)
  planQueue = queued
  return queued
}

function introductionsToCloud(userId: string) {
  return Object.entries(getIntroductionsSnapshot()).map(([word_id, timestamp]) => ({
    user_id: userId,
    word_id,
    first_introduced_at: new Date(timestamp).toISOString(),
  }))
}

function hasPendingCloudChanges(local: ProgressByWord, remote: ProgressByWord, localIntroductions: Record<string, number>, remoteIntroductions: Record<string, number>) {
  const hasNewerProgress = Object.entries(local).some(([wordId, item]) => {
    const cloud = remote[wordId]
    return !cloud || item.lastReviewedAt > cloud.lastReviewedAt
      || (item.lastReviewedAt === cloud.lastReviewedAt && Boolean(item.reviewId) && (!cloud.reviewId || item.reviewId! > cloud.reviewId))
  })
  const hasEarlierIntroductions = Object.entries(localIntroductions).some(([wordId, timestamp]) => remoteIntroductions[wordId] === undefined || timestamp < remoteIntroductions[wordId])
  return hasNewerProgress || hasEarlierIntroductions
}

async function syncAccount(userId: string, revision = sessionRevision) {
  if (!supabase) return
  void syncPlan(userId, revision)
  status.value = 'loading'
  errorMessage.value = ''

  const [{ data, error }, { data: introductionData, error: introductionError }] = await Promise.all([
    readCloudProgress(userId),
    readCloudIntroductions(userId),
  ])

  if (revision !== sessionRevision) return
  if (error || introductionError) {
    status.value = 'error'
    errorMessage.value = 'Не удалось загрузить прогресс из облака. Локальные данные сохранены.'
    scheduleRetry(userId, revision)
    return
  }

  const remoteProgress = fromCloud((data ?? []) as CloudWordProgress[])
  const remoteIntroductions = Object.fromEntries(((introductionData ?? []) as CloudIntroduction[]).flatMap((row) => {
    const timestamp = Date.parse(row.first_introduced_at)
    return Number.isFinite(timestamp) ? [[row.word_id, timestamp]] : []
  }))
  mergeProgress(remoteProgress)
  mergeIntroductions(remoteIntroductions)
  if (hasPendingCloudChanges(getUploadableProgress(), remoteProgress, getIntroductionsSnapshot(), remoteIntroductions)) await uploadProgress(userId, revision)
  else status.value = 'synced'
}

async function uploadProgress(userId: string, revision = sessionRevision) {
  const client = supabase
  if (!client) return
  const upload = async () => {
    if (revision !== sessionRevision) return
    status.value = 'syncing'
    errorMessage.value = ''
    let synchronized = false
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const rows = toCloud(userId)
      const [{ error }, { error: introductionsError }] = await Promise.all([
        rows.length ? client.rpc('merge_word_progress', { p_rows: rows }) : Promise.resolve({ error: null }),
        client.rpc('merge_word_introductions', { p_rows: introductionsToCloud(userId) }),
      ])
      if (revision !== sessionRevision) return
      if (error || introductionsError) {
        status.value = 'error'
        errorMessage.value = 'Прогресс сохранён на устройстве, но не синхронизирован.'
        scheduleRetry(userId, revision)
        return
      }
      const [{ data: confirmedRows, error: confirmError }, { data: confirmedIntroductions, error: confirmIntroductionError }] = await Promise.all([
        readCloudProgress(userId),
        readCloudIntroductions(userId),
      ])
      if (revision !== sessionRevision) return
      if (confirmError || confirmIntroductionError) {
        status.value = 'error'
        errorMessage.value = 'Не удалось проверить результат синхронизации. Локальные данные сохранены.'
        scheduleRetry(userId, revision)
        return
      }
      const remoteProgress = fromCloud((confirmedRows ?? []) as CloudWordProgress[])
      const remoteIntroductions = Object.fromEntries(((confirmedIntroductions ?? []) as CloudIntroduction[]).flatMap((row) => {
        const timestamp = Date.parse(row.first_introduced_at)
        return Number.isFinite(timestamp) ? [[row.word_id, timestamp]] : []
      }))
      mergeProgress(remoteProgress)
      mergeIntroductions(remoteIntroductions)
      if (!hasPendingCloudChanges(getUploadableProgress(), remoteProgress, getIntroductionsSnapshot(), remoteIntroductions)) {
        synchronized = true
        break
      }
    }
    if (!synchronized) {
      status.value = 'error'
      errorMessage.value = 'Есть новые изменения, которые пока не удалось синхронизировать.'
      scheduleRetry(userId, revision)
      return
    }
    retryCount = 0
    if (retryTimer !== undefined) window.clearTimeout(retryTimer)
    retryTimer = undefined
    status.value = 'synced'
  }

  const queuedUpload = uploadQueue.then(upload, upload)
  uploadQueue = queuedUpload.then(() => undefined, () => undefined)
  await queuedUpload
}

async function handleSession(nextUser: User | null) {
  const nextUserId = nextUser?.id ?? null
  user.value = nextUser
  errorMessage.value = ''

  const scopeChanged = nextUserId !== activeUserId
  if (scopeChanged) {
    sessionRevision += 1
    if (retryTimer !== undefined) window.clearTimeout(retryTimer)
    retryTimer = undefined
    retryCount = 0
    if (planRetryTimer !== undefined) window.clearTimeout(planRetryTimer)
    planRetryTimer = undefined
    planRetryCount = 0
    readyUserId.value = null
    activateProgressScope(nextUserId)
    activeUserId = nextUserId
  }

  if (nextUserId && scopeChanged) {
    const revision = sessionRevision
    await syncAccount(nextUserId, revision)
    if (revision === sessionRevision) readyUserId.value = nextUserId
  }
  else if (!nextUserId) status.value = 'local'
}

export function useCloudProgressSync() {
  let unsubscribe: (() => void) | undefined
  let onOnline: (() => void) | undefined
  let onVisibilityChange: (() => void) | undefined

  onMounted(() => {
    if (!supabase) return

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer database work until Supabase has released its auth-state lock.
      window.setTimeout(() => void handleSession(session?.user ?? null), 0)
    })
    unsubscribe = () => data.subscription.unsubscribe()

    // Hydrate any persisted sign-in explicitly instead of relying only on the
    // initial auth event to start the cloud progress load.
    void supabase.auth.getSession().then(({ data: sessionData, error }) => {
      if (error) {
        status.value = 'error'
        errorMessage.value = 'Не удалось проверить сессию и загрузить прогресс.'
        return
      }
      void handleSession(sessionData.session?.user ?? null)
    })

    onOnline = () => {
      const userId = user.value?.id
      if (userId) void syncAccount(userId)
    }
    onVisibilityChange = () => {
      const userId = user.value?.id
      if (userId && document.visibilityState === 'visible') void syncAccount(userId)
    }
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisibilityChange)
  })

  onUnmounted(() => {
    unsubscribe?.()
    if (onOnline) window.removeEventListener('online', onOnline)
    if (onVisibilityChange) document.removeEventListener('visibilitychange', onVisibilityChange)
    if (retryTimer !== undefined) window.clearTimeout(retryTimer)
    retryTimer = undefined
    if (planRetryTimer !== undefined) window.clearTimeout(planRetryTimer)
    planRetryTimer = undefined
  })

  async function sendSignInLink(email: string) {
    if (!supabase) return
    status.value = 'loading'
    errorMessage.value = ''
    const redirectUrl = new URL(import.meta.env.BASE_URL, window.location.origin).toString()
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectUrl },
    })
    if (error) {
      status.value = 'error'
      errorMessage.value = 'Не удалось отправить ссылку. Проверьте адрес и настройки Supabase.'
      return
    }
    status.value = 'link-sent'
  }

  async function signOut() {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) {
      status.value = 'error'
      errorMessage.value = 'Не удалось выйти из аккаунта.'
    }
  }

  async function syncRatedWord(_wordId: string) {
    const userId = user.value?.id
    if (!userId) return
    const revision = sessionRevision
    await syncPlan(userId, revision)
    if (revision === sessionRevision) await uploadProgress(userId, revision)
  }

  async function syncIntroducedWord(_wordId: string) {
    const userId = user.value?.id
    if (userId && readyUserId.value === userId) await uploadProgress(userId, sessionRevision)
  }

  function syncStudySettings() {
    const userId = user.value?.id
    if (userId) void syncPlan(userId, sessionRevision)
  }

  return {
    syncStudySettings,
    configured: Boolean(supabase),
    user,
    readyUserId,
    status,
    errorMessage,
    sendSignInLink,
    signOut,
    syncRatedWord,
    syncIntroducedWord,
  }
}
