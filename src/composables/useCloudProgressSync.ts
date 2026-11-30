import { onMounted, onUnmounted, shallowRef } from 'vue'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { readOfflineCloudUser, supabase, type CloudUser } from '../lib/supabase'
import { progressRow, syncDailyStudy } from '../lib/studyPlanSync'
import { getBrowserStorage, readExtraBudget } from '../lib/studyPlanStorage'
import { wordPreferenceStorageKey } from '../lib/wordPreferenceStorage'
import { collectionStorageKey } from '../lib/studyCollectionStorage'
import { synchronizeCollections, type CollectionRows } from '../lib/studyCollectionSync'
import { activateCollections, confirmCollectionLoad, reconcileCollections, showCollectionSyncStatus } from './studyCollectionState'
import { synchronizePreferences, type WordPreferenceRow } from '../lib/wordPreferenceSync'
import {
  activateWordPreferences, clearIntroducedPriorities, confirmWordPreferencesLoaded,
  mergeWordPreferences, showWordPreferenceSyncStatus,
} from './wordPreferenceState'
import {
  confirmStudyReviews, extraBudget, planStorageScope, planSyncPending, studyReviews,
  studySettings, updateExtraBudget, updateStudySettings, volatileReviewIds, type StudyProfileStatus,
} from './studyPlanState'
import {
  activateProgressScope,
  checkAccountProfileCache,
  getUploadableProgress,
  getIntroductionsSnapshot,
  mergeProgress,
  mergeIntroductions,
  persistProgressSnapshot,
  rememberLoadedAccountProfile,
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

const user = shallowRef<CloudUser | null>(null)
const profileStatus = shallowRef<StudyProfileStatus>(supabase ? 'loading' : 'ready')
const status = shallowRef<CloudStatus>('local')
const errorMessage = shallowRef('')
let activeUserId: string | null | undefined
let sessionRevision = 0
let hasProfileCache = false
let accountSync: Promise<void> | undefined
let uploadQueue = Promise.resolve()
let retryTimer: number | undefined
let retryCount = 0

const canStudy = () => profileStatus.value === 'ready'
const isActiveAccount = (userId: string, revision: number) => activeUserId === userId && revision === sessionRevision

type PlanLoadResult = 'loaded' | 'legacy' | 'offline' | 'error' | 'stale'

const cloudUnavailable = (status?: number) => !navigator.onLine || [0, 408, 502, 503, 504].includes(status ?? -1)

function planLoadFailure(error: unknown): 'legacy' | 'offline' | 'error' {
  const failure = error as { code?: string; status?: number } | null
  if (cloudUnavailable(failure?.status)) return 'offline'
  if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(failure?.code ?? '')) return 'legacy'
  return 'error'
}

function assertCloudResponse(error: object | null, responseStatus: number) {
  if (error) throw { ...error, status: responseStatus }
}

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

