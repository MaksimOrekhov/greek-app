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
import { words } from '../src/data/words.ts'
import { adaptWordsToTrainerPairs } from '../src/lib/trainers/vocabularyMatch.ts'
import { createVocabularyMatchHistory, VOCABULARY_MATCH_HISTORY_KEY } from '../src/lib/trainers/vocabularyMatchHistory.ts'
import { openDraft } from '../src/lib/trainers/draftStorage.ts'
import type { Format, Sessions } from '../src/lib/trainers/draftValidation.ts'
import { mistakeSession } from '../src/lib/trainers/mistakeReview.ts'
import { mistakeReport, reviewOf } from '../src/lib/trainers/reviewState.ts'
import { getOrderItemsCorrectOrder, isOrderItemsOrderCorrect } from '../src/lib/trainers/orderItems/orderItems.ts'
import { supportedClockMinutes } from '../src/lib/trainers/clockTime/generator.ts'

function memory() {
  const values = new Map<string, string>()
  let writes = 0
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) { writes++; values.set(key, value) },
    removeItem(key: string) { writes++; values.delete(key) },
  } as Storage
  return { storage, writes: () => writes }
}

function restored<K extends Format>(kind: K, state: Sessions[K]) {
  const { storage } = memory()
  const topic = ['t1', 't2', 't3', 't4'].includes(kind) && 'topicId' in state ? state.topicId : ''
  assert.equal(openDraft('guest:', kind, topic, storage).save(state), 'current')
  const saved = openDraft('guest:', kind, topic, storage).restore()
  assert.ok(saved, kind)
  assert.deepEqual(saved.session, JSON.parse(JSON.stringify(state)))
  assert.equal(openDraft('guest:', kind, topic, storage, 'new revision').restore(), null)
  return saved.session
}

function passes<K extends Format>(kind: K, source: Sessions[K], count: number) {
  const before = JSON.stringify(source)
  const review = restored(kind, mistakeSession(source, 'review')!)
  const retry = restored(kind, mistakeSession({ ...review, completed: true }, 'retry')!)
  assert.equal(mistakeReport(review).remaining, count)
  assert.equal(mistakeReport(retry).total, count)
  assert.deepEqual(mistakeReport(retry).original, mistakeReport(source).original)
  assert.equal(JSON.stringify(source), before)
  return { review, retry }
}

for (const kind of ['t1', 't5'] as const) test(kind + ' counts one failed connection and retries the whole affected round', ctx => {
  // Identical draws force restart variation to rely on the previous full order.
  ctx.mock.method(Math, 'random', () => 0.999999)
  const { storage, writes } = memory()
  if (kind === 't5') {
    // Finish the dictionary cycle so completedIds cannot conceal missing exclusions.
    const history = createVocabularyMatchHistory(adaptWordsToTrainerPairs(words).map(p => p.id))
    history.completedIds = history.order.slice(1)
    storage.setItem(VOCABULARY_MATCH_HISTORY_KEY, JSON.stringify(history))
  }
  const create = () => kind === 't1' ? useTrainerSession() : useVocabularyMatchSession(storage)
  const t = create()
  if (kind === 't1') (t as ReturnType<typeof useTrainerSession>).start('numbers')
  else (t as ReturnType<typeof useVocabularyMatchSession>).start()
  for (let i = 0; i < 5; i++) {
    const ids = t.currentRound.value!.leftOrder
    if (i === 2) t.attempt(ids[0]!, ids[1]!)
    for (const id of ids) t.attempt(id, id)
    t.advance()
  }
  const done = t.session.value!
  const recorded = writes()
  const { review, retry } = passes(kind, done, 1)
  assert.equal(mistakeReport(review).errors, 1)
  assert.equal(Object.keys(review.rounds[0]!.mistakesByPair).length, 2)
  assert.deepEqual(retry.rounds[0]!.pairs, done.rounds[2]!.pairs)
  assert.deepEqual(retry.rounds[0]!.foundPairIds, [])
  assert.deepEqual(retry.rounds[0]!.mistakesByPair, {})
  const resumed = create()
  resumed.restore(retry)
  for (const id of resumed.currentRound.value!.leftOrder) resumed.attempt(id, id)
  resumed.advance()
  assert.ok(resumed.session.value!.completed)
  assert.equal(mistakeReport(resumed.session.value!).remaining, 0)
  assert.equal(writes(), recorded)
  resumed.restart()
  const next = resumed.session.value!
  assert.equal(next.rounds.length, 5)
  if (kind === 't5') {
    const excluded = new Set(done.rounds.flatMap(r => r.leftOrder))
    assert.equal(excluded.size, 20)
    assert.deepEqual(new Set(reviewOf(retry)!.pairOrder!.flatMap(r => r.leftOrder)), excluded)
    assert.equal(JSON.parse(storage.getItem(VOCABULARY_MATCH_HISTORY_KEY)!).cycle, 1)
    assert.deepEqual(next.rounds.flatMap(r => r.leftOrder).filter(id => excluded.has(id)), [])
  } else {
    assert.notDeepEqual(next.rounds[0]!.rightOrder, done.rounds[0]!.rightOrder)
  }
})

