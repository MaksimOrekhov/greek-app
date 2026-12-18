import assert from 'node:assert/strict'
import { test } from 'node:test'
import { watch, type Ref } from 'vue'
import { ARTICLE_GENDER_HISTORY_KEY } from '../src/lib/trainers/articleGender/articleGenderHistory.ts'
import { CLOCK_HISTORY_KEY } from '../src/lib/trainers/clockTime/history.ts'
import { DIALOGUE_HISTORY_KEY } from '../src/lib/trainers/dialogue/dialogueHistory.ts'
import { READING_HISTORY_KEY } from '../src/lib/trainers/readingComprehension/readingHistory.ts'
import { VOCABULARY_MATCH_HISTORY_KEY } from '../src/lib/trainers/vocabularyMatchHistory.ts'
import { useTrainerSession } from '../src/composables/useTrainerSession.ts'
import { useMultiSelectSession } from '../src/composables/useMultiSelectSession.ts'
import { useFillGapSession } from '../src/composables/useFillGapSession.ts'
import { useOrderItemsSession } from '../src/composables/useOrderItemsSession.ts'
import { useVocabularyMatchSession } from '../src/composables/useVocabularyMatchSession.ts'
import { useDialogueSession } from '../src/composables/useDialogueSession.ts'
import { useReadingComprehensionSession } from '../src/composables/useReadingComprehensionSession.ts'
import { useArticleGenderSession } from '../src/composables/useArticleGenderSession.ts'
import { useClockTimeSession } from '../src/composables/useClockTimeSession.ts'
import { studyScopeKey } from '../src/lib/studyPlanStorage.ts'
import { draftProgress, openDraft } from '../src/lib/trainers/draftStorage.ts'
import { validDraft, type DraftUI, type Format, type Sessions } from '../src/lib/trainers/draftValidation.ts'

const scope = studyScopeKey(null)
function memory() {
  const map = new Map<string, string>()
  return { getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => map.set(key, value), removeItem: (key: string) => map.delete(key) } as Storage
}

function roundTrip<K extends Format>(format: K, topic: string, session: Sessions[K], invalidate: (copy: Sessions[K]) => void,
  ui: DraftUI = { half: null, expanded: false }) {
  const storage = memory()
  const store = openDraft(scope, format, topic, storage)
  assert.equal(store.save(session, ui), 'current')
  const saved = openDraft(scope, format, topic, storage).restore()
  assert.ok(saved, format)
  assert.deepEqual(saved, JSON.parse(JSON.stringify({ session, ui })))
  assert.deepEqual(draftProgress(saved.session), draftProgress(session))
  assert.equal(openDraft(scope, format, topic, storage, 'changed bank').restore(), null)
  invalidate(saved.session)
  assert.equal(validDraft(format, topic, saved.session, ui), false, format)
  assert.equal(validDraft(format, topic, { ...session, completed: true }, ui), false)
  assert.equal(validDraft(format, topic, { ...session, rounds: [] }, ui), false)
  assert.equal(store.save({ ...session, completed: true }), 'current')
  assert.equal(storage.getItem(store.key), null)
}

for (const kind of ['t1', 't5'] as const) test(kind + ' preserves mistakes, matches, both orders and half a pair', () => {
  const trainer = kind === 't1' ? useTrainerSession() : useVocabularyMatchSession()
  if (kind === 't1') (trainer as ReturnType<typeof useTrainerSession>).start('numbers')
  else (trainer as ReturnType<typeof useVocabularyMatchSession>).start()
  const [a, b] = trainer.currentRound.value!.leftOrder
  trainer.attempt(a!, b!)
  trainer.attempt(a!, a!)
  const topic = kind === 't1' ? 'numbers' : ''
  const ui = { half: { side: 'right' as const, id: b! }, expanded: false }
  roundTrip(kind, topic, trainer.session.value!, s => { s.rounds[0]!.rightOrder[0] = 'missing' }, ui)
  assert.equal(validDraft(kind, topic, trainer.session.value, { ...ui, half: { side: 'left', id: a! } }), false)
})

test('T2 preserves selected and missed answers without accepting duplicate IDs', () => {
  const t = useMultiSelectSession()
  t.start('numbers')
  t.toggleOption(t.currentQuestion.value!.optionOrder[0]!)
  t.checkAnswer()
  roundTrip('t2', 'numbers', t.session.value!, s => {
    const ids = s.rounds[0]!.questions[0]!.selectedOptionIds
    ids.push(ids[0]!)
  })
})

test('T3 restores an unchecked choice and rejects a different topic or a skipped question', () => {
  const t = useFillGapSession()
  t.start('numbers')
  t.selectOption(t.currentQuestion.value!.optionOrder[0]!)
  roundTrip('t3', 'numbers', t.session.value!, s => { s.currentQuestionIndex++ })
  assert.equal(validDraft('t3', 'verb-eimai', t.session.value, { half: null, expanded: false }), false)
})