async function readCloudRows<T>(table: string, columns: string, userId: string, order: string | string[], since?: number) {
  const client = supabase!
  const rows: T[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const query = client.from(table).select(columns).eq('user_id', userId)
    if (since !== undefined) query.gte('reviewed_at', new Date(since).toISOString())
    for (const column of typeof order === 'string' ? [order] : order) query.order(column)
    const { data, error, status } = await query.range(offset, offset + pageSize - 1)
    if (error) return { data: null, error, status }
    const page = (data ?? []) as unknown as T[]
    rows.push(...page)
    if (page.length < pageSize) return { data: rows, error: null, status }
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
let preferenceQueue = Promise.resolve()
let collectionQueue = Promise.resolve()
let planRetryTimer: number | undefined
let planRetryCount = 0

function syncPlan(userId: string, revision: number): Promise<PlanLoadResult> {
  const client = supabase
  if (!client) return Promise.resolve('stale')
  const isActive = () => isActiveAccount(userId, revision)
  const run = async (): Promise<PlanLoadResult> => {
    if (!isActive()) return 'stale'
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
            const { data, error, status } = await client.rpc('merge_study_settings', {
              p_user_id: userId, p_review_limit: settings.reviewLimit, p_new_limit: settings.newLimit,
              p_adaptive: settings.adaptive, p_time_zone: settings.timeZone,
              p_updated_at_ms: settings.updatedAt, p_revision: settings.revision,
            }).single()
            assertCloudResponse(error, status)
            const row = data as { review_limit: number; new_limit: number; adaptive: boolean; time_zone: string; updated_at_ms: number; revision: string }
            return { reviewLimit: row.review_limit, newLimit: row.new_limit, adaptive: row.adaptive,
              timeZone: row.time_zone, updatedAt: Number(row.updated_at_ms), revision: row.revision }
          },
          async mergeBudget(day, amount) {
            if (!amount) {
              const { data, error, status } = await client.from('study_extra_budget').select('extra_reviews')
                .eq('user_id', userId).eq('study_day', day).maybeSingle()
              assertCloudResponse(error, status)
              return data?.extra_reviews ?? 0
            }
            const { data, error, status } = await client.rpc('merge_study_extra_budget', { p_user_id: userId, p_study_day: day, p_extra_reviews: amount })
            assertCloudResponse(error, status)
            return Number(data)
          },
          async sendReviews(rows) {
            const { error, status } = await client.rpc('merge_study_reviews', { p_rows: rows })
            assertCloudResponse(error, status)
          },
          async readReviews(since) {
            const { data, error, status } = await readCloudRows<CloudStudyReview>('study_reviews',
              'action_id, word_id, reviewed_at, study_day, kind', userId, 'action_id', since)
            assertCloudResponse(error, status)
            return (data ?? []).map((row) => ({ id: row.action_id, wordId: row.word_id,
              at: Date.parse(row.reviewed_at), day: row.study_day, kind: row.kind }))
          },
        },
      })
      if (!isActive()) return 'stale'
      planSyncPending.value = false
      planRetryCount = 0
      if (planRetryTimer !== undefined) window.clearTimeout(planRetryTimer)
      planRetryTimer = undefined
      return 'loaded'
    } catch (error) {
      if (!isActive()) return 'stale'
      planSyncPending.value = true
      if (canStudy() && planRetryTimer === undefined && planRetryCount < 3) {
        planRetryTimer = window.setTimeout(() => {
          planRetryTimer = undefined
          if (isActive() && navigator.onLine) void syncPlan(userId, revision)
        }, 5000 * 2 ** planRetryCount++)
      }
      return planLoadFailure(error)
    }
  }
  const queued = planQueue.then(run, run)
  planQueue = queued.then(() => undefined, () => undefined)
  return queued
}

function introductionsToCloud(userId: string) {
  return Object.entries(getIntroductionsSnapshot()).map(([word_id, timestamp]) => ({
    user_id: userId,
    word_id,
    first_introduced_at: new Date(timestamp).toISOString(),
  }))
}

