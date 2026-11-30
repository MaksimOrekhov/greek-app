import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import type { StudyLanguage } from '../components/StudyModeToggle.vue'
import {
  classifyReview, completedReviews, dailyAvailability, isStudySettings, nextExtraBudget,
  planWordIds, shuffleRemaining, studyDay, type DailyPortion, type PlanMode, type StudyLimits,
} from '../lib/dailyStudy'
import { getBrowserStorage, readPortion, writeLocalValue } from '../lib/studyPlanStorage'
import { wordFrequency, type WordFrequency } from '../lib/wordPreferences'
import {
  extraBudget, planStorageScope, planSyncPending, studyReviews, studySettings, updateExtraBudget, updateStudySettings,
} from './studyPlanState'
import { refreshLocalProgress, useSpacedRepetition, type ReviewRating } from './useSpacedRepetition'
import { mergeWordPreferences, setWordFrequency, wordPreferences } from './wordPreferenceState'
import { reconcileCollections, themePriorities } from './studyCollectionState'
import type { StudyTheme } from '../lib/studyCollections'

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
  const available = computed(() => dailyAvailability(wordIds, progress.value, introductions.value,
    completed.value, studySettings.value, extra.value, now.value, wordPreferences.value,
    { priorities: themePriorities.value, ids: sync.theme?.()?.ids }))
  const portionScope = computed(() => {
    const theme = sync.theme?.()
    if (theme === null) return null
    return planStorageScope.value + (theme ? `theme:${theme.key}:` : '')
  })
  const portion = shallowRef<DailyPortion | null>(null)
  const mode = computed(() => portion.value?.mode ?? 'today')
  const activeId = computed(() => portion.value?.ids[portion.value.position])
  const activeProgress = computed(() => activeId.value ? progress.value[activeId.value] : undefined)
  const frequency = computed(() => activeId.value ? wordFrequency(wordPreferences.value, activeId.value) : 'normal')
  const pauseUndo = shallowRef<{ id: string; previous: WordFrequency; revision: string } | null>(null)
  const canUndoPause = computed(() => !!pauseUndo.value &&
    wordPreferences.value[pauseUndo.value.id]?.frequency?.revision === pauseUndo.value.revision)
  const flipped = shallowRef(false)
  const notice = shallowRef('')
  const frontLanguage = shallowRef<StudyLanguage>('greek')
  const inspectedProgress = shallowRef(progress.value)
  const validIds = new Set(wordIds)
  let restoredScope: string | null = null

  const canContinue = computed(() => available.value.primary.length > 0 && available.value.remainingReviews > 0
    || available.value.unfinished.length > 0 || available.value.fresh.length > 0)
  const canAddExtra = computed(() => available.value.remainingReviews === 0 && available.value.primary.length > 0)

  function canAct() {
    return sync.canStudy() && restoredScope !== null && restoredScope === portionScope.value
  }

  function refresh() {
    if (!canAct()) return
    refreshNow()
    refreshLocalProgress(now.value)
    mergeWordPreferences()
    reconcileCollections()
  }

  function blockedByTheme(id: string) {
    const theme = sync.theme?.()
    if (theme) return !theme.ids.has(id)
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

  function setPortion(next: DailyPortion | null) {
    portion.value = next
    flipped.value = false
    notice.value = ''
    pauseUndo.value = null
    inspectedProgress.value = progress.value
    writeLocalValue(getBrowserStorage(), portionScope.value + 'portion', next)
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

  function restorePortion() {
    refresh()
    const restored = readPortion(getBrowserStorage(), portionScope.value!)
    if (!restored || restored.day !== day.value) {
      setPortion(null)
      return
    }
    setPortion({ ...restored, position: positionFrom(restored, restored.position, 1) })
  }

  function start(selectedMode: PlanMode) {
    if (!canAct()) return
    refresh()
    const ids = planWordIds(selectedMode, available.value, progress.value, now.value, wordPreferences.value)
    const previous = portion.value
    const primary = new Set(available.value.primary)
    const skipped = previous?.mode === selectedMode
      ? previous.ids.filter((id) => primary.has(id) && eligible(id, selectedMode)) : []
    // Retain skipped primary reviews. New words use the current priority order.
    const ordered = [...new Set([...skipped, ...ids])]
    let remainingReviews = available.value.remainingReviews
    let remainingNew = available.value.fresh.length
    const selected = ordered.filter((id) => {
      if (selectedMode === 'retry') return true
      if (primary.has(id)) return remainingReviews-- > 0
      if (introductions.value[id] !== undefined) return true
      return remainingNew-- > 0
    })
    setPortion({ day: day.value, mode: selectedMode, ids: selected, position: 0 })
  }

  function move(step: 1 | -1) {
    if (!canAct()) return
    refresh()
    const current = portion.value
    if (!current) return
    const position = positionFrom(current, current.position + step, step)
    if (position !== current.position) setPortion({ ...current, day: day.value, position })
  }

  function shuffle() {
    if (!canAct()) return
    refresh()
    const current = portion.value
    if (!current) return
    const ids = [...current.ids.slice(0, current.position),
      ...current.ids.slice(current.position).filter((id) => eligible(id, current.mode))]
    setPortion(shuffleRemaining({ ...current, day: day.value, ids }))
  }

  function requireEligible(id: string) {
    const previous = inspectedProgress.value[id]
    refresh()
    const current = progress.value[id]
    if (current?.lastReviewedAt !== previous?.lastReviewedAt || current?.reviewId !== previous?.reviewId) {
      move(1)
      notice.value = 'Расписание карточки обновилось. Открыта следующая доступная карточка.'
      return false
    }
    if (eligible(id, mode.value)) return true
    notice.value = 'Эта карточка больше не входит в текущий план. Можно перейти дальше.'
    return false
  }

  function flip() {
    if (!canAct()) return
    const id = activeId.value
    if (!id) return
    if (flipped.value) {
      flipped.value = false
      return
    }
    if (!requireEligible(id)) return
    if (!progress.value[id] && introductions.value[id] === undefined) {
      markWordIntroduced(id, now.value)
      void sync.introduction(id)
    }
    flipped.value = true
  }

  function rate(rating: ReviewRating) {
    if (!canAct()) return
    const id = activeId.value
    if (!id || !flipped.value || !requireEligible(id)) return
    const at = now.value
    const timeZone = studySettings.value.timeZone
    const kind = classifyReview(progress.value[id], introductions.value[id], day.value, timeZone, completed.value.has(id))
    rateWord(id, rating, { id: crypto.randomUUID(), wordId: id, at, day: day.value, kind })
    move(1)
    void sync.review(id)
  }

  function addExtra() {
    if (!canAct()) return
    refresh()
    if (!canAddExtra.value) return
    updateExtraBudget(day.value, nextExtraBudget(studySettings.value.reviewLimit, extra.value, completed.value.size))
    sync.plan()
    start('review')
  }

  function saveLimits(limits: StudyLimits) {
    if (!canAct()) return
    refresh()
    const current = studySettings.value
    const next = { ...current, ...limits, updatedAt: Math.max(now.value, current.updatedAt + 1), revision: crypto.randomUUID() }
    if (!isStudySettings(next)) return
    updateStudySettings(next)
    sync.plan()
  }

  function changeFrequency(next: WordFrequency) {
    const id = activeId.value
    if (!canAct() || !id) return
    const previous = frequency.value
    const field = setWordFrequency(id, next)
    if (!field) return
    if (next === 'paused') pauseUndo.value = { id, previous, revision: field.revision }
    sync.preferences()
  }

  function undoPause() {
    if (!canAct() || !pauseUndo.value) return
    mergeWordPreferences()
    if (!canUndoPause.value) return
    const { id, previous } = pauseUndo.value
    setWordFrequency(id, previous)
    pauseUndo.value = null
    notice.value = 'Слово возвращено в повторения'
    sync.preferences()
  }

  watch(frontLanguage, () => { flipped.value = false })
  watch([activeId, frequency], ([id, next], [previousId, previousFrequency]) => {
    if (!canAct() || !id || id !== previousId || next === previousFrequency || eligible(id, mode.value)) return
    const undo = pauseUndo.value
    const currentMode = mode.value
    move(1)
    if (!activeId.value && planWordIds(currentMode, available.value, progress.value, now.value, wordPreferences.value).length) start(currentMode)
    if (next === 'paused' && undo?.id === id) pauseUndo.value = undo
    notice.value = next === 'paused' ? 'Слово исключено из повторения' : 'Следующий повтор ещё не наступил'
  })
  watch([sync.canStudy, portionScope], ([ready, scope]) => {
    restoredScope = ready ? scope : null
    if (restoredScope !== null) restorePortion()
    else {
      portion.value = null
      flipped.value = false
      notice.value = ''
      pauseUndo.value = null
    }
  }, { immediate: true })
  watch(() => !!activeId.value && blockedByTheme(activeId.value), (blocked) => {
    if (!canAct() || !blocked) return
    move(1)
    notice.value = 'Состав занятия обновился'
  })
  watch(day, () => {
    if (!canAct()) return
    const current = portion.value
    if (!current || current.day === day.value) return
    // Preserve the card on screen across midnight. Eligibility is checked again
    // before revealing or rating, and the next portion uses the new day's budget.
    portion.value = { ...current, day: day.value }
    writeLocalValue(getBrowserStorage(), portionScope.value + 'portion', portion.value)
  })

  function handleStorage(event: StorageEvent) {
    if (event.key === null || event.key.startsWith('greek-flashcards:')) refresh()
  }

  onMounted(() => {
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('storage', handleStorage)
    document.addEventListener('visibilitychange', refresh)
  })
  onUnmounted(() => {
    window.removeEventListener('pageshow', refresh)
    window.removeEventListener('focus', refresh)
    window.removeEventListener('online', refresh)
    window.removeEventListener('storage', handleStorage)
    document.removeEventListener('visibilitychange', refresh)
  })

  return {
    activeId, activeProgress, now, available, canAddExtra, canContinue, completed, flipped, frontLanguage, hasPrevious, mode,
    notice, planSyncPending, portion, scope: planStorageScope, settings: studySettings,
    frequency, canUndoPause, changeFrequency, undoPause,
    getNextIntervalDays, nextDueDate: () => {
      const theme = sync.theme?.()
      return nextDueDate(theme ? [...theme.ids] : undefined)
    },
    start, move, flip, rate, shuffle, addExtra, saveLimits,
    finish: () => { if (canAct()) setPortion(null) },
  }
}
