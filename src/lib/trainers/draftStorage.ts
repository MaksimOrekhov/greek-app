import { getBrowserStorage, writeLocalValue } from '../studyPlanStorage.ts'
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
  if ('settings' in state) return [state.round * 2 + state.index + 1, 10]
  if (!('currentRoundIndex' in state)) return [state.currentQuestionIndex + 1, 20]
  if ('currentQuestionIndex' in state) return [state.currentRoundIndex * 2 + state.currentQuestionIndex + 1, 10]
  return [state.currentRoundIndex + 1, state.rounds.length]
}

export function readDraft(storage: Storage | undefined, key: string) {
  try { return storage?.getItem(key) } catch { return undefined }
}

export function openDraft<K extends Format>(scope: string | null, format: K, topic = '',
  storage = getBrowserStorage(), revision = typeof __TRAINER_REVISIONS__ === 'undefined' ? 'test' : __TRAINER_REVISIONS__[format]) {
  const key = draftKey(scope ?? '', format, topic)
  if (scope === null) storage = undefined
  let baseline = readDraft(storage, key)
  function restore(): { session: Sessions[K]; ui: DraftUI } | null {
    if (!baseline || baseline.length > 500_000) return null
    try {
      const { digest, ...body } = JSON.parse(baseline)
      if (body.version !== 1 || body.key !== key || body.revision !== revision
        || checksum(JSON.stringify(body)) !== digest || !validDraft(format, topic, body.session, body.ui)) return null
      return { session: body.session, ui: body.ui }
    } catch { return null }
  }

  function status() {
    const current = readDraft(storage, key)
    if (current === undefined) return 'unavailable'
    return current === baseline ? 'current' : 'conflict'
  }

  function save(session: Sessions[K] | null, ui: DraftUI = { half: null, expanded: false }) {
    const check = status()
    if (check !== 'current') return check
    let next: string | null = null
    try {
      if (!session || session.completed) storage!.removeItem(key)
      else {
        const body = { version: 1, key, revision, session, ui }
        const snapshot = { ...body, digest: checksum(JSON.stringify(body)) }
        if (!writeLocalValue(storage, key, snapshot)) return 'unavailable'
        next = JSON.stringify(snapshot)
      }
    } catch { return 'unavailable' }
    baseline = next
    return status()
  }
  return { key, restore, status, save, hasValue: baseline !== null && baseline !== undefined }
}