function syncPreferences(userId: string, revision: number): Promise<PlanLoadResult> {
  const client = supabase
  if (!client) return Promise.resolve('stale')
  const isActive = () => isActiveAccount(userId, revision)
  const run = async (): Promise<PlanLoadResult> => {
    if (!isActive()) return 'stale'
    try {
      await synchronizePreferences({
        isActive,
        async read() {
          const { data, error, status } = await readCloudRows<WordPreferenceRow>('word_preferences',
            'word_id, frequency, frequency_updated_ms, frequency_revision, priority_queued_ms, priority_updated_ms, priority_revision', userId, 'word_id')
          assertCloudResponse(error, status)
          return data ?? []
        },
        async send(rows) {
          const { data, error, status } = await client.rpc('merge_word_preferences', { p_user_id: userId, p_rows: rows })
          assertCloudResponse(error, status)
          return (data ?? []) as WordPreferenceRow[]
        },
        reconcile(incoming) {
          mergeWordPreferences(incoming)
          clearIntroducedPriorities(getIntroductionsSnapshot(), getUploadableProgress())
          return mergeWordPreferences()
        },
        onLoaded: (preferences) => confirmWordPreferencesLoaded(userId, preferences),
      })
      if (!isActive()) return 'stale'
      showWordPreferenceSyncStatus(navigator.onLine ? 'synced' : 'local')
      return 'loaded'
    } catch (error) {
      if (!isActive()) return 'stale'
      const result = planLoadFailure(error)
      showWordPreferenceSyncStatus(result === 'legacy' ? 'legacy' : 'local')
      if (result !== 'legacy' && canStudy()) scheduleRetry(userId, revision)
      return result
    }
  }
  const queued = preferenceQueue.then(run, run)
  preferenceQueue = queued.then(() => undefined, () => undefined)
  return queued
}

