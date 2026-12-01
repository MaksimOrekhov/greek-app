import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import type { StudyLanguage } from '../components/StudyModeToggle.vue'
import { words } from '../data/words'
import {
  createPractice, practicePosition, practiceResult, ratePractice, repeatUnknown, restorePractice, shufflePractice,
  type PracticeRating, type PracticeState,
} from '../lib/studyPractice'
import { getBrowserStorage, readLocalValue, writeLocalValue } from '../lib/studyPlanStorage'
import { wordFrequency, type WordFrequency } from '../lib/wordPreferences'
import { reconcileCollections, studyThemes } from './studyCollectionState'
import { planStorageScope } from './studyPlanState'
import { mergeWordPreferences, setWordFrequency, wordPreferences } from './wordPreferenceState'

const vocabulary = new Map(words.map(word => [word.greek, word]))

interface PracticeContext {
  key: string
  saved: string
}

export function useStudyPractice(options: {
  themeKey: () => unknown
  canStudy: () => boolean
  syncWordPreferences: () => void
}) {
  const theme = computed(() => {
    const key = options.themeKey()
    return studyThemes.value.find(item => item.key === key)
  })
  const storageKey = computed(() => options.canStudy() && theme.value
    ? planStorageScope.value + 'practice:' + theme.value.key
    : null)
  const context = shallowRef<PracticeContext | null>(null)
  const state = shallowRef<PracticeState | null>(null)
  const includePaused = shallowRef(false)
  const sessionIncludesPaused = shallowRef(false)
  const flipped = shallowRef(false)
  const language = shallowRef<StudyLanguage>('greek')
  const activeId = computed(() => state.value?.ids[state.value.position])
  const card = computed(() => activeId.value ? vocabulary.get(activeId.value) : undefined)
  const frequency = computed(() => activeId.value ? wordFrequency(wordPreferences.value, activeId.value) : 'normal')

  const unpausedIds = computed(() => new Set(
    [...(theme.value?.ids ?? [])].filter(id => wordFrequency(wordPreferences.value, id) !== 'paused'),
  ))
  const availableIds = computed(() => includePaused.value && theme.value ? theme.value.ids : unpausedIds.value)
  const sessionIds = computed(() => sessionIncludesPaused.value && theme.value ? theme.value.ids : unpausedIds.value)
  const result = computed(() => state.value && practiceResult(state.value))
  const retries = computed(() => state.value ? repeatUnknown(state.value, availableIds.value).ids : [])
  const retryCount = computed(() => retries.value.length)

  function canAct(rendered: PracticeContext | null): rendered is PracticeContext {
    return rendered !== null && context.value === rendered && rendered.key === storageKey.value
  }

  function load(active: PracticeContext, value: unknown) {
    const saved = value as { practice?: unknown; includePaused?: boolean } | null
    active.saved = JSON.stringify(value)
    includePaused.value = saved?.includePaused === true
    sessionIncludesPaused.value = includePaused.value
    state.value = restorePractice(saved?.practice, sessionIds.value)
    flipped.value = false
    if (state.value && JSON.stringify(state.value) !== JSON.stringify(saved?.practice)) save(active, state.value)
  }

  function save(active: PracticeContext, next: PracticeState) {
    state.value = next
    const saved = { practice: next, includePaused: sessionIncludesPaused.value }
    if (writeLocalValue(getBrowserStorage(), active.key, saved)) active.saved = JSON.stringify(saved)
  }

  function advance(active: PracticeContext, next: PracticeState) {
    flipped.value = false
    save(active, next)
  }

  function reconcilePortion(active: PracticeContext) {
    const current = state.value
    if (!current || current.ids.every(id => sessionIds.value.has(id))) return
    const restored = restorePractice(current, sessionIds.value)
    if (!restored) return
    if (current.ids[current.position] !== restored.ids[restored.position]) flipped.value = false
    save(active, restored)
  }

  function refresh(active: PracticeContext | null): active is PracticeContext {
    if (!canAct(active)) return false
    mergeWordPreferences()
    reconcileCollections()
    if (!canAct(active)) return false
    const saved = readLocalValue(getBrowserStorage(), active.key)
    if (JSON.stringify(saved) !== active.saved) load(active, saved)
    reconcilePortion(active)
    return true
  }

  watch(storageKey, key => {
    const active = key ? { key, saved: '' } : null
    context.value = active
    language.value = 'greek'
    if (active) load(active, readLocalValue(getBrowserStorage(), active.key))
    else {
      state.value = null
      flipped.value = false
      includePaused.value = false
      sessionIncludesPaused.value = false
    }
  }, { immediate: true, flush: 'sync' })

  watch(sessionIds, () => {
    if (canAct(context.value)) refresh(context.value)
  })

  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key === storageKey.value) refresh(context.value)
  }

  onMounted(() => window.addEventListener('storage', onStorage))
  onUnmounted(() => {
    context.value = null
    window.removeEventListener('storage', onStorage)
  })

  const actions = computed(() => {
    const active = context.value
    const current = state.value
    const id = activeId.value

    // A render can outlive its account, topic, portion or card. Recheck live
    // storage before allowing it to act on the state it originally rendered.
    function guarded<T extends unknown[]>(run: (active: PracticeContext, ...args: T) => void) {
      return (...args: T) => {
        if (refresh(active) && current === state.value) run(active, ...args)
      }
    }

    function startWith(active: PracticeContext, ids: Iterable<string>) {
      const next = createPractice(ids)
      if (!next.ids.length) return
      sessionIncludesPaused.value = includePaused.value
      advance(active, next)
    }

    return {
      start: guarded(active => {
        if (!id) startWith(active, availableIds.value)
      }),
      repeat: guarded(active => {
        if (current && !id) startWith(active, retries.value)
      }),
      setIncludePaused: guarded((_, value: boolean) => {
        if (!id) includePaused.value = value
      }),
      setLanguage: guarded((_, value: StudyLanguage) => {
        if (!id || value === language.value) return
        language.value = value
        flipped.value = false
      }),
      flip: guarded(() => {
        if (id) flipped.value = !flipped.value
      }),
      rate: guarded((active, rating: PracticeRating) => {
        if (id && current && flipped.value) advance(active, ratePractice(current, rating))
      }),
      move: guarded((active, step: -1 | 1) => {
        if (id && current && current.position + step >= 0) {
          advance(active, practicePosition(current, current.position + step))
        }
      }),
      shuffle: guarded(active => {
        if (id && current && current.position + 1 < current.ids.length) advance(active, shufflePractice(current))
      }),
      finish: guarded(active => {
        if (id && current) advance(active, practicePosition(current, current.ids.length))
      }),
      changeFrequency: guarded((active, value: WordFrequency) => {
        if (id && setWordFrequency(id, value)) {
          reconcilePortion(active)
          options.syncWordPreferences()
        }
      }),
    }
  })

  return { theme, storageKey, state, card, frequency, language, flipped, includePaused, availableIds, result, retryCount, actions }
}
