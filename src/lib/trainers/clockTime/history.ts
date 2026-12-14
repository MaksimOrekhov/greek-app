import type { ClockQuestion } from './types.ts'

export const CLOCK_HISTORY_KEY = 'greek-app:clock-time:history:v1'
export const CLOCK_HISTORY_LIMIT = 90

interface ClockHistoryEntry {
  context: string
  signature: string
}

export interface ClockHistory {
  version: 1
  recent: ClockHistoryEntry[]
}

export type ClockHistoryStorage = Pick<Storage, 'getItem' | 'setItem'>

export function emptyClockHistory(): ClockHistory {
  return { version: 1, recent: [] }
}

function validKey(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 120
}

export function loadClockHistory(storage?: ClockHistoryStorage): ClockHistory {
  try {
    const raw = JSON.parse(storage?.getItem(CLOCK_HISTORY_KEY) ?? 'null')
    if (raw?.version !== 1 || !Array.isArray(raw.recent)) return emptyClockHistory()
    const recent: ClockHistoryEntry[] = []
    const signatures = new Set<string>()
    for (const entry of raw.recent.slice(-CLOCK_HISTORY_LIMIT).reverse()) {
      if (!validKey(entry?.context) || !validKey(entry?.signature) || signatures.has(entry.signature)) continue
      signatures.add(entry.signature)
      recent.push({ context: entry.context, signature: entry.signature })
    }
    return { version: 1, recent: recent.reverse() }
  } catch {
    return emptyClockHistory()
  }
}

export function rememberClockQuestion(history: ClockHistory, question: ClockQuestion): ClockHistory {
  const { context, signature } = question
  return { version: 1, recent: [...history.recent.filter(item => item.signature !== signature), { context, signature }].slice(-CLOCK_HISTORY_LIMIT) }
}

export function saveClockHistory(history: ClockHistory, storage?: ClockHistoryStorage) {
  try {
    storage?.setItem(CLOCK_HISTORY_KEY, JSON.stringify(history))
  } catch {
    // The session keeps running with its in-memory history.
  }
}
