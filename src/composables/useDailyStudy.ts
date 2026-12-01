import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import type { StudyLanguage } from '../components/StudyModeToggle.vue'
import {
  classifyReview, completedReviews, dailyAvailability, isStudySettings, nextExtraBudget,
  planWordIds, shuffleRemaining, studyDay, type DailyPortion, type PlanMode, type StudyLimits,
} from '../lib/dailyStudy'
import { getBrowserStorage, readLocalValue, readPortion, writeLocalValue } from '../lib/studyPlanStorage'
import { wordFrequency, type WordFrequency } from '../lib/wordPreferences'
import {
  extraBudget, planStorageScope, planSyncPending, studyReviews, studySettings, updateExtraBudget, updateStudySettings,
} from './studyPlanState'
import { refreshLocalProgress, useSpacedRepetition, type ReviewRating } from './useSpacedRepetition'
import { mergeWordPreferences, setWordFrequency, wordPreferences } from './wordPreferenceState'
import { reconcileCollections, themePriorities } from './studyCollectionState'
import type { StudyTheme } from '../lib/studyCollections'

interface StudySession { scope: string }
const noThemeWords: ReadonlySet<string> = new Set()
const unsavedDirections = new Map<string, StudyLanguage>()

export function useDailyStudy(wordIds: readonly string[], sync: {
  review: (id: string) => Promise<void>
  introduction: (id: string) => Promise<void>
  plan: () => void
  preferences: () => void
  canStudy: () => boolean
  theme?: () => StudyTheme | null | undefined
}) {
  const { progress, introductions, now, refreshNow, rateWord, markWordIntroduced, getNextIntervalDays, nextDueDate } = useSpacedRepetition()
  const day = computed(() => studyDay(now.value, studySettings.value.timeZone))
  const extra = computed(() => extraBudget.value?.day === day.value ? extraBudget.value.value : 0)
  const completed = computed(() => completedReviews(studyReviews.value.values(), day.value, studySettings.value.timeZone, introductions.value))
  const hasDailyRatings = computed(() => {
    if (completed.value.size > 0) return true
    for (const review of studyReviews.value.values()) {
      if (review.kind === 'initial' && studyDay(review.at, studySettings.value.timeZone) === day.value) return true
    }
    return false
  })
  const available = computed(() => {
    const theme = sync.theme?.()
    return dailyAvailability(wordIds, progress.value, introductions.value,
      completed.value, studySettings.value, extra.value, now.value, wordPreferences.value,
      { priorities: themePriorities.value, ids: theme === null ? noThemeWords : theme?.ids })
  })
  const portionScope = computed(() => {
    const theme = sync.theme?.()
    if (!sync.canStudy() || theme === null) return null
    return planStorageScope.value + (theme ? `theme:${theme.key}:` : '')
  })
  const session = shallowRef<StudySession | null>(null)
  const portion = shallowRef<DailyPortion | null>(null)
  const mode = computed(() => portion.value?.mode ?? 'today')
  const suspendedPortion = computed(() => {
    const current = portion.value
    return current?.mode === 'retry' && current.resume?.day === day.value ? current.resume : undefined
  })
  const activeId = computed(() => portion.value?.ids[portion.value.position])
  const activeProgress = computed(() => activeId.value ? progress.value[activeId.value] : undefined)
  const frequency = computed(() => activeId.value ? wordFrequency(wordPreferences.value, activeId.value) : 'normal')
  const pauseUndo = shallowRef<{ id: string; previous: WordFrequency; revision: string } | null>(null)
  const canUndoPause = computed(() => !!pauseUndo.value &&
    wordPreferences.value[pauseUndo.value.id]?.frequency?.revision === pauseUndo.value.revision)
  const flipped = shallowRef(false)
  const notice = shallowRef('')
  const frontLanguage = shallowRef<StudyLanguage>('greek')
  const directionNotSaved = shallowRef(false)
  const inspectedProgress = shallowRef(progress.value)
  const validIds = new Set(wordIds)
  const finishedPortion = computed(() => {
    const current = portion.value
    if (!current?.lastRatingId || current.day !== day.value || current.position !== current.ids.length) return false
    const review = studyReviews.value.get(current.lastRatingId)
    return !!review && studyDay(review.at, studySettings.value.timeZone) === day.value
      && current.ids.includes(review.wordId) && !current.ids.some(id => eligible(id, current.mode))
  })

  const canContinue = computed(() => available.value.primary.length > 0 && available.value.remainingReviews > 0
    || available.value.unfinished.length > 0 || available.value.fresh.length > 0)
  const canAddExtra = computed(() => available.value.remainingReviews === 0 && available.value.primary.length > 0)

  function canAct(context: StudySession | null): context is StudySession {
    return context !== null && context === session.value && context.scope === portionScope.value
  }

  function refresh(context: StudySession | null): context is StudySession {
    if (!canAct(context)) return false
    refreshNow()
    refreshLocalProgress(now.value)
    mergeWordPreferences()
    reconcileCollections()
    return canAct(context)
  }

  function blockedByTheme(id: string) {
    const theme = sync.theme?.()
    if (theme === null) return true
    if (theme !== undefined) return !theme.ids.has(id)
    return !progress.value[id] && introductions.value[id] === undefined
      && themePriorities.value.get(id) === 'later' && wordFrequency(wordPreferences.value, id) !== 'often'
      && wordPreferences.value[id]?.priority?.value == null
  }

  function eligible(id: string, selectedMode: PlanMode) {
    if (!validIds.has(id) || blockedByTheme(id) || wordFrequency(wordPreferences.value, id) === 'paused') return false
    const plan = available.value
    if (selectedMode === 'retry') return plan.retries.includes(id)
    if (selectedMode !== 'new' && plan.remainingReviews > 0 && plan.primary.includes(id)) return true
    if (selectedMode === 'review') return false
    if (plan.unfinished.includes(id)) return true
    return !progress.value[id] && introductions.value[id] === undefined
      && !plan.newPaused && plan.newCount < studySettings.value.newLimit
  }

  function resetPortion(next: DailyPortion | null = null) {
    portion.value = next
    flipped.value = false
    notice.value = ''
    pauseUndo.value = null
    inspectedProgress.value = progress.value
  }

  function setPortion(context: StudySession, next: DailyPortion | null) {
    if (!canAct(context)) return
    resetPortion(next)
    writeLocalValue(getBrowserStorage(), context.scope + 'portion', next)
  }

  function positionFrom(current: DailyPortion, start: number, step: 1 | -1) {
    for (let index = start; index >= 0 && index < current.ids.length; index += step) {
      if (eligible(current.ids[index], current.mode)) return index
    }
    return step === 1 ? current.ids.length : current.position
  }

  const hasPrevious = computed(() => {
    const current = portion.value
    return !!current && positionFrom(current, current.position - 1, -1) !== current.position
  })

  function restorePortion(context: StudySession) {
    if (!refresh(context)) return
    const restored = readPortion(getBrowserStorage(), context.scope)
    setPortion(context, restored?.day === day.value
      ? { ...restored, position: positionFrom(restored, restored.position, 1) } : null)
  }

  function startPortion(context: StudySession, selectedMode: PlanMode) {
    const ids = planWordIds(selectedMode, available.value, progress.value, now.value, wordPreferences.value)
    const previous = portion.value
    if (selectedMode === 'retry') {
      if (!ids.length) return
      const resume = previous && previous.mode !== 'retry' && previous.day === day.value && previous.position < previous.ids.length
        ? previous : suspendedPortion.value
      setPortion(context, { day: day.value, mode: 'retry', ids, position: 0, resume })
      return
    }
    if (suspendedPortion.value?.mode === selectedMode) {
      resumePrimary(context)
      return
    }
    const primary = new Set(available.value.primary)
    const skipped = previous?.mode === selectedMode
      ? previous.ids.filter((id) => primary.has(id) && eligible(id, selectedMode)) : []
    // Retain skipped primary reviews. New words use the current priority order.
    const ordered = [...new Set([...skipped, ...ids])]
    let remainingReviews = available.value.remainingReviews
    let remainingNew = available.value.fresh.length
    const selected = ordered.filter((id) => {
      if (primary.has(id)) return remainingReviews-- > 0
      if (introductions.value[id] !== undefined) return true
      return remainingNew-- > 0
    })
    setPortion(context, { day: day.value, mode: selectedMode, ids: selected, position: 0 })
  }

  function resumePrimary(context: StudySession) {
    const saved = suspendedPortion.value
    if (saved) setPortion(context, { ...saved, position: positionFrom(saved, saved.position, 1) })
  }

  function moveWithinPortion(context: StudySession, step: 1 | -1, lastRatingId?: string) {
    const current = portion.value
    if (!current) return
    const position = positionFrom(current, current.position + step, step)
    if (position !== current.position || lastRatingId) {
      setPortion(context, { ...current, day: day.value, position, lastRatingId: lastRatingId ?? current.lastRatingId })
    }
  }

  function skipBlockedWord(context: StudySession) {
    moveWithinPortion(context, 1)
    notice.value = 'Состав занятия обновился'
  }

  function shuffle(context: StudySession, current: DailyPortion) {
    const ids = [...current.ids.slice(0, current.position),
      ...current.ids.slice(current.position).filter((id) => eligible(id, current.mode))]
    setPortion(context, shuffleRemaining({ ...current, day: day.value, ids }))
  }

  function requireEligible(context: StudySession, id: string) {
    const previous = inspectedProgress.value[id]
    const current = progress.value[id]
    if (blockedByTheme(id)) {
      skipBlockedWord(context)
      return false
    }
    if (current?.lastReviewedAt !== previous?.lastReviewedAt || current?.reviewId !== previous?.reviewId) {
      moveWithinPortion(context, 1)
      notice.value = 'Расписание карточки обновилось. Открыта следующая доступная карточка.'
      return false
    }
    if (eligible(id, mode.value)) return true
    notice.value = 'Эта карточка больше не входит в текущий план. Можно перейти дальше.'
    return false
  }

  function flip(context: StudySession, id: string) {
    if (!requireEligible(context, id)) return
    if (flipped.value) {
      flipped.value = false
      return
    }
    if (!progress.value[id] && introductions.value[id] === undefined) {
      markWordIntroduced(id, now.value)
      void sync.introduction(id)
    }
    flipped.value = true
  }

  function rate(context: StudySession, id: string, rating: ReviewRating) {
    if (!flipped.value || !requireEligible(context, id)) return
    const at = now.value
    const timeZone = studySettings.value.timeZone
    const kind = classifyReview(progress.value[id], introductions.value[id], day.value, timeZone, completed.value.has(id))
    const reviewId = crypto.randomUUID()
    rateWord(id, rating, { id: reviewId, wordId: id, at, day: day.value, kind })
    moveWithinPortion(context, 1, reviewId)
    void sync.review(id)
  }

  function addExtra(context: StudySession) {
    if (!canAddExtra.value) return
    updateExtraBudget(day.value, nextExtraBudget(studySettings.value.reviewLimit, extra.value, completed.value.size))
    startPortion(context, 'review')
    sync.plan()
  }

  function saveSettings(limits: StudyLimits, language: StudyLanguage) {
    const current = studySettings.value
    const next = { ...current, ...limits, updatedAt: Math.max(now.value, current.updatedAt + 1), revision: crypto.randomUUID() }
    if (!isStudySettings(next)) return
    const limitsChanged = limits.reviewLimit !== current.reviewLimit || limits.newLimit !== current.newLimit || limits.adaptive !== current.adaptive
    if (limitsChanged) updateStudySettings(next)
    const key = planStorageScope.value + 'front-language'
    frontLanguage.value = language
    directionNotSaved.value = !writeLocalValue(getBrowserStorage(), key, language)
    if (directionNotSaved.value) unsavedDirections.set(key, language)
    else unsavedDirections.delete(key)
    if (limitsChanged) sync.plan()
  }

  function changeFrequency(context: StudySession, id: string, next: WordFrequency) {
    if (blockedByTheme(id)) {
      skipBlockedWord(context)
      return
    }
    const previous = frequency.value
    const field = setWordFrequency(id, next)
    if (!field) return
    if (next === 'paused') pauseUndo.value = { id, previous, revision: field.revision }
    sync.preferences()
  }

  function undoPause() {
    const theme = sync.theme?.()
    if (!pauseUndo.value || !canUndoPause.value || (theme && !theme.ids.has(pauseUndo.value.id))) return
    const { id, previous } = pauseUndo.value
    setWordFrequency(id, previous)
    pauseUndo.value = null
    notice.value = 'Слово возвращено в повторения'
    sync.preferences()
  }

  watch([planStorageScope, sync.canStudy], ([scope, ready]) => {
    if (!ready) return
    const key = scope + 'front-language'
    const unsaved = unsavedDirections.get(key)
    const direction = unsaved ?? readLocalValue(getBrowserStorage(), key)
    frontLanguage.value = direction === 'russian' ? 'russian' : 'greek'
    directionNotSaved.value = unsaved !== undefined
  }, { immediate: true, flush: 'sync' })
  watch(frontLanguage, () => { flipped.value = false })
  watch([activeId, frequency], ([id, next], [previousId, previousFrequency]) => {
    const context = session.value
    if (!canAct(context) || !id || id !== previousId || next === previousFrequency || eligible(id, mode.value)) return
    const undo = pauseUndo.value
    const currentMode = mode.value
    moveWithinPortion(context, 1)
    if (!activeId.value && planWordIds(currentMode, available.value, progress.value, now.value, wordPreferences.value).length) {
      startPortion(context, currentMode)
    }
    if (next === 'paused' && undo?.id === id) pauseUndo.value = undo
    notice.value = next === 'paused' ? 'Слово исключено из повторения' : 'Следующий повтор ещё не наступил'
  })
  watch(portionScope, (scope) => {
    const context = scope === null ? null : { scope }
    session.value = context
    resetPortion()
    if (context) restorePortion(context)
  }, { immediate: true, flush: 'sync' })
  watch(() => !!activeId.value && blockedByTheme(activeId.value), (blocked) => {
    const context = session.value
    if (!canAct(context) || !blocked) return
    skipBlockedWord(context)
  })
  watch(day, () => {
    const context = session.value
    if (!canAct(context)) return
    const current = portion.value
    if (!current || current.day === day.value) return
    // Preserve the card on screen across midnight. Eligibility is checked again
    // before revealing or rating, and the next portion uses the new day's budget.
    portion.value = { ...current, day: day.value }
    writeLocalValue(getBrowserStorage(), context.scope + 'portion', portion.value)
  })

  const refreshCurrent = () => { refresh(session.value) }

  function handleStorage(event: StorageEvent) {
    if (event.key === null || event.key.startsWith('greek-flashcards:')) refreshCurrent()
  }

  onMounted(() => {
    window.addEventListener('pageshow', refreshCurrent)
    window.addEventListener('focus', refreshCurrent)
    window.addEventListener('online', refreshCurrent)
    window.addEventListener('storage', handleStorage)
    document.addEventListener('visibilitychange', refreshCurrent)
  })
  onUnmounted(() => {
    session.value = null
    window.removeEventListener('pageshow', refreshCurrent)
    window.removeEventListener('focus', refreshCurrent)
    window.removeEventListener('online', refreshCurrent)
    window.removeEventListener('storage', handleStorage)
    document.removeEventListener('visibilitychange', refreshCurrent)
  })

  const actions = computed(() => {
    const context = session.value
    const current = portion.value
    const id = activeId.value

    // Bind handlers to the session and card that rendered them.
    function inSession<T extends unknown[]>(run: (active: StudySession, ...args: T) => void) {
      return (...args: T) => {
        if (refresh(context)) run(context, ...args)
      }
    }
    function onCard<T extends unknown[]>(run: (active: StudySession, word: string, ...args: T) => void) {
      return inSession((active, ...args: T) => {
        if (id && current === portion.value) run(active, id, ...args)
      })
    }

    return {
      start: inSession(startPortion),
      resumePrimary: inSession(resumePrimary),
      move: inSession((active, step: 1 | -1) => {
        if (current === portion.value) moveWithinPortion(active, step)
      }),
      shuffle: inSession(active => {
        if (current && current === portion.value) shuffle(active, current)
      }),
      flip: onCard(flip),
      rate: onCard(rate),
      changeFrequency: onCard(changeFrequency),
      undoPause: inSession(() => undoPause()),
      addExtra: inSession(addExtra),
      saveSettings: inSession((_, limits: StudyLimits, language: StudyLanguage) => saveSettings(limits, language)),
      finish: inSession(active => {
        if (suspendedPortion.value) resumePrimary(active)
        else setPortion(active, null)
      }),
    }
  })

  return {
    activeId, activeProgress, now, available, canAddExtra, canContinue, completed, flipped, frontLanguage, hasPrevious, mode,
    notice, planSyncPending, portion, finishedPortion, hasDailyRatings, scope: portionScope, settings: studySettings, directionNotSaved,
    frequency, canUndoPause, suspendedPortion, actions,
    getNextIntervalDays, nextDueDate: () => {
      const theme = sync.theme?.()
      return theme === null ? null : nextDueDate(theme ? [...theme.ids] : undefined)
    },
  }
}
