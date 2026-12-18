import assert from 'node:assert/strict'
import { test } from 'node:test'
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