test('T2 keeps omissions and false choices together, then clears both', ctx => {
  ctx.mock.method(Math, 'random', () => 0.999999)
  const t = useMultiSelectSession()
  t.start('numbers')
  for (let i = 0; i < 10; i++) {
    const options = t.currentQuestion.value!.question.options
    const right = options.filter(o => o.correct)
    for (const o of i ? right : [right[0]!, options.find(o => !o.correct)!]) t.toggleOption(o.id)
    t.checkAnswer()
    t.advance()
  }
  const full = t.session.value!
  const { review, retry } = passes('t2', full, 1)
  const before = review.rounds[0]!.questions[0]!
  assert.ok(before.missedOptionIds.length)
  assert.equal(before.incorrectOptionIds.length, 1)
  const after = retry.rounds[0]!.questions[0]!
  assert.deepEqual(after.question, before.question)
  assert.notDeepEqual(after.optionOrder, before.optionOrder)
  assert.deepEqual([...after.selectedOptionIds, ...after.missedOptionIds, ...after.incorrectOptionIds], [])
  t.restore(retry)
  for (const option of after.question.options) if (option.correct) t.toggleOption(option.id)
  assert.equal(t.checkAnswer(), 'checked')
  assert.equal(t.currentQuestion.value!.isCorrect, true)
  t.advance()
  assert.ok(t.session.value!.completed)
  assert.equal(t.results.value!.totalQuestions, 1)
  assert.equal(t.results.value!.correctAnswers, 1)
  assert.deepEqual(mistakeReport(t.session.value!).original, { correct: 9, total: 10 })
  t.restart()
  assert.notDeepEqual(t.currentQuestion.value!.optionOrder, full.rounds[0]!.questions[0]!.optionOrder)
})

test('T4 preserves the task and clears the sequence without presenting a solved order', () => {
  const t = useOrderItemsSession()
  t.start('numbers')
  for (let i = 0; i < 10; i++) {
    const order = getOrderItemsCorrectOrder(t.currentQuestion.value!.question)
    for (const card of i ? order : order.reverse()) t.selectCard(card.id)
    t.checkAnswer()
    t.advance()
  }
  const { review, retry } = passes('t4', t.session.value!, 1)
  const item = retry.rounds[0]!.questions[0]!
  assert.deepEqual(item.question, review.rounds[0]!.questions[0]!.question)
  assert.deepEqual(item.selectedOrder, [])
  assert.equal(isOrderItemsOrderCorrect(item.question, item.cardOrder), false)
  t.restore(retry)
  for (const card of getOrderItemsCorrectOrder(item.question)) t.selectCard(card.id)
  t.checkAnswer()
  assert.equal(t.currentQuestion.value!.isCorrect, true)
  t.advance()
  assert.ok(t.session.value!.completed)
  assert.equal(t.results.value!.totalQuestions, 1)
  assert.equal(t.results.value!.correctAnswers, 1)
  assert.deepEqual(mistakeReport(t.session.value!).original, { correct: 9, total: 10 })
})

test('T3 narrows three mistakes to one, then finishes without changing the original score', () => {
  const t = useFillGapSession()
  function answer(correct: boolean) {
    const { optionOrder, question } = t.currentQuestion.value!
    t.selectOption(optionOrder.find(id => (id === question.correctOptionId) === correct)!)
    t.checkAnswer()
    t.advance()
  }
  t.start('object-pronouns')
  for (let i = 0; i < 10; i++) answer(i >= 3)
  const original = t.session.value!
  const { retry } = passes('t3', original, 3)
  t.restore(retry)
  answer(true)
  answer(false)
  t.restore(restored('t3', t.session.value!))
  answer(true)
  const partial = t.session.value!
  assert.equal(mistakeReport(partial).remaining, 1)
  const last = passes('t3', partial, 1).retry
  assert.deepEqual(last.rounds[0]!.questions[0]!.question, original.rounds[0]!.questions[1]!.question)
  t.restore(last)
  answer(true)
  const score = mistakeReport(t.session.value!)
  assert.equal(score.remaining, 0)
  assert.deepEqual(score.original, { correct: 7, total: 10 })
  assert.equal(mistakeSession(t.session.value!, 'retry'), null)
  t.start('object-pronouns')
  for (let i = 0; i < 10; i++) answer(true)
  assert.equal(mistakeSession(t.session.value!, 'review'), null)
})

