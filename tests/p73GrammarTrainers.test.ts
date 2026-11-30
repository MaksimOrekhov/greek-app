import assert from 'node:assert/strict'
import test from 'node:test'
import { completeFillGapSentence, trainerFillGapQuestions, validateFillGapQuestionBank } from '../src/data/trainers/fillGapQuestions.ts'
import { trainerPairSets } from '../src/data/trainers/pairSets.ts'
import { getTrainerTopic } from '../src/data/trainers/topics.ts'
import { generatedFillGapTemplates } from '../src/lib/trainers/fillGap/fillGapGenerator.ts'
import { advanceFillGapSession, checkFillGapAnswer, createFillGapSession, getFillGapSessionResults, restartFillGapSession, selectFillGapOption } from '../src/lib/trainers/fillGap/fillGapSession.ts'
import { advanceTrainerSession, createTrainerSession, getTrainerSessionResults, submitTrainerMatch } from '../src/lib/trainers/session.ts'
import { contextualCompletions, equivalentAnswers, p73GapKeys, p73PairAnchors, p73PairReference } from './fixtures/p73GrammarReference.ts'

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

test('P73/W34 fixed questions match each independent key and avoid competing variants', () => {
  assert.deepEqual(validateFillGapQuestionBank(), [])
  for (const [topic, keys] of Object.entries(p73GapKeys)) {
    const checkedKeys = new Map(keys.trim().split('\n').map((row) => row.split('|') as [string, string]))
    const entries = trainerFillGapQuestions.filter(({ topicId, id }) => topicId === topic && (topic !== 'object-pronouns' || id.startsWith('object-pronouns-p73-')))
    assert.equal(entries.length, checkedKeys.size, topic)
    assert.equal(new Set(entries.map(({ hint }) => hint)).size, entries.length, topic)
    for (const item of entries) {
      const target = checkedKeys.get(item.id.slice(topic.length + 1))
      assert.ok(target, item.id)
      assert.deepEqual(item.options.filter(({ text }) => text === target).map(({ id }) => id), [item.correctOptionId], item.id)
      const options = item.options.map(({ text }) => text.toLocaleLowerCase('el'))
      for (const alternatives of equivalentAnswers) {
        assert.ok(alternatives.filter((form) => options.includes(form)).length <= 1, item.id)
      }
      const sentence = completeFillGapSentence(item)
      assert.match(sentence, /^[\p{Lu}].*[.;!]$/u, item.id)
      assert.doesNotMatch(sentence, / {2}|\s+[.;!,]|___/u, item.id)
      if (contextualCompletions[item.id]) assert.equal(sentence, contextualCompletions[item.id], item.id)
    }
  }
  const pairs = Object.values(trainerPairSets).flatMap((set) => set.pairs)
  for (const [id, prompt, answer] of p73PairReference) {
    assert.deepEqual(pairs.find((pair) => pair.id === id), { id, prompt, answer })
  }
  const checkedPairs = new Set<string>(p73PairReference.map(([id]) => id))
  for (const [topic, anchors] of Object.entries(p73PairAnchors)) {
    for (const row of anchors.trim().split('\n')) {
      const [suffix, prompt, answer] = row.split('|') as [string, string, string]
      const id = topic + '-' + suffix
      assert.ok(!checkedPairs.has(id), id)
      checkedPairs.add(id)
      const pair = pairs.find((item) => item.id === id)
      assert.ok(pair?.prompt.includes(prompt), id)
      assert.ok(pair?.answer.includes(answer), id)
    }
  }
  const appendedIds = Object.keys(p73GapKeys).flatMap((topic) => trainerPairSets[topic]!.pairs
    .filter(({ id }) => topic !== 'object-pronouns' || id.startsWith('object-pronouns-p73-'))
    .map(({ id }) => id))
  assert.deepEqual([...checkedPairs].sort(), appendedIds.sort())
})

for (const [topic, keys] of Object.entries(p73GapKeys)) {
  test('P73/W34 covers T1 and T3 banks and restart over 100 seeds for ' + topic, () => {
    assert.deepEqual(getTrainerTopic(topic)?.availableExercises, ['match-pairs', 'fill-gaps'])
    assert.deepEqual(generatedFillGapTemplates(topic), [])
    const pairs = trainerPairSets[topic]!.pairs
    const expectedTotal = keys.trim().split('\n').length + (topic === 'object-pronouns' ? 20 : 0)
    assert.equal(pairs.length, topic === 'object-pronouns' ? 24 : 16)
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
    assert.equal(seenQuestions.size, expectedTotal)
  })
}
