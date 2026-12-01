import { computed, createApp, shallowRef } from 'vue'
import { words } from '../../src/data/words'
import { studyThemes } from '../../src/composables/studyCollectionState'
import { useDailyStudy } from '../../src/composables/useDailyStudy'
import { useStudyPractice } from '../../src/composables/useStudyPractice'
import { getIntroductionsSnapshot, getProgressSnapshot } from '../../src/composables/useSpacedRepetition'
import { planStorageScope, studyReviews, studySettings } from '../../src/composables/studyPlanState'
import { wordPreferences } from '../../src/composables/wordPreferenceState'
import { completedReviews, dailyAvailability, studyDay } from '../../src/lib/dailyStudy'
import { readExtraBudget } from '../../src/lib/studyPlanStorage'
import type { ThemeKey } from '../../src/lib/studyCollections'

const ids = words.map(word => word.greek)

export function learningSnapshot() {
  const progress = getProgressSnapshot()
  const introductions = getIntroductionsSnapshot()
  const reviews = [...studyReviews.value.values()].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
  const settings = studySettings.value
  const now = Date.now()
  const day = studyDay(now, settings.timeZone)
  const extraBudget = readExtraBudget(localStorage, planStorageScope.value, day)
  const completed = completedReviews(reviews, day, settings.timeZone, introductions)
  const availability = dailyAvailability(ids, progress, introductions, completed, settings, extraBudget, now, wordPreferences.value)
  return {
    progress, introductions, reviews, settings, extraBudget,
    counters: { reviews: completed.size, newWords: availability.newCount, reviewGoal: availability.goal },
    priorities: Object.fromEntries(Object.entries(wordPreferences.value).flatMap(([id, item]) => item.priority ? [[id, item.priority]] : [])),
  }
}

export function mountDailyStudy(initialTheme: ThemeKey) {
  const selectedTheme = shallowRef<ThemeKey | undefined>(initialTheme)
  const ready = shallowRef(true)
  const theme = computed(() => selectedTheme.value === undefined ? undefined
    : studyThemes.value.find(item => item.key === selectedTheme.value) ?? null)
  const calls: string[] = []
  const host = document.createElement('div')
  let study!: ReturnType<typeof useDailyStudy>
  const app = createApp({
    setup() {
      study = useDailyStudy(ids, {
        theme: () => theme.value,
        canStudy: () => ready.value,
        review: async id => { calls.push('review:' + id) },
        introduction: async id => { calls.push('introduction:' + id) },
        plan: () => { calls.push('plan') },
        preferences: () => { calls.push('preferences') },
      })
      return () => null
    },
  })
  app.mount(host)
  return { study, selectedTheme, ready, calls, dispose: () => app.unmount() }
}

export function mountPractice(initialTheme: ThemeKey) {
  const selectedTheme = shallowRef(initialTheme)
  const calls: string[] = []
  let practice!: ReturnType<typeof useStudyPractice>
  const app = createApp({
    setup() {
      practice = useStudyPractice({
        themeKey: () => selectedTheme.value,
        canStudy: () => true,
        syncWordPreferences: () => calls.push('frequency'),
      })
      return () => null
    },
  })
  app.mount(document.createElement('div'))
  return { practice, selectedTheme, calls, dispose: () => app.unmount() }
}