test('T6 retains the dialogue and records only ordinary answers', () => {
  const { storage, writes } = memory()
  const t = useDialogueSession({ storage })
  t.start()
  for (let i = 0; i < 10; i++) {
    const { optionOrder, question } = t.currentQuestion.value!
    t.selectOption(i ? question.correctOptionId : optionOrder.find(id => id !== question.correctOptionId)!)
    t.checkAnswer()
    t.advance()
  }
  const recorded = writes()
  const { review, retry } = passes('t6', t.session.value!, 1)
  t.restore(retry)
  const q = t.currentQuestion.value!
  assert.deepEqual(q.question, review.rounds[0]!.questions[0]!.question)
  assert.equal(q.selectedOptionId, null)
  t.selectOption(q.question.correctOptionId)
  t.checkAnswer()
  t.advance()
  assert.ok(t.session.value!.completed)
  assert.equal(writes(), recorded)
})

test('T7 groups just the failed questions by passage, including a one-question round', () => {
  const { storage, writes } = memory()
  const t = useReadingComprehensionSession({ storage })
  function read(errors: number) {
    for (const { question, optionOrder } of t.currentRound.value!.questions) {
      t.selectOption(question.id, errors-- > 0 ? optionOrder.find(v => v !== question.correctOptionId)! : question.correctOptionId)
    }
    t.checkRound()
    t.advance()
  }
  t.start()
  for (const n of [1, 0, 2, 0, 0]) read(n)
  const done = t.session.value!
  const recorded = writes()
  const { retry } = passes('t7', done, 3)
  assert.deepEqual(retry.rounds.map(r => r.questions.length), [1, 2])
  assert.deepEqual(retry.rounds.map(r => r.text.id), [done.rounds[0]!.text.id, done.rounds[2]!.text.id])
  assert.equal(retry.rounds[0]!.questions[0]!.question.id, done.rounds[0]!.questions[0]!.question.id)
  t.restore(retry)
  read(0)
  t.restore(restored('t7', t.session.value!))
  read(0)
  assert.ok(t.session.value!.completed)
  assert.equal(mistakeReport(t.session.value!).remaining, 0)
  assert.equal(writes(), recorded)
})

test('T10 one-tap retries leave the article history and session count unchanged', () => {
  const { storage, writes } = memory()
  const t = useArticleGenderSession({ storage })
  t.start()
  for (let i = 0; i < 20; i++) {
    const { noun, optionOrder } = t.currentQuestion.value!
    t.answer(i < 5 ? optionOrder.find(a => a !== noun.article)! : noun.article)
    t.advance()
  }
  const recorded = writes()
  const { review, retry } = passes('t10', t.session.value!, 5)
  t.restore(retry)
  for (const q of review.rounds.flatMap(r => r.questions)) {
    assert.equal(t.currentQuestion.value!.noun.wordId, q.noun.wordId)
    assert.equal(t.currentQuestion.value!.selectedArticle, null)
    t.answer(q.noun.article)
    assert.ok(t.currentQuestion.value!.isCorrect)
    t.advance()
  }
  assert.ok(t.session.value!.completed)
  assert.equal(writes(), recorded)
})

test('T11 retries all three mechanics, preserving context and changing the initial dial', () => {
  const { storage, writes } = memory()
  const t = useClockTimeSession(storage)
  t.start({ mode: 'mixed', level: 'full' })
  const seen = new Set<string>()
  for (let i = 0; i < 10; i++) {
    const q = t.current.value!.question
    t.select(seen.has(q.mechanic) ? q.minute : q.mechanic === 'set' ? q.initial : q.options.find(v => v !== q.minute)!)
    seen.add(q.mechanic)
    t.check()
    t.advance()
  }
  const recorded = writes()
  const { review, retry } = passes('t11', t.session.value!, 3)
  assert.deepEqual(retry.settings, review.settings)
  t.restore(retry)
  for (const { question: before } of review.rounds.flat()) {
    const { question, selected } = t.current.value!
    assert.equal(question.mechanic, before.mechanic)
    assert.equal(question.context, before.context)
    assert.equal(question.minute, before.minute)
    if (question.mechanic === 'set' && before.mechanic === 'set') {
      assert.equal(selected, question.initial)
      assert.ok(supportedClockMinutes(retry.settings).includes(question.initial))
      assert.notEqual(selected, before.initial)
      assert.notEqual(selected, before.minute)
    } else assert.equal(selected, null)
    t.select(question.minute)
    t.check()
    t.advance()
  }
  assert.ok(t.session.value!.completed)
  assert.equal(mistakeReport(t.session.value!).remaining, 0)
  assert.equal(writes(), recorded)
})
