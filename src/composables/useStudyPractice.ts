import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import type { StudyLanguage } from '../components/StudyModeToggle.vue'
import { words } from '../data/words'
import {
  createPractice, practicePosition, practiceResult, ratePractice, repeatUnknown, restorePractice, shufflePractice,
  type PracticeRating, type PracticeState,
} from '../lib/studyPractice'
import { getBrowserStorage, writeLocalValue } from '../lib/studyPlanStorage'
import { wordFrequency, type WordFrequency } from '../lib/wordPreferences'
import { reconcileCollections, studyThemes } from './studyCollectionState'
import { planStorageScope } from './studyPlanState'
import { mergeWordPreferences, setWordFrequency, wordPreferences } from './wordPreferenceState'

const vocabulary = new Map(words.map(word => [word.greek, word]))

interface PracticeContext {
  key: string
  saved: string | null | undefined
  corrupt: boolean
}

interface PracticeSnapshot {
  practice: PracticeState
  includePaused: boolean
}

// Keep unsaved sessions in this tab when a learner leaves or switches profiles.
const pendingSessions = new Map<string, { saved: PracticeContext['saved']; snapshot: PracticeSnapshot }>()

function readPractice(storage: Storage | undefined, key: string) {
  try { return storage?.getItem(key) } catch { return undefined }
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
  const storageNotice = shallowRef<'unconfirmed' | 'corrupt' | 'conflict' | null>(null)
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

  function load(snapshot: PracticeSnapshot | null) {
    includePaused.value = snapshot?.includePaused ?? false
    sessionIncludesPaused.value = includePaused.value
    state.value = snapshot?.practice ?? null
    flipped.value = false
  }

  function parsePractice(raw: string) {
    try {
      const saved = JSON.parse(raw) as { practice?: unknown; includePaused?: unknown } | null
      const includesPaused = saved?.includePaused === true
      const practice = restorePractice(saved?.practice, includesPaused && theme.value ? theme.value.ids : unpausedIds.value)
      return practice && {
        snapshot: { practice, includePaused: includesPaused },
        normalized: JSON.stringify(practice) !== JSON.stringify(saved?.practice),
      }
    } catch { return null }
  }

  function queueSave(active: PracticeContext, practice: PracticeState) {
    pendingSessions.set(active.key, {
      saved: active.saved,
      snapshot: { practice, includePaused: sessionIncludesPaused.value },
    })
  }

  function acceptStored(active: PracticeContext, snapshot: PracticeSnapshot | null) {
    const pending = pendingSessions.get(active.key)
    if (pending && JSON.stringify(pending.snapshot) !== active.saved) storageNotice.value = 'conflict'
    pendingSessions.delete(active.key)
    load(snapshot)
  }

  function refreshStorage(active: PracticeContext | null, refreshEligibility = false) {
    if (!canAct(active)) return
    if (refreshEligibility) {
      mergeWordPreferences()
      reconcileCollections()
      if (!canAct(active)) return
    }

    const storage = getBrowserStorage()
    const raw = readPractice(storage, active.key)
    if (raw === undefined) {
      storageNotice.value = 'unconfirmed'
      return
    }

    if (raw !== active.saved) {
      const hadBaseline = active.saved !== undefined
      active.saved = raw
      active.corrupt = false
      if (raw === null) {
        // A missing first read allows a session started offline to be saved.
        // A previously confirmed value disappearing means storage was cleared.
        if (hadBaseline) acceptStored(active, null)
      } else {
        const stored = parsePractice(raw)
        if (stored) {
          acceptStored(active, stored.snapshot)
          if (stored.normalized) queueSave(active, stored.snapshot.practice)
        } else {
          active.corrupt = true
          if (state.value) queueSave(active, state.value)
        }
      }
    }

    const pending = pendingSessions.get(active.key)
    if (pending) {
      pending.saved = raw
      if (readPractice(storage, active.key) !== raw || !writeLocalValue(storage, active.key, pending.snapshot)) {
        storageNotice.value = 'unconfirmed'
        return
      }
      active.saved = JSON.stringify(pending.snapshot)
      active.corrupt = false
      pendingSessions.delete(active.key)
    }
    if (active.corrupt) storageNotice.value = 'corrupt'
    else if (storageNotice.value !== 'conflict') storageNotice.value = null
  }

  function save(active: PracticeContext, next: PracticeState) {
    state.value = next
    if (storageNotice.value === 'conflict') storageNotice.value = null
    queueSave(active, next)
    refreshStorage(active)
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
    refreshStorage(active, true)
    if (!canAct(active)) return false
    reconcilePortion(active)
    return true
  }

  watch(storageKey, key => {
    const pending = key ? pendingSessions.get(key) : undefined
    const active = key ? { key, saved: pending?.saved, corrupt: false } : null
    context.value = active
    language.value = 'greek'
    storageNotice.value = null
    load(pending?.snapshot ?? null)
    if (active) refreshStorage(active)
  }, { immediate: true, flush: 'sync' })

  watch(sessionIds, () => {
    if (canAct(context.value)) refresh(context.value)
  })

  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key === storageKey.value) refresh(context.value)
  }

  const refreshCurrent = () => refresh(context.value)
  watch(() => storageNotice.value === 'unconfirmed', (retry, _, onCleanup) => {
    if (!retry) return
    const timer = window.setInterval(() => refreshStorage(context.value), 2000)
    onCleanup(() => window.clearInterval(timer))
  }, { immediate: true })

  onMounted(() => {
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', refreshCurrent)
  })
  onUnmounted(() => {
    context.value = null
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', refreshCurrent)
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

  return { theme, storageKey, storageNotice, state, card, frequency, language, flipped, includePaused, availableIds, result, retryCount, actions }
}
