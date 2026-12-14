import assert from 'node:assert/strict'
import test from 'node:test'
import { completeFillGapSentence, trainerFillGapQuestions, validateFillGapQuestionBank } from '../src/data/trainers/fillGapQuestions.ts'
import { trainerPairSets } from '../src/data/trainers/pairSets.ts'
import { getTrainerTopic } from '../src/data/trainers/topics.ts'
import { generatedFillGapTemplates } from '../src/lib/trainers/fillGap/fillGapGenerator.ts'
import { advanceFillGapSession, checkFillGapAnswer, createFillGapSession, getFillGapSessionResults, restartFillGapSession, selectFillGapOption } from '../src/lib/trainers/fillGap/fillGapSession.ts'
import { advanceTrainerSession, createTrainerSession, getTrainerSessionResults, submitTrainerMatch } from '../src/lib/trainers/session.ts'
import { ageNumberForms, ageNumeralContexts, conjugationContexts, equivalentAnswers, objectPronounForms, objectPronounReferents, p73GapReference, p73PairReference, presentForms } from './fixtures/p73GrammarReference.ts'

function seeded(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function uniqueTexts(texts: readonly string[]): number {
  return new Set(texts.map((text) => text.normalize('NFC').trim().toLowerCase())).size
}

function referenceRows(content: string) {
  return content.trim().split('\n').map((row) => row.split('|'))
}

const gapById = new Map(trainerFillGapQuestions.map((question) => [question.id, question]))
const lowerGreek = (text: string) => text.toLocaleLowerCase('el')

test('P73/W34 T1 pairs match all 72 full bilingual references', () => {
  let checked = 0
  for (const [topic, reference] of Object.entries(p73PairReference)) {
    const expected = referenceRows(reference).map(([suffix, prompt, answer]) => ({ id: topic + '-' + suffix, prompt, answer }))
    const actual = trainerPairSets[topic]!.pairs.filter(({ id }) => !id.includes('-p84-') && (topic !== 'object-pronouns' || id.startsWith('object-pronouns-p73-')))
    assert.deepEqual([...actual].sort((a, b) => a.id.localeCompare(b.id)), expected.sort((a, b) => a.id.localeCompare(b.id)), topic)
    checked += expected.length
  }
  assert.equal(checked, 72)
})

test('P73/W34 T3 matches all 116 reviewed sentences, translations and rejected options', () => {
  assert.deepEqual(validateFillGapQuestionBank(), [])
  let checked = 0
  for (const [topic, reference] of Object.entries(p73GapReference)) {
    const rows = referenceRows(reference)
    const entries = trainerFillGapQuestions.filter(({ topicId, id }) => topicId === topic && !/-p(?:81|84)-/.test(id) && (topic !== 'object-pronouns' || id.startsWith('object-pronouns-p73-')))
    assert.deepEqual(entries.map(({ id }) => id).sort(), rows.map(([suffix]) => topic + '-' + suffix).sort(), topic)
    assert.equal(new Set(entries.map(({ hint }) => hint)).size, entries.length, topic)
    for (const [suffix, russian, greek, correct, rejected] of rows) {
      const item = gapById.get(topic + '-' + suffix)!
      assert.equal(item.hint, russian, item.id)
      const answer = item.options.find(({ text }) => text === correct)
      assert.equal(answer?.id, item.correctOptionId, item.id)
      assert.equal(completeFillGapSentence(item), greek, item.id)
      const distractors = item.options.filter(({ id }) => id !== answer?.id).map(({ text }) => text)
      assert.deepEqual(distractors.sort(), rejected!.split(',').sort(), item.id)
      const options = item.options.map(({ text }) => lowerGreek(text))
      for (const alternatives of equivalentAnswers) {
        assert.ok(alternatives.filter((form) => options.includes(form)).length <= 1, item.id)
      }
      assert.doesNotMatch(greek!, / {2}|\s+[.;!,]|___/u, item.id)
      checked += 1
    }
  }
  assert.equal(checked, 116)
})

test('the reviewed conjugations leave exactly one option for the subject and person', () => {
  let checked = 0
  for (const [topic, verbs] of Object.entries(conjugationContexts)) {
    for (const [lemma, contexts] of Object.entries(verbs)) {
      const forms = presentForms[lemma as keyof typeof presentForms].map((slot) => slot.split('/'))
      for (const [suffix, person] of Object.entries(contexts)) {
        const item = gapById.get(topic + '-' + suffix)!
        const options = item.options.map(({ text }) => lowerGreek(text))
        assert.ok(options.every((option) => forms.flat().includes(option)), item.id)
        assert.deepEqual(item.options.filter(({ text }) => forms[person]!.includes(lowerGreek(text))).map(({ id }) => id), [item.correctOptionId], item.id)
        checked += 1
      }
    }
  }
  assert.equal(checked, 39)
})

test('age numerals test either the value or the studied form of that same value', () => {
  const tens: Readonly<Record<number, string>> = { 20: 'είκοσι', 30: 'τριάντα', 40: 'σαράντα' }
  for (const [value, valueId, formId] of ageNumeralContexts) {
    const tensForm = tens[Math.floor(value / 10) * 10]
    const [, counting, other, genitive] = ageNumberForms.find(([unit]) => unit === value % 10)!
    const valueQuestion = gapById.get('age-and-numbers-' + valueId)!
    const formQuestion = gapById.get('age-and-numbers-' + formId)!
    for (const item of [valueQuestion, formQuestion]) {
      assert.ok(completeFillGapSentence(item).endsWith(tensForm + ' ' + genitive + ' χρονών.'), item.id)
    }
    assert.deepEqual(valueQuestion.options.map(({ text }) => text).sort(), ageNumberForms.map(([, , , form]) => form).sort(), valueQuestion.id)
    assert.deepEqual(formQuestion.options.map(({ text }) => text).sort(), [genitive, counting, other].sort(), formQuestion.id)
    assert.match(formQuestion.instruction, /по изученной модели/u, formQuestion.id)
    assert.ok(formQuestion.explanation.includes(tensForm + ' ' + counting), formQuestion.id)
    assert.ok(formQuestion.explanation.includes(genitive), formQuestion.id)
  }
})

test('object clitics point to the intended referent from the active speaker’s perspective', () => {
  for (const [suffix, referent] of Object.entries(objectPronounReferents)) {
    const item = gapById.get('object-pronouns-' + suffix)!
    const referents = item.options.map(({ text }) => objectPronounForms[lowerGreek(text)])
    assert.ok(referents.every(Boolean), item.id)
    assert.deepEqual(item.options.filter((_, index) => referents[index] === referent).map(({ id }) => id), [item.correctOptionId], item.id)
    if (item.options.some(({ text }) => text === 'Τ’')) {
      assert.match(item.explanation, /το или τα/u, item.id)
    }
  }
})

for (const [topic, reference] of Object.entries(p73GapReference)) {
  test('P73/W34 covers T1 and T3 banks and restart over 100 seeds for ' + topic, () => {
    assert.deepEqual(getTrainerTopic(topic)?.availableExercises, ['match-pairs', 'fill-gaps'])
    assert.deepEqual(generatedFillGapTemplates(topic), [])
    const pairs = trainerPairSets[topic]!.pairs
    const expectedTotal = referenceRows(reference).length + (topic === 'object-pronouns' ? 26 : topic === 'present-tense-actions' ? 10 : 0)
    const newPairCounts: Readonly<Record<string, number>> = { 'present-tense-actions': 14, 'days-and-parts-of-day': 7, 'object-pronouns': 3 }
    const newGapCounts: Readonly<Record<string, number>> = { 'present-tense-actions': 29, 'days-and-parts-of-day': 2, 'object-pronouns': 4 }
    assert.equal(pairs.length, (topic === 'object-pronouns' ? 24 : 16) + (newPairCounts[topic] ?? 0))
    assert.equal(uniqueTexts(pairs.map(({ prompt }) => prompt)), pairs.length)
    assert.equal(uniqueTexts(pairs.map(({ answer }) => answer)), pairs.length)

    const seenPairs = new Set<string>()
    const seenQuestions = new Set<string>()
    for (let seed = 1; seed <= 100; seed += 1) {
      let matches = createTrainerSession(topic, pairs, seeded(seed))
      let gaps = createFillGapSession(topic, trainerFillGapQuestions, seeded(seed))
      assert.equal(matches.rounds.length, 5)
      assert.equal(gaps.rounds.length, 5)
      for (const round of matches.rounds) {
        assert.equal(round.pairs.length, 4)
        assert.equal(uniqueTexts(round.pairs.map(({ prompt }) => prompt)), 4)
        assert.equal(uniqueTexts(round.pairs.map(({ answer }) => answer)), 4)
        for (const pair of round.pairs) {
          seenPairs.add(pair.id)
          matches = submitTrainerMatch(matches, pair.id, pair.id).session
        }
        matches = advanceTrainerSession(matches)
      }
      assert.equal(getTrainerSessionResults(matches).foundPairs, 20)
      assert.ok(matches.completed)
      const sessionIds = new Set<string>()
      for (const round of gaps.rounds) {
        assert.equal(round.questions.length, 2)
        for (const { question } of round.questions) {
          seenQuestions.add(question.id)
          sessionIds.add(question.id)
          const distractor = question.options.find(({ id }) => id !== question.correctOptionId)!
          gaps = selectFillGapOption(gaps, distractor.id).session
          gaps = selectFillGapOption(gaps, question.correctOptionId).session
          const checked = checkFillGapAnswer(gaps)
          assert.equal(checked.outcome, 'checked')
          gaps = advanceFillGapSession(checked.session)
        }
      }
      assert.equal(sessionIds.size, 10)
      assert.equal(getFillGapSessionResults(gaps).correctAnswers, 10)
      assert.ok(gaps.completed)
      const restartedMatches = createTrainerSession(topic, pairs, seeded(seed + 100), matches)
      const restartedGaps = restartFillGapSession(gaps, trainerFillGapQuestions, [], seeded(seed + 100))
      assert.equal(restartedMatches.completed, false)
      assert.equal(restartedGaps.completed, false)
      assert.ok(restartedGaps.rounds.every(({ questions }) => questions.every(({ selectedOptionId }) => selectedOptionId === null)))
    }
    assert.equal(seenPairs.size, pairs.length)
    assert.equal(seenQuestions.size, expectedTotal + (newGapCounts[topic] ?? 0))
  })
}
