import { getBrowserStorage } from '../studyPlanStorage.ts'
import { validDraft, type DraftUI, type Format, type Sessions } from './draftValidation.ts'

declare const __TRAINER_REVISIONS__: Record<Format, string>
export const formats: Record<string, Format> = {
  'trainer-session': 't1', 'trainer-multi-select': 't2', 'trainer-fill-gaps': 't3', 'trainer-order-items': 't4',
  'trainer-vocabulary-match-pairs': 't5', 'trainer-dialogues': 't6', 'trainer-reading-comprehension': 't7',
  'trainer-noun-articles': 't10', 'trainer-clock-time': 't11',
}

export function draftKey(scope: string, format: Format, topic: string) {
  return scope + 'trainer-draft:v1:' + format + ':' + topic
}

// Detect accidental edits to nested generated content. This is not an authentication mechanism.
function checksum(value: string) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  return hash >>> 0
}

export function draftProgress(state: Sessions[Format]) {
  if ('settings' in state) return [state.round * 2 + state.index + 1, state.rounds.flat().length]
  if (!('currentRoundIndex' in state)) return [state.currentQuestionIndex + 1, state.rounds.reduce((n, r) => n + r.questions.length, 0)]
  if ('currentQuestionIndex' in state) return [state.currentRoundIndex * 2 + state.currentQuestionIndex + 1, state.rounds.reduce((n, r) => n + r.questions.length, 0)]
  return [state.currentRoundIndex + 1, state.rounds.length]
}

export function readDraft(storage: Storage | undefined, key: string) {
  try { return storage?.getItem(key) } catch { return undefined }
}

// The synchronous draft watcher runs before the trainer commits its history.
// Only the exact transition which could be replayed must skip its history write.
const unsafeResults = new WeakSet<object>()
export function canRecordResult(session: object) {
  return !('review' in session) && !unsafeResults.has(session)
}

function replace(storage: Storage, key: string, value: string | null) {
  try {
    if (value !== null) storage.setItem(key, value)
    else {
      try { storage.removeItem(key) } catch { /* Try invalidating the old value below. */ }
      if (storage.getItem(key) !== null) storage.setItem(key, '')
    }
    return (storage.getItem(key) || null) === value
  } catch { return false }
}

export function openDraft<K extends Format>(scope: string | null, format: K, topic = '',
  storage = getBrowserStorage(), revision = typeof __TRAINER_REVISIONS__ === 'undefined' ? 'test' : __TRAINER_REVISIONS__[format]) {
  const key = draftKey(scope ?? '', format, topic)
  if (scope === null) storage = undefined
  const recoveryKey = (scope ?? '') + 'trainer-recovery:v1:' + format + ':' + topic
  const owns = (changed: string | null) => changed === null || changed === key || changed === recoveryKey
  function read() {
    const recovery = readDraft(storage, recoveryKey)
    const value = recovery === null || recovery === '' ? readDraft(storage, key) : recovery
    return value === '' ? null : value
  }
  let baseline = read()
  function restore(): { session: Sessions[K]; ui: DraftUI } | null {
    if (!baseline || baseline.length > 500_000) return null
    try {
      const { digest, ...body } = JSON.parse(baseline)
      if (body.version !== (body.session?.review ? 2 : 1) || body.key !== key || body.revision !== revision
        || checksum(JSON.stringify(body)) !== digest || !validDraft(format, topic, body.session, body.ui)) return null
      return { session: body.session, ui: body.ui }
    } catch { return null }
  }

  function status() {
    const current = read()
    if (current === undefined) return 'unavailable'
    return current === baseline ? 'current' : 'conflict'
  }

  function save(session: Sessions[K] | null, ui: DraftUI = { half: null, expanded: false }) {
    const check = status()
    if (check !== 'current' || !storage) {
      if (session) unsafeResults.add(session)
      return check
    }
    let next: string | null = null
    if (session && !session.completed) {
      const body = { version: 'review' in session ? 2 : 1, key, revision, session, ui }
      next = JSON.stringify({ ...body, digest: checksum(JSON.stringify(body)) })
    }

    // Only an existing draft can replay a result. Keep its replacement in the same
    // profile if the primary key rejects writes. Retire it after the next normal save.
    let written = replace(storage, key, next)
    if (written) {
      if (readDraft(storage, recoveryKey)) written = replace(storage, recoveryKey, null)
    } else if (baseline && next) {
      written = replace(storage, recoveryKey, next)
    }
    const current = read()
    if (!written || current !== next) {
      if (session && current !== null) unsafeResults.add(session)
      return current === baseline || current === undefined ? 'unavailable' : 'conflict'
    }
    baseline = current
    return 'current'
  }
  return { key, owns, restore, status, save, hasValue: baseline !== null && baseline !== undefined }
}