test('T4 preserves partial ordering and validates each card', () => {
  const t = useOrderItemsSession()
  t.start('numbers')
  t.selectCard(t.currentQuestion.value!.cardOrder[2]!)
  roundTrip('t4', 'numbers', t.session.value!, s => { s.rounds[0]!.questions[0]!.selectedOrder.push('unknown') })
})

test('T6 restores feedback and rejects a forged result', () => {
  const t = useDialogueSession()
  t.start()
  t.selectOption(t.currentQuestion.value!.optionOrder[1]!)
  t.checkAnswer()
  roundTrip('t6', '', t.session.value!, s => {
    const item = s.rounds[0]!.questions[0]!
    item.isCorrect = !item.isCorrect
  }, { half: null, expanded: true })
})

test('T7 preserves both answers and enforces a single check per text', () => {
  const t = useReadingComprehensionSession()
  t.start()
  for (const q of t.currentRound.value!.questions) t.selectOption(q.question.id, q.optionOrder[1]!)
  t.checkRound()
  roundTrip('t7', '', t.session.value!, s => { s.rounds[0]!.checked = false }, { half: null, expanded: true })
})

test('T10 retains automatic grading and rejects an invalid article order', () => {
  const t = useArticleGenderSession()
  t.start()
  t.answer('η')
  roundTrip('t10', '', t.session.value!, s => { s.rounds[0]!.questions[0]!.optionOrder.pop() })
})

test('T11 restores settings, hands and selected options for every mechanic', () => {
  for (const mode of ['set', 'read', 'event', 'mixed'] as const) {
    const t = useClockTimeSession()
    t.start({ mode, level: 'basic' })
    const q = t.current.value!.question
    t.select(q.mechanic === 'set' ? 65 : q.options[0]!)
    roundTrip('t11', '', t.session.value!, s => { s.rounds[0]![0]!.selected = -1 })
    t.check()
    t.advance()
    roundTrip('t11', '', t.session.value!, s => { s.index = 2 })
  }
})

test('draft ownership, optimistic conflict checks, malformed data and failed writes', () => {
  const storage = memory()
  const t = useDialogueSession()
  t.start()
  const first = openDraft(scope, 't6', '', storage)
  const other = openDraft(scope, 't6', '', storage)
  first.save(t.session.value)
  assert.equal(other.save(null), 'conflict')
  assert.equal(openDraft(studyScopeKey('other'), 't6', '', storage).restore(), null)
  assert.equal(openDraft(null, 't6', '', storage).save(t.session.value), 'unavailable')
  const body = JSON.parse(storage.getItem(first.key)!)
  for (const raw of ['{', 'null', JSON.stringify({ ...body, version: 99 }), JSON.stringify({ ...body, session: {} })]) {
    storage.setItem(first.key, raw)
    assert.equal(openDraft(scope, 't6', '', storage).restore(), null)
  }
  storage.setItem(first.key, JSON.stringify(body))
  assert.equal(openDraft(scope, 't6', '', storage).restore()!.session.completed, false)
  storage.setItem = () => { throw Error('quota') }
  assert.equal(openDraft(scope, 't6', '', storage).save(t.session.value), 'unavailable')
  storage.getItem = () => { throw Error('blocked') }
  assert.equal(openDraft(scope, 't6', '', storage).restore(), null)
})

// Match the page's synchronous watcher. Leave the history key writable and count
// actual writes, since deduplication can hide a second call with identical data.
function failDraft<K extends Format>(format: K, storage: Storage, session: Readonly<Ref<Sessions[K] | null>>, historyKey: string) {
  const draft = openDraft(scope, format, '', storage)
  assert.equal(draft.save(session.value), 'current')
  const stale = openDraft(scope, format, '', storage)
  const write = storage.setItem
  const remove = storage.removeItem
  let writes = 0
  let failures = 0
  storage.setItem = (key, value) => {
    if (key === draft.key && format !== 't5') {
      failures++
      throw Error('draft write denied')
    }
    if (key === historyKey) writes++
    write(key, value)
  }
  storage.removeItem = key => {
    if (key === draft.key) {
      failures++
      throw Error('draft removal denied')
    }
    remove(key)
  }
  const stop = watch(session, state => draft.save(state), { flush: 'sync' })
  return {
    writes: () => writes,
    reload() {
      stop()
      storage.setItem = (key, value) => {
        if (key === historyKey) writes++
        write(key, value)
      }
      storage.removeItem = remove
      assert.equal(failures, 1)
      assert.equal(writes, 1)
      assert.equal(stale.status(), 'conflict')
      return openDraft(scope, format, '', storage).restore()
    },
  }
}