function syncCollections(userId: string, revision: number): Promise<PlanLoadResult> {
  const client = supabase
  if (!client) return Promise.resolve('stale')
  const isActive = () => isActiveAccount(userId, revision)
  const run = async (): Promise<PlanLoadResult> => {
    if (!isActive()) return 'stale'
    try {
      await synchronizeCollections({
        isActive,
        async read() {
          const result = await Promise.all([
            readCloudRows<CollectionRows['collections'][number]>('study_collections', 'id,name,priority,deleted', userId, 'id'),
            readCloudRows<CollectionRows['words'][number]>('study_collection_words', 'collection_id,word_id,membership', userId, ['collection_id', 'word_id']),
            readCloudRows<CollectionRows['categories'][number]>('study_category_preferences', 'category,priority', userId, 'category'),
          ])
          for (const { error, status } of result) assertCloudResponse(error, status)
          return { collections: result[0].data ?? [], words: result[1].data ?? [], categories: result[2].data ?? [] }
        },
        async send(kind, rows) {
          const { error, status } = await client.rpc('merge_study_collections', { p_user_id: userId, p_kind: kind, p_rows: rows })
          assertCloudResponse(error, status)
        },
        reconcile: reconcileCollections,
        onLoaded: (snapshot) => confirmCollectionLoad(userId, snapshot),
      })
      if (!isActive()) return 'stale'
      showCollectionSyncStatus(navigator.onLine ? 'idle' : 'local')
      return 'loaded'
    } catch (error) {
      if (!isActive()) return 'stale'
      const result = planLoadFailure(error)
      showCollectionSyncStatus(result === 'legacy' ? 'legacy' : 'local')
      if (result !== 'legacy' && canStudy()) scheduleRetry(userId, revision)
      return result
    }
  }
  const queued = collectionQueue.then(run, run)
  collectionQueue = queued.then(() => undefined, () => undefined)
  return queued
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

function showProfileLoadError(userId: string, offline: boolean) {
  if (!canStudy()) {
    const cached = offline && (hasProfileCache || checkAccountProfileCache(userId))
    profileStatus.value = cached ? 'ready' : 'error'
  }
  status.value = 'error'
  errorMessage.value = canStudy()
    ? 'Облако недоступно. Прогресс сохранён на устройстве.'
    : 'Не удалось загрузить учебный профиль.'
}

async function loadAccount(userId: string, revision: number) {
  const [progressResult, introductionsResult, planResult, preferencesResult, collectionsResult] = await Promise.all([
    readCloudProgress(userId),
    readCloudIntroductions(userId),
    syncPlan(userId, revision),
    syncPreferences(userId, revision),
    syncCollections(userId, revision),
  ])

  if (!isActiveAccount(userId, revision)) return
  if (progressResult.error || introductionsResult.error) {
    const offline = [progressResult, introductionsResult]
      .filter((result) => result.error).every((result) => cloudUnavailable(result.status))
    showProfileLoadError(userId, offline)
    scheduleRetry(userId, revision)
    return
  }

  const remoteProgress = fromCloud(progressResult.data ?? [])
  const remoteIntroductions = Object.fromEntries((introductionsResult.data ?? []).flatMap((row) => {
    const timestamp = Date.parse(row.first_introduced_at)
    return Number.isFinite(timestamp) ? [[row.word_id, timestamp]] : []
  }))
  mergeProgress(remoteProgress)
  mergeIntroductions(remoteIntroductions)
  const obsoletePriorities = clearIntroducedPriorities(getIntroductionsSnapshot(), getUploadableProgress())

  const results = [planResult, preferencesResult, collectionsResult]
  if (results.every((result) => result === 'loaded' || result === 'legacy')) {
    rememberLoadedAccountProfile(userId)
    hasProfileCache = true
    profileStatus.value = 'ready'
  } else if (!canStudy()) {
    showProfileLoadError(userId, results.includes('offline') && !results.includes('error'))
    scheduleRetry(userId, revision)
    return
  }
  if (obsoletePriorities && preferencesResult === 'loaded') void syncPreferences(userId, revision)

  if (hasPendingCloudChanges(getUploadableProgress(), remoteProgress, getIntroductionsSnapshot(), remoteIntroductions)) await uploadProgress(userId, revision)
  else status.value = 'synced'
}

function syncAccount(userId: string, revision = sessionRevision) {
  if (!supabase || !isActiveAccount(userId, revision)) return
  if (!navigator.onLine) {
    planSyncPending.value = true
    showWordPreferenceSyncStatus('local')
    showCollectionSyncStatus('local')
    showProfileLoadError(userId, true)
    return
  }
  if (accountSync) return accountSync
  if (!canStudy()) profileStatus.value = 'loading'
  status.value = 'loading'
  errorMessage.value = ''

  const pending = loadAccount(userId, revision).catch(() => {
    if (!isActiveAccount(userId, revision)) return
    showProfileLoadError(userId, !navigator.onLine)
    scheduleRetry(userId, revision)
  }).finally(() => {
    if (accountSync === pending) accountSync = undefined
  })
  accountSync = pending
  return pending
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

function activateSession(nextUser: CloudUser | null, offline = false) {
  const nextUserId = nextUser?.id ?? null
  user.value = nextUser
  if (nextUserId === activeUserId) return

  profileStatus.value = 'loading'
  sessionRevision += 1
  accountSync = undefined
  // A slow request from a previous account must not hold up the active one.
  uploadQueue = Promise.resolve()
  planQueue = Promise.resolve()
  preferenceQueue = Promise.resolve()
  collectionQueue = Promise.resolve()
  if (retryTimer !== undefined) window.clearTimeout(retryTimer)
  retryTimer = undefined
  retryCount = 0
  if (planRetryTimer !== undefined) window.clearTimeout(planRetryTimer)
  planRetryTimer = undefined
  planRetryCount = 0
  errorMessage.value = ''
  activeUserId = nextUserId
  hasProfileCache = nextUserId !== null && checkAccountProfileCache(nextUserId)
  activateWordPreferences(nextUserId)
  activateCollections(nextUserId)
  activateProgressScope(nextUserId)

  if (nextUserId && offline) {
    planSyncPending.value = true
    showWordPreferenceSyncStatus('local')
    showCollectionSyncStatus('local')
    showProfileLoadError(nextUserId, true)
    if (navigator.onLine) scheduleRetry(nextUserId, sessionRevision)
  } else if (nextUserId) {
    const revision = sessionRevision
    // Network activity starts after Supabase has released the auth-state lock.
    window.setTimeout(() => { void syncAccount(nextUserId, revision) }, 0)
  } else {
    status.value = 'local'
    profileStatus.value = 'ready'
  }
}

export function useCloudProgressSync() {
  let unsubscribe: (() => void) | undefined
  let authRevision = 0
  let onVisibilityChange: (() => void) | undefined

  async function resolveSession() {
    if (!supabase || activeUserId !== undefined) return
    const revision = ++authRevision
    profileStatus.value = 'loading'
    if (!navigator.onLine) {
      const cachedUser = readOfflineCloudUser()
      if (cachedUser) {
        activateSession(cachedUser, true)
        return
      }
    }
    try {
      const { data, error } = await supabase.auth.getSession()
      if (revision !== authRevision) return
      if (error) throw error
      activateSession(data.session?.user ?? null)
    } catch (error) {
      if (revision !== authRevision) return
      if (!navigator.onLine || isAuthRetryableFetchError(error)) {
        const cachedUser = readOfflineCloudUser()
        if (cachedUser) {
          activateSession(cachedUser, true)
          return
        }
      }
      profileStatus.value = 'error'
      status.value = 'error'
      errorMessage.value = 'Не удалось проверить, какой профиль открыт.'
    }
  }

  function retryStudyProfile() {
    if (activeUserId) void syncAccount(activeUserId)
    else if (activeUserId === undefined) void resolveSession()
  }

  function onOffline() {
    if (activeUserId) void syncAccount(activeUserId)
  }

  function refreshPreferences(event: StorageEvent) {
    if (supabase && activeUserId === undefined) return
    if (event.key === null || event.key === wordPreferenceStorageKey(activeUserId ?? null)) mergeWordPreferences()
    if (event.key === null || event.key === collectionStorageKey(activeUserId ?? null)) reconcileCollections()
  }

  onMounted(() => {
    window.addEventListener('storage', refreshPreferences)
    if (!supabase) return

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // getSession reports initial lookup errors explicitly. INITIAL_SESSION
      // can report a null session after the same failed lookup.
      if (event === 'INITIAL_SESSION') return
      authRevision += 1
      activateSession(session?.user ?? null)
    })
    unsubscribe = () => data.subscription.unsubscribe()

    void resolveSession()
    onVisibilityChange = () => {
      if (document.visibilityState === 'visible') retryStudyProfile()
    }
    window.addEventListener('online', retryStudyProfile)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisibilityChange)
  })

  onUnmounted(() => {
    unsubscribe?.()
    authRevision += 1
    sessionRevision += 1
    accountSync = undefined
    activeUserId = undefined
    profileStatus.value = supabase ? 'loading' : 'ready'
    window.removeEventListener('online', retryStudyProfile)
    window.removeEventListener('offline', onOffline)
    window.removeEventListener('storage', refreshPreferences)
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
    if (!userId || !canStudy() || !navigator.onLine) return
    const revision = sessionRevision
    await syncPlan(userId, revision)
    if (revision === sessionRevision) await uploadProgress(userId, revision)
  }

  async function syncIntroducedWord(_wordId: string) {
    const userId = user.value?.id
    if (!userId || !canStudy() || !navigator.onLine) return
    const revision = sessionRevision
    await uploadProgress(userId, revision)
    if (isActiveAccount(userId, revision)) void syncPreferences(userId, revision)
  }

  function syncStudySettings() {
    const userId = user.value?.id
    if (userId && canStudy() && navigator.onLine) void syncPlan(userId, sessionRevision)
  }

  function syncWordPreferences() {
    if (activeUserId && canStudy() && navigator.onLine) void syncPreferences(activeUserId, sessionRevision)
  }

  function syncStudyCollections() {
    if (activeUserId && canStudy() && navigator.onLine) void syncCollections(activeUserId, sessionRevision)
  }

  return {
    syncStudySettings,
    syncWordPreferences,
    syncStudyCollections,
    configured: Boolean(supabase),
    user,
    profileStatus,
    canStudy,
    retryStudyProfile,
    status,
    errorMessage,
    sendSignInLink,
    signOut,
    syncRatedWord,
    syncIntroducedWord,
  }
}
