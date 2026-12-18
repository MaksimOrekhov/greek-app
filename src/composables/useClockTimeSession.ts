import { computed, shallowRef } from 'vue'
import { canRecordResult } from '../lib/trainers/draftStorage.ts'
import { loadClockHistory, rememberClockQuestion, saveClockHistory } from '../lib/trainers/clockTime/history.ts'
import {
  advanceClockSession, checkClockAnswer, clockResults, currentClockItem, selectClockAnswer, startClockSession,
  type ClockSession,
} from '../lib/trainers/clockTime/session.ts'
import type { ClockSettings } from '../lib/trainers/clockTime/types.ts'

function browserStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}

export function useClockTimeSession(storage = browserStorage()) {
  let history = loadClockHistory(storage)
  const session = shallowRef<ClockSession | null>(null)
  const current = computed(() => session.value && currentClockItem(session.value))
  const results = computed(() => session.value?.completed ? clockResults(session.value) : null)

  function start(settings: ClockSettings) {
    session.value = startClockSession(settings, history, Math.random)
  }

  function select(value: number) {
    if (session.value) session.value = selectClockAnswer(session.value, value)
  }

  function check() {
    const previous = session.value
    if (!previous) return
    const checked = checkClockAnswer(previous)
    if (checked === previous) return
    session.value = checked
    if (!canRecordResult(checked)) return
    history = rememberClockQuestion(history, currentClockItem(checked)!.question)
    saveClockHistory(history, storage)
  }

  function advance() {
    if (session.value) session.value = advanceClockSession(session.value)
  }

  function openSettings() {
    if (session.value?.completed) session.value = null
  }

  function restore(snapshot: ClockSession) {
    session.value = snapshot
  }

  return { restore, session, current, results, start, select, check, advance, openSettings }
}