test('T10 a rejected first draft update cannot count the same session twice', () => {
  const storage = memory()
  const t = useArticleGenderSession({ storage })
  t.start()
  const article = t.currentQuestion.value!.noun.article
  const fault = failDraft('t10', storage, t.session, ARTICLE_GENDER_HISTORY_KEY)
  t.answer(article)
  const count = () => JSON.parse(storage.getItem(ARTICLE_GENDER_HISTORY_KEY)!).sessionCount
  assert.equal(count(), 1)
  const resumed = useArticleGenderSession({ storage })
  resumed.restore(fault.reload()!.session)
  assert.equal(resumed.currentQuestion.value!.selectedArticle, article)
  resumed.answer(article)
  assert.equal(fault.writes(), 1)
  resumed.advance()
  resumed.answer('η')
  assert.equal(fault.writes(), 2)
  assert.equal(count(), 1)
  const draft = openDraft(scope, 't10', '', storage)
  assert.equal(draft.save(resumed.session.value), 'current')
  assert.equal(openDraft(scope, 't10', '', storage).restore()!.session.currentQuestionIndex, 1)
})

test('T5 a failed removal cannot replay completion in the next vocabulary cycle', () => {
  const storage = memory()
  const t = useVocabularyMatchSession(storage)
  t.start()
  const history = () => JSON.parse(storage.getItem(VOCABULARY_MATCH_HISTORY_KEY)!)
  const ids = new Set(t.session.value!.rounds.flatMap(r => r.leftOrder))
  const cycle = history()
  cycle.completedIds = cycle.order.filter((id: string) => !ids.has(id))
  storage.setItem(VOCABULARY_MATCH_HISTORY_KEY, JSON.stringify(cycle))
  const last = useVocabularyMatchSession(storage)
  last.restore(t.session.value!)
  for (const round of last.session.value!.rounds) {
    for (const id of round.leftOrder) last.attempt(id, id)
    if (round.number < 5) last.advance()
  }
  assert.deepEqual(history(), cycle)
  const fault = failDraft('t5', storage, last.session, VOCABULARY_MATCH_HISTORY_KEY)
  last.advance()
  assert.equal(fault.reload(), null)
  assert.equal(history().cycle, cycle.cycle + 1)
  assert.deepEqual(history().completedIds, [])
})

test('T6 failed draft update restores a checked reply without another history write', () => {
  const storage = memory()
  const t = useDialogueSession({ storage })
  t.start()
  t.selectOption(t.currentQuestion.value!.optionOrder[0]!)
  const fault = failDraft('t6', storage, t.session, DIALOGUE_HISTORY_KEY)
  t.checkAnswer()
  const resumed = useDialogueSession({ storage })
  resumed.restore(fault.reload()!.session)
  assert.equal(resumed.currentQuestion.value!.checked, true)
  resumed.checkAnswer()
  assert.equal(fault.writes(), 1)
})

test('T7 failed draft update restores the jointly checked text only once', () => {
  const storage = memory()
  const t = useReadingComprehensionSession({ storage })
  t.start()
  for (const q of t.currentRound.value!.questions) t.selectOption(q.question.id, q.optionOrder[0]!)
  const fault = failDraft('t7', storage, t.session, READING_HISTORY_KEY)
  t.checkRound()
  const resumed = useReadingComprehensionSession({ storage })
  resumed.restore(fault.reload()!.session)
  assert.ok(resumed.currentRound.value!.questions.every(q => q.checked))
  resumed.checkRound()
  assert.equal(fault.writes(), 1)
})

test('T11 failed draft update cannot replay the checked time', () => {
  const storage = memory()
  const t = useClockTimeSession(storage)
  t.start({ mode: 'set', level: 'full' })
  t.select(t.current.value!.question.minute)
  const fault = failDraft('t11', storage, t.session, CLOCK_HISTORY_KEY)
  t.check()
  const resumed = useClockTimeSession(storage)
  resumed.restore(fault.reload()!.session)
  assert.equal(resumed.current.value!.correct, true)
  resumed.check()
  assert.equal(fault.writes(), 1)
})

test('T10 cannot commit a replayable result if all draft writes fail', () => {
  const storage = memory()
  const t = useArticleGenderSession({ storage })
  t.start()
  const draft = openDraft(scope, 't10', '', storage)
  draft.save(t.session.value)
  const write = storage.setItem
  storage.setItem = (key, value) => {
    if (key !== ARTICLE_GENDER_HISTORY_KEY) throw Error('quota')
    write(key, value)
  }
  const stop = watch(t.session, state => draft.save(state), { flush: 'sync' })
  t.answer('ο')
  stop()
  assert.equal(t.currentQuestion.value!.answered, true)
  assert.equal(storage.getItem(ARTICLE_GENDER_HISTORY_KEY), null)
  storage.setItem = write
  const resumed = useArticleGenderSession({ storage })
  resumed.restore(openDraft(scope, 't10', '', storage).restore()!.session)
  resumed.answer('ο')
  assert.equal(JSON.parse(storage.getItem(ARTICLE_GENDER_HISTORY_KEY)!).sessionCount, 1)
})
