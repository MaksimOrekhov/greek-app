import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { READING_QUESTIONS_PER_ROUND, READING_ROUND_COUNT } from '../src/data/trainers/readingTexts.ts'
import { trainerRoutes } from '../src/data/trainers/routes.ts'
import { trainerTopics, validateTrainerRegistry } from '../src/data/trainers/topics.ts'
import { readingTrainingSize, searchTrainerTopics, trainerExercises } from '../src/lib/trainers/catalog.ts'
import { matchProgress } from '../src/lib/trainers/matchPresentation.ts'
import { questionContinueLabel, questionProgress } from '../src/lib/trainers/questionPresentation.ts'

test('trainer catalog finds normalized titles, descriptions and registered exercise names in registry order', () => {
  assert.deepEqual(searchTrainerTopics('  ΕΙΜΑΙ  ').map(topic => topic.id), ['verb-eimai'])
  assert.deepEqual(searchTrainerTopics('είμαι').map(topic => topic.id), ['verb-eimai'])
  assert.deepEqual(searchTrainerTopics('  СЧЕТНОЙ   форме ').map(topic => topic.id), ['numbers'])
  assert.deepEqual(searchTrainerTopics('раСставь  по порЯдку').map(topic => topic.id), ['numbers'])
  assert.deepEqual(searchTrainerTopics('Найди все правильные'), trainerTopics.filter(topic => topic.availableExercises.includes('multi-select')))
  assert.deepEqual(searchTrainerTopics(' '), trainerTopics)
  assert.deepEqual(searchTrainerTopics('нет совпадений'), [])
  assert.equal(new Set(trainerTopics.map(topic => topic.id)).size, 15)
  assert.deepEqual(validateTrainerRegistry(), [])
  assert.equal(readingTrainingSize, `${READING_ROUND_COUNT} текстов · ${READING_ROUND_COUNT * READING_QUESTIONS_PER_ROUND} вопросов`)
})

test('trainer catalog exercises use the original lazy routes, including standalone routes', () => {
  assert.deepEqual(trainerRoutes.map(route => route.path), [
    '/trainers', '/trainers/dialogues', '/trainers/reading-comprehension', '/trainers/noun-articles',
    '/trainers/vocabulary/match-pairs', '/trainers/clock-time', '/trainers/:topicId/fill-gaps', '/trainers/:topicId/multi-select',
    '/trainers/:topicId/order-items', '/trainers/:topicId',
  ])
  assert.ok(trainerRoutes.every(route => typeof route.component === 'function'))
  for (const topic of trainerTopics) {
    for (const exercise of topic.availableExercises) {
      const expected = exercise === 'match-pairs' ? '/trainers/:topicId' : `/trainers/:topicId/${exercise}`
      assert.equal(trainerRoutes.find(route => route.name === trainerExercises[exercise].route)?.path, expected)
    }
  }
})

test('trainer progress uses position and separate errors with actual session lengths', () => {
  const shape = { rounds: [{ questions: [1] }, { questions: [2, 3, 4] }], currentRoundIndex: 1, currentQuestionIndex: 1, completed: false }
  assert.deepEqual(questionProgress(shape), { label: 'Задание 3 из 4', value: 3, max: 4, round: 'Раунд 2 из 2' })
  assert.equal(questionContinueLabel({ ...shape, currentRoundIndex: 0, currentQuestionIndex: 0 }), 'Следующий раунд')
  assert.equal(questionContinueLabel(shape), 'Следующее задание')
  assert.equal(questionContinueLabel({ ...shape, currentQuestionIndex: 2 }), 'Показать результат')
  assert.equal(questionProgress({ ...shape, completed: true }), undefined)
  const round = { number: 1, pairs: [{ id: 'one', prompt: 'один', answer: 'ένα' }], leftOrder: ['one'],
    rightOrder: ['one'], foundPairIds: [], mistakesByPair: { one: 3 }, errors: 3, firstTryCorrect: 0, completed: false }
  assert.deepEqual(matchProgress({ rounds: [round], topicId: 'numbers', currentRoundIndex: 0, completed: false }, round), {
    label: 'Найдено пар: 0 из 1', value: 0, max: 1, round: 'Раунд 1 из 1', detail: 'Ошибочных попыток: 3',
  })
})

// Reviewed trainer banks and the current vocabulary source.
const reviewedBanks = [
  ['src/data/trainers/generation/fillGapContent.ts', 'd1b4bd00c34dbf3483a67d107466ea409f54d172f30f34c88a56b5aa150b39d4'],
  ['src/data/trainers/generation/verifiedContent.ts', '8d5458f7a8db86ab421bace050e0f3d4c001f6c73625ae9fd76bbe44802ac966'],
  ['src/data/trainers/pairSets.ts', 'a2d701b02938c3b08e1facea7c4f48aecd7d7798e7d0873460d44a7adaa2e572'],
  ['src/data/trainers/multiSelectQuestions.ts', 'd9d09cb0909c0c9062115dddd07639fcc9262a9ec8d9f0c75ce81e55ba38e2cf'],
  ['src/data/trainers/fillGapQuestions.ts', 'fff9bd57053733dfbb06769ab51b349297a62722cbe430a62e70618f9150ef27'],
  ['src/data/trainers/orderItemsQuestions.ts', '726bedbe8044f6fd7211942b986e846be727e520eced649c53bc70a124543c73'],
  ['src/data/trainers/orderItemsContent.ts', '165eb6fee0b583de939ac70770ed64808df8df95a2bd131cb5e268f2cc4574bf'],
  ['src/data/trainers/dialogueQuestions.ts', '2a50577fc37e108eba63ee14b7b30fa8b757453587de9382ef5b514d5f21391d'],
  ['src/data/trainers/readingTexts.ts', '3d30e7bb0083bf98eef3eff2b567aee2806e1d892cc1912a5a0acab3fda6d53a'],
  ['src/data/trainers/verifiedArticleNouns.ts', 'b83591ece800e92fc5d0f2f188d9c38dfb5691282321104a1e7554ec3a60c348'],
  ['src/data/words.ts', '43536c1c7ba60469a49a5459b99e623192a831450cc98993a560d7676d121891'],
] as const

test('trainer content, generator source tables and dictionary match reviewed revisions', () => {
  for (const [file, hash] of reviewedBanks) {
    const source = readFileSync(new URL('../' + file, import.meta.url))
    assert.equal(createHash('sha256').update(source).digest('hex'), hash, file)
  }
})
