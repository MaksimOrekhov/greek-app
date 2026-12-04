import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createMemoryHistory, createRouter } from 'vue-router'
import { trainerFillGapQuestions, completeFillGapSentence, validateFillGapQuestionBank } from '../src/data/trainers/fillGapQuestions.ts'
import type { FillGapQuestion } from '../src/data/trainers/fillGapQuestions.ts'
import { trainerMultiSelectQuestions } from '../src/data/trainers/multiSelectQuestions.ts'
import { trainerTopics } from '../src/data/trainers/topics.ts'
import { trainerRoutes } from '../src/data/trainers/routes.ts'
import { createTrainerSession } from '../src/lib/trainers/session.ts'
import { createMultiSelectSession } from '../src/lib/trainers/multiSelectSession.ts'
import {
  loadRecentQuestionSignatures,
  rememberGeneratedQuestions,
  type MultiSelectHistoryStorage,
} from '../src/lib/trainers/generation/questionHistory.ts'
import { generateMultiSelectQuestions } from '../src/lib/trainers/generation/multiSelectGenerator.ts'
import {
  advanceFillGapSession,
  checkFillGapAnswer,
  createFillGapSession,
  getFillGapSessionResults,
  restartFillGapSession,
  selectFillGapOption,
  FILL_GAP_QUESTIONS_PER_ROUND,
  FILL_GAP_ROUND_COUNT,
  FILL_GAP_SESSION_QUESTION_COUNT,
} from '../src/lib/trainers/fillGap/fillGapSession.ts'
import {
  availableNumberSequences,
  generateFillGapQuestions,
  generatedFillGapTemplates,
} from '../src/lib/trainers/fillGap/fillGapGenerator.ts'
import {
  FILL_GAP_NUMBER_PRICE_CONTEXTS,
  FILL_GAP_PERSONAL_PRONOUNS,
  FILL_GAP_PRONOUN_REFERENCE_CONTEXTS,
} from '../src/data/trainers/generation/fillGapContent.ts'
import {
  NOUN_CASE_ACCEPTED_VARIANT_REFERENCE,
  NOUN_ACCUSATIVE_QUESTION_REFERENCE,
  NOUN_CASE_FORM_REFERENCE,
} from './fixtures/nounAccusativeReference.ts'
import {
  fillGapQuestionSignature,
  fillGapQuestionContextSignature,
  fillGapQuestionSituationSignature,
  loadRecentFillGapSignatures,
  loadRecentFillGapContextSignatures,
  rememberFillGapQuestions,
  FILL_GAP_HISTORY_LIMIT_PER_TEMPLATE,
  FILL_GAP_HISTORY_VERSION,
  type FillGapHistoryStorage,
} from '../src/lib/trainers/fillGap/questionHistory.ts'

function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

const pronounVerbForms: Record<string, string[]> = {
  εγώ: ['είμαι'], εσύ: ['είσαι'], αυτός: ['είναι'], αυτή: ['είναι'], αυτό: ['είναι'],
  εμείς: ['είμαστε'], εσείς: ['είστε', 'είσαστε'], αυτοί: ['είναι'], αυτές: ['είναι'], αυτά: ['είναι'],
}
const pronounByHint: Array<[string, string]> = [
  ['я ', 'Εγώ'], ['ты ', 'Εσύ'], ['он ', 'Αυτός'], ['она ', 'Αυτή'], ['этот предмет ', 'Αυτό'], ['эта вещь ', 'Αυτό'],
  ['мы ', 'Εμείς'], ['вы ', 'Εσείς'], ['эти мужчины ', 'Αυτοί'], ['эти женщины ', 'Αυτές'], ['эти вещи ', 'Αυτά'],
  ['иван из сербии', 'Αυτός'], ['линда из албании', 'Αυτή'], ['иван и линда здесь', 'Αυτοί'],
  ['подруги дома', 'Αυτές'], ['книга здесь', 'Αυτό'], ['книги дома', 'Αυτά'],
]
const dialoguePronounByHint: Record<string, string> = {
  'я здесь. а ты': 'εσύ',
  'ты дома. а я': 'εγώ',
  'мы здесь. а вы': 'εσείς',
  'я из сербии. а ты': 'εσύ',
}

const possessionNouns: Record<string, { russian: string; gender: 'masculine' | 'feminine' | 'plural' }> = {
  'το σπίτι': { russian: 'дом', gender: 'masculine' },
  'το βιβλίο': { russian: 'книга', gender: 'feminine' },
  'η μουσική': { russian: 'музыка', gender: 'feminine' },
  'τα βιβλία': { russian: 'книги', gender: 'plural' },
  'τα σπίτια': { russian: 'дома', gender: 'plural' },
}
const possessiveTranslations: Record<string, Record<'masculine' | 'feminine' | 'plural', string>> = {
  μου: { masculine: 'мой', feminine: 'моя', plural: 'мои' },
  σου: { masculine: 'твой', feminine: 'твоя', plural: 'твои' },
  του: { masculine: 'его', feminine: 'его', plural: 'его' },
  της: { masculine: 'её', feminine: 'её', plural: 'её' },
  μας: { masculine: 'наш', feminine: 'наша', plural: 'наши' },
  σας: { masculine: 'ваш', feminine: 'ваша', plural: 'ваши' },
  τους: { masculine: 'их', feminine: 'их', plural: 'их' },
}
const recipientTranslations: Record<string, string> = {
  μου: 'мне', σου: 'тебе', του: 'ему', της: 'ей', μας: 'нам', σας: 'вам', τους: 'им',
}
const numberByWord: Record<string, number> = {
  μηδέν: 0, ένα: 1, δύο: 2, τρία: 3, τέσσερα: 4, πέντε: 5, έξι: 6, επτά: 7, οκτώ: 8, εννέα: 9,
  δέκα: 10, έντεκα: 11, δώδεκα: 12, δεκατρία: 13, δεκατέσσερα: 14, δεκαπέντε: 15, δεκαέξι: 16,
  δεκαεπτά: 17, δεκαοκτώ: 18, δεκαεννέα: 19, είκοσι: 20, 'είκοσι ένα': 21, 'είκοσι δύο': 22,
  'είκοσι τρία': 23, 'είκοσι τέσσερα': 24, 'είκοσι πέντε': 25, 'είκοσι οκτώ': 28, τριάντα: 30,
  'τριάντα ένα': 31, 'τριάντα τέσσερα': 34, σαράντα: 40, 'σαράντα τρία': 43, πενήντα: 50,
  'πενήντα τρία': 53, εξήντα: 60, 'εξήντα τρία': 63, εβδομήντα: 70, 'εβδομήντα τρία': 73,
  ογδόντα: 80, 'ογδόντα τρία': 83, 'ογδόντα εννέα': 89, ενενήντα: 90, 'ενενήντα τέσσερα': 94,
  εκατό: 100, 'εκατόν ένα': 101, 'εκατόν δύο': 102, 'εκατόν επτά': 107, 'εκατόν είκοσι': 120,
  'εκατόν είκοσι πέντε': 125, 'εκατόν σαράντα': 140, 'εκατόν εβδομήντα οκτώ': 178,
  'εκατόν ενενήντα εννέα': 199, διακόσια: 200,
}

function correctOption(question: FillGapQuestion): FillGapQuestion['options'][number] {
  return question.options.find((option) => option.id === question.correctOptionId)!
}

function normalized(value: string): string {
  return value.normalize('NFC').trim().replace(/[.!?;]+$/u, '').toLocaleLowerCase('ru')
}

function personalExpected(hint: string, templateId: string | undefined): string | undefined {
  if (templateId === 'pronoun-dialogue') return dialoguePronounByHint[normalized(hint)]
  const clue = normalized(hint)
  return pronounByHint.find(([prefix]) => clue.startsWith(prefix))?.[1]
}

function matchesReference(question: FillGapQuestion, candidate: string): boolean {
  const value = candidate.toLocaleLowerCase('el')
  if (question.topicId === 'noun-accusative') {
    const reference = NOUN_ACCUSATIVE_QUESTION_REFERENCE.find((item) => item.id === question.id)
    const choice = reference?.choices.find((item) => normalized(item.text) === normalized(candidate))
    return choice?.case === (reference?.role === 'subject' ? 'nominative' : 'accusative')
  }
  if (question.topicId === 'personal-pronouns') {
    const expected = personalExpected(question.hint, question.templateId)
    if (!expected || candidate !== expected && value !== expected.toLocaleLowerCase('el')) return false
    if (question.templateId === 'pronoun-dialogue') return true
    const form = question.sentenceAfter.trim().split(/\s+/u)[0]
    return pronounVerbForms[value]?.includes(form) ?? false
  }

  if (question.topicId === 'personal-pronouns-genitive') {
    if (question.sentenceBefore.trim()) {
      const nounPhrase = question.sentenceBefore.trim().toLocaleLowerCase('el')
      const noun = possessionNouns[nounPhrase]
      const possessor = possessiveTranslations[value]
      if (!noun || !possessor) return false
      return `${possessor[noun.gender]} ${noun.russian}` === normalized(question.hint)
    }

    const recipient = recipientTranslations[value]
    if (!recipient) return false
    const after = question.sentenceAfter.trim().replace(/[.!?;]+$/u, '')
    let russian: string | undefined
    if (after === 'αρέσει ο καφές') russian = `${recipient} нравится кофе`
    else if (after === 'αρέσει η μουσική') russian = `${recipient} нравится музыка`
    else if (after === 'δίνω το βιβλίο') russian = `я даю ${recipient} книгу`
    else if (after === 'δίνουν ένα βιβλίο') russian = `${recipient} дают книгу`
    return russian === normalized(question.hint)
  }

  if (question.topicId === 'verb-eimai') {
    const subject = question.sentenceBefore.trim().split(/\s+/u)[0]!.toLocaleLowerCase('el')
    const pronoun = pronounVerbForms[subject]
    const allowed = pronoun ?? (subject ? ['είναι'] : [])
    return allowed.includes(value)
  }

  if (question.topicId === 'numbers') {
    if (/^\d+\s*=\s*$/u.test(question.sentenceBefore)) {
      return numberByWord[value] === Number(question.sentenceBefore.match(/^\d+/u)![0])
    }
    if (/^(?:Ο καφές|Το εισιτήριο)/u.test(question.sentenceBefore)) {
      return numberByWord[value] === Number(question.hint.match(/\d+/u)![0])
    }
    const values = question.sentenceBefore.split(',').map((word) => numberByWord[word.trim().toLocaleLowerCase('el')]).filter((item) => item !== undefined)
    if (values.length !== 3) return false
    const step = values[1]! - values[0]!
    return step > 0 && values[2]! - values[1]! === step && numberByWord[value] === values[2]! + step
  }
  return false
}

function assertOneAnswer(question: FillGapQuestion): void {
  const semanticallyValid = question.options.filter((option) => matchesReference(question, option.text))
  assert.equal(semanticallyValid.length, 1, `${question.id}: hint=${question.hint}; before=${question.sentenceBefore}; after=${question.sentenceAfter}; valid=${semanticallyValid.map((item) => item.text).join(', ')}`)
  assert.equal(semanticallyValid[0]!.id, question.correctOptionId, question.id)
}

function assertWordBoundaries(question: FillGapQuestion): void {
  for (const option of question.options) {
    const left = question.sentenceBefore
    const right = question.sentenceAfter
    const touchesLeft = /[\p{L}\p{M}]$/u.test(left) && /^[\p{L}\p{M}]/u.test(option.text)
    const touchesRight = /[\p{L}\p{M}]$/u.test(option.text) && /^[\p{L}\p{M}]/u.test(right)
    assert.equal(touchesLeft || touchesRight, false, `${question.id}: ${left}[${option.text}]${right}`)
  }
}

function answerCurrent(session: ReturnType<typeof createFillGapSession>, correct: boolean) {
  const active = session.rounds[session.currentRoundIndex]!.questions[session.currentQuestionIndex]!
  const option = correct
    ? correctOption(active.question)
    : active.question.options.find((item) => item.id !== active.question.correctOptionId)!
  const selected = selectFillGapOption(session, option.id)
  assert.equal(selected.outcome, 'selected')
  const checked = checkFillGapAnswer(selected.session)
  assert.equal(checked.outcome, 'checked')
  return advanceFillGapSession(checked.session)
}

class MemoryStorage implements FillGapHistoryStorage, MultiSelectHistoryStorage {
  readonly values = new Map<string, string>()
  getItem(key: string): string | null { return this.values.get(key) ?? null }
  setItem(key: string, value: string): void { this.values.set(key, value) }
}

const bankForTopic = (topicId: string) => trainerFillGapQuestions.filter((question) => question.topicId === topicId)
const generatedFillGapTopics = trainerTopics.filter((topic) => generatedFillGapTemplates(topic.id).length > 0)

test('fixed fill-gap bank is valid, expandable, and has at least twelve questions per topic', () => {
  assert.deepEqual(validateFillGapQuestionBank(), [])
  for (const topic of trainerTopics) {
    assert.ok(topic.availableExercises.includes('fill-gaps'))
    const bank = bankForTopic(topic.id)
    assert.ok(bank.length >= 12, topic.id)
    assert.ok(bank.every((question) => question.templateId === undefined), topic.id)
    assert.equal(new Set(bank.map((question) => question.id)).size, bank.length)
    for (const question of bank) {
      assert.ok(question.instruction.trim())
      assert.ok(question.hint.trim())
      assert.ok(question.explanation.trim())
      assert.ok(question.options.length >= 3 && question.options.length <= 4)
      assert.equal(new Set(question.options.map((option) => option.id)).size, question.options.length)
      assert.equal(new Set(question.options.map((option) => normalized(option.text))).size, question.options.length)
      assert.equal(question.options.filter((option) => option.id === question.correctOptionId).length, 1)
      assert.doesNotMatch(question.sentenceBefore + question.sentenceAfter, /_{2,}|□/u)
      assert.ok(completeFillGapSentence(question).trim())
      assertWordBoundaries(question)
      if (generatedFillGapTopics.includes(topic) || NOUN_ACCUSATIVE_QUESTION_REFERENCE.some(({ id }) => id === question.id)) assertOneAnswer(question)
    }
  }
})

test('noun-accusative fixed bank matches independent case forms and has one context-appropriate answer', () => {
  const bank = bankForTopic('noun-accusative').filter(({ id }) => !id.startsWith('noun-accusative-p81-'))
  assert.equal(bank.length, 24)
  assert.deepEqual(new Set(bank.map((question) => question.id)), new Set(NOUN_ACCUSATIVE_QUESTION_REFERENCE.map((item) => item.id)))
  assert.deepEqual(generateFillGapQuestions('noun-accusative', seededRandom(218)), [])

  const articleCases: Record<string, string[]> = {
    ο: ['nominative'], η: ['nominative'], το: ['nominative', 'accusative'],
    τον: ['accusative'], τη: ['accusative'], την: ['accusative'], του: ['genitive'], της: ['genitive'],
  }
  const fullForms = Object.values(NOUN_CASE_FORM_REFERENCE).flatMap((forms) =>
    Object.entries(forms).map(([formCase, form]) => [form, formCase] as const))
  fullForms.push(...NOUN_CASE_ACCEPTED_VARIANT_REFERENCE.map(({ form, case: formCase }) => [form, formCase] as const))

  for (const reference of NOUN_ACCUSATIVE_QUESTION_REFERENCE) {
    const question = bank.find((item) => item.id === reference.id)!
    assert.equal(completeFillGapSentence(question).normalize('NFC'), reference.sentence.normalize('NFC'), question.id)
    assert.equal(question.hint, reference.hint, question.id)
    assert.deepEqual(question.options.map((option) => option.text), reference.choices.map((choice) => choice.text), question.id)

    for (const choice of reference.choices) {
      const matchingForms = fullForms.filter(([form]) => normalized(form) === normalized(choice.text))
      const articleOnlyCases = articleCases[choice.text.toLocaleLowerCase('el')] ?? []
      const possibleCases = new Set([...matchingForms.map(([, formCase]) => formCase), ...articleOnlyCases])
      if (choice.case === 'invalid') assert.equal(possibleCases.size, 0, `${question.id}: ${choice.text} must not be a normative case form`)
      else assert.ok(possibleCases.has(choice.case), `${question.id}: ${choice.text} must be independently recorded as ${choice.case}`)
    }

    const targetCase = reference.role === 'subject' ? 'nominative' : 'accusative'
    assert.equal(reference.choices.filter((choice) => choice.case === targetCase).length, 1, question.id)
    assert.equal(reference.choices.find((choice) => choice.case === targetCase)?.text,
      question.options.find((option) => option.id === question.correctOptionId)?.text, question.id)
    assertOneAnswer(question)
  }

  const shirtReference = NOUN_ACCUSATIVE_QUESTION_REFERENCE.find((item) => item.id === 'acc-buy-shirt-neuter-o')!
  assert.equal(shirtReference.choices.find((choice) => choice.text === 'του πουκάμισου')?.case, 'genitive')
  assert.equal(NOUN_CASE_ACCEPTED_VARIANT_REFERENCE.find((item) => item.form === 'του πουκάμισου')?.case, 'genitive')
})

test('noun-accusative fixed-only sessions complete and restart across 100 seeds and ten sequential launches', () => {
  const fixedQuestions = bankForTopic('noun-accusative')
  const seenQuestionIds = new Set<string>()
  for (let seed = 0; seed < 100; seed += 1) {
    let session = createFillGapSession('noun-accusative', trainerFillGapQuestions, seededRandom(seed + 4200), [])
    assert.equal(session.rounds.length, FILL_GAP_ROUND_COUNT, `seed ${seed}`)
    assert.ok(session.rounds.every((round) => round.questions.length === FILL_GAP_QUESTIONS_PER_ROUND), `seed ${seed}`)
    const selected = session.rounds.flatMap((round) => round.questions.map((item) => item.question.id))
    assert.equal(selected.length, FILL_GAP_SESSION_QUESTION_COUNT, `seed ${seed}`)
    assert.equal(new Set(selected).size, FILL_GAP_SESSION_QUESTION_COUNT, `seed ${seed}`)
    selected.forEach((id) => seenQuestionIds.add(id))
    for (let index = 0; index < FILL_GAP_SESSION_QUESTION_COUNT; index += 1) session = answerCurrent(session, true)
    assert.equal(session.completed, true, `seed ${seed}`)
    assert.deepEqual(getFillGapSessionResults(session).completedRounds, FILL_GAP_ROUND_COUNT)
    if (seed < 10) {
      const restarted = restartFillGapSession(session, trainerFillGapQuestions, [], seededRandom(seed + 5200))
      assert.equal(restarted.completed, false)
      assert.equal(restarted.rounds.flatMap((round) => round.questions).length, FILL_GAP_SESSION_QUESTION_COUNT)
      assert.ok(restarted.rounds.flatMap((round) => round.questions).every((item) => !item.checked && item.selectedOptionId === null))
    }
  }
  assert.deepEqual(seenQuestionIds, new Set(fixedQuestions.map((question) => question.id)))
})

test('noun-accusative fixed-only bank completes ten consecutive sessions through restart', () => {
  let session = createFillGapSession('noun-accusative', trainerFillGapQuestions, seededRandom(6020), [])
  for (let launch = 0; launch < 10; launch += 1) {
    const questions = session.rounds.flatMap((round) => round.questions)
    assert.equal(questions.length, FILL_GAP_SESSION_QUESTION_COUNT, `launch ${launch}`)
    assert.ok(questions.every((question) => !question.checked && question.selectedOptionId === null), `launch ${launch}`)
    for (let index = 0; index < FILL_GAP_SESSION_QUESTION_COUNT; index += 1) {
      session = answerCurrent(session, true)
    }
    assert.equal(session.completed, true, `launch ${launch}`)
    assert.deepEqual(getFillGapSessionResults(session).completedRounds, FILL_GAP_ROUND_COUNT)
    if (launch < 9) {
      session = restartFillGapSession(session, trainerFillGapQuestions, [], seededRandom(7020 + launch))
    }
  }
})

test('object pronouns only appear with a named Greek noun, and prices name euros or cents', () => {
  const objectForms = new Set(['Αυτό', 'Αυτά'])
  const agreementForms = FILL_GAP_PERSONAL_PRONOUNS.map((item) => item.word)
  assert.equal(agreementForms.some((form) => objectForms.has(form)), false)

  const fixed = bankForTopic('personal-pronouns')
  const bookQuestion = fixed.find((question) => question.id === 'pronouns-this-here')!
  const booksQuestion = fixed.find((question) => question.id === 'pronouns-things-home')!
  assert.match(bookQuestion.sentenceBefore, /Το βιβλίο/u)
  assert.equal(correctOption(bookQuestion).text, 'Αυτό')
  assert.match(booksQuestion.sentenceBefore, /Τα βιβλία/u)
  assert.equal(correctOption(booksQuestion).text, 'Αυτά')

  for (const context of FILL_GAP_PRONOUN_REFERENCE_CONTEXTS) {
    if (objectForms.has(context.pronoun)) assert.ok(context.before.trim(), context.hint)
  }
  for (const context of FILL_GAP_NUMBER_PRICE_CONTEXTS) {
    if (context.after.includes('ευρώ')) {
      assert.ok(context.value >= 1)
      assert.match(context.hint, /евро/u)
    } else {
      assert.ok(context.value > 0 && context.value < 100)
      assert.match(context.after, /λεπτά/u)
      assert.match(context.hint, /центов/u)
    }
  }
  for (const question of bankForTopic('numbers').filter((item) => item.sentenceBefore.includes('κάνει'))) {
    const usesEuros = question.sentenceAfter.includes('ευρώ')
    assert.equal(usesEuros, /евро/u.test(question.hint), question.id)
    assert.match(question.sentenceAfter, usesEuros ? /ευρώ/u : /λεπτά/u)
    assert.match(question.hint, usesEuros ? /евро/u : /центов/u)
  }
})

test('fill-gap validator catches incomplete, duplicated, ambiguous-structure, and unregistered questions', () => {
  const good = trainerFillGapQuestions[0]!
  const malformed: FillGapQuestion = {
    ...good,
    id: 'bad-fill-gap',
    topicId: 'unknown-topic',
    instruction: '',
    hint: '',
    explanation: '',
    sentenceBefore: '_____ ',
    sentenceAfter: ' _____',
    correctOptionId: 'missing-option',
    options: [
      { id: 'same', text: 'εγώ' },
      { id: 'same', text: 'εγώ' },
    ],
  }
  const errors = validateFillGapQuestionBank([malformed, malformed])
  assert.ok(errors.some((error) => error.includes('Повторяется задание')))
  assert.ok(errors.some((error) => error.includes('Неполные данные')))
  assert.ok(errors.some((error) => error.includes('не зарегистрирована тема')))
  assert.ok(errors.some((error) => error.includes('больше одного места')))
  assert.ok(errors.some((error) => error.includes('от трёх до четырёх')))
  assert.ok(errors.some((error) => error.includes('Повторяется вариант')))
  assert.ok(errors.some((error) => error.includes('Повторяется текст')))
  assert.ok(errors.some((error) => error.includes('не найден правильный вариант')))
})

test('each topic has three distinct templates with independently checked answers', () => {
  assert.equal(generatedFillGapTemplates('noun-accusative').length, 0)
  for (const topic of generatedFillGapTopics) {
    const templates = generatedFillGapTemplates(topic.id)
    assert.equal(templates.length, 3, topic.id)
    assert.equal(new Set(templates).size, 3, topic.id)
    const generated = generateFillGapQuestions(topic.id, seededRandom(54))
    assert.equal(generated.length, 6, topic.id)
    assert.deepEqual(validateFillGapQuestionBank(generated), [])
    assert.deepEqual(Object.values(generated.reduce<Record<string, number>>((counts, question) => {
      counts[question.templateId!] = (counts[question.templateId!] ?? 0) + 1
      return counts
    }, {})).sort(), [2, 2, 2])
    for (const question of generated) assert.doesNotMatch(question.instruction, /местоимени|падеж|грамматическ/iu)
    generated.forEach(assertOneAnswer)
  }
  assert.ok(availableNumberSequences().length >= 100)
})

test('fill-gap generation remains reproducible from a seed', () => {
  for (const topic of trainerTopics) {
    const first = generateFillGapQuestions(topic.id, seededRandom(20261104))
    const repeated = generateFillGapQuestions(topic.id, seededRandom(20261104))
    assert.deepEqual(repeated, first, topic.id)

    const firstSession = createFillGapSession(topic.id, trainerFillGapQuestions, seededRandom(20261105), first)
    const repeatedSession = createFillGapSession(topic.id, trainerFillGapQuestions, seededRandom(20261105), repeated)
    assert.deepEqual(repeatedSession, firstSession, `${topic.id}: session`)
  }
})

test('all four generators stay valid and unambiguous across two hundred fixed seeds', () => {
  for (const [topicIndex, topic] of generatedFillGapTopics.entries()) {
    for (let seed = 0; seed < 200; seed += 1) {
      const generated = generateFillGapQuestions(topic.id, seededRandom(topicIndex * 10_000 + seed))
      assert.equal(generated.length, 6, `${topic.id}: ${seed}`)
      assert.equal(new Set(generated.map((question) => question.id)).size, 6, `${topic.id}: ${seed}`)
      assert.equal(new Set(generated.map(fillGapQuestionSignature)).size, 6, `${topic.id}: ${seed}`)
      assert.equal(new Set(generated.map(fillGapQuestionContextSignature)).size, 6, `${topic.id}: ${seed}`)
      for (const question of generated) {
        assert.ok(question.options.length >= 3 && question.options.length <= 4)
        assert.equal(new Set(question.options.map((option) => option.id)).size, question.options.length)
        assert.equal(new Set(question.options.map((option) => normalized(option.text))).size, question.options.length)
        assert.ok(question.options.some((option) => option.id === question.correctOptionId))
        assertWordBoundaries(question)
        if (question.templateId === 'pronoun-agreement') {
          assert.equal(['Αυτό', 'Αυτά'].includes(correctOption(question).text), false, question.id)
        }
        assertOneAnswer(question)
      }

      const session = createFillGapSession(topic.id, trainerFillGapQuestions, seededRandom(topicIndex * 20_000 + seed), generated)
      const sessionQuestions = session.rounds.flatMap((round) => round.questions.map((item) => item.question))
      assert.equal(sessionQuestions.length, FILL_GAP_SESSION_QUESTION_COUNT, `${topic.id}: ${seed}`)
      assert.equal(sessionQuestions.filter((question) => question.templateId).length, 6, `${topic.id}: ${seed}`)
      assert.equal(sessionQuestions.filter((question) => !question.templateId).length, 4, `${topic.id}: ${seed}`)
      assert.equal(new Set(sessionQuestions.map(fillGapQuestionSituationSignature)).size, 10, `${topic.id}: ${seed}`)
    }
  }
})

test('generated situations do not collide across different templates', () => {
  const generated = generateFillGapQuestions('verb-eimai', seededRandom(106))
  const contexts = generated.map(fillGapQuestionSituationSignature)
  assert.equal(new Set(contexts).size, 6)
  assert.deepEqual(Object.values(generated.reduce<Record<string, number>>((counts, question) => {
    counts[question.templateId!] = (counts[question.templateId!] ?? 0) + 1
    return counts
  }, {})).sort(), [2, 2, 2])
  assert.equal(generated.some((question) => question.templateId === 'eimai-pronoun-context'
    && question.sentenceBefore === 'Εσείς '
    && question.sentenceAfter === ' από τη Σερβία.'), true)
  assert.equal(generated.some((question) => question.templateId === 'eimai-introduction'
    && question.sentenceBefore === 'Εσείς '
    && question.sentenceAfter === ' από τη Σερβία.'), false)
})

test('fixed question selection avoids situations already used by generated questions', () => {
  const topicId = 'personal-pronouns'
  const fixedQuestions = bankForTopic(topicId)
  const generated = generateFillGapQuestions(topicId, seededRandom(812))
  const conflictingFixed = [
    fixedQuestions.find((question) => question.id === 'pronouns-this-here')!,
    fixedQuestions.find((question) => question.id === 'pronouns-things-home')!,
  ]

  for (const [index, fixed] of conflictingFixed.entries()) {
    const source = generated[index]!
    const id = `generated-artificial-fixed-conflict-${index + 1}`
    const options = fixed.options.map((option, optionIndex) => ({
      ...option,
      id: `${id}-option-${optionIndex + 1}`,
    }))
    generated[index] = {
      ...fixed,
      id,
      templateId: source.templateId,
      options,
      correctOptionId: options[fixed.options.findIndex((option) => option.id === fixed.correctOptionId)]!.id,
    }
  }

  const session = createFillGapSession(topicId, fixedQuestions, seededRandom(813), generated)
  const questions = session.rounds.flatMap((round) => round.questions.map((item) => item.question))
  assert.equal(questions.length, 10)
  assert.equal(questions.filter((question) => question.templateId).length, 6)
  assert.equal(questions.filter((question) => !question.templateId).length, 4)
  assert.equal(new Set(questions.map(fillGapQuestionSituationSignature)).size, 10)
  for (const fixed of conflictingFixed) assert.equal(questions.some((question) => question.id === fixed.id), false, fixed.id)
})

test('fixed question selection finishes with duplicate contexts only when alternatives are exhausted', () => {
  const topicId = 'personal-pronouns'
  const base = bankForTopic(topicId)[0]!
  const fixedQuestions = Array.from({ length: 12 }, (_, index) => {
    const id = `exhausted-fixed-context-${index + 1}`
    const options = base.options.map((option, optionIndex) => ({
      ...option,
      id: `${id}-option-${optionIndex + 1}`,
    }))
    return {
      ...base,
      id,
      options,
      correctOptionId: options[base.options.findIndex((option) => option.id === base.correctOptionId)]!.id,
    }
  })
  const generated = generateFillGapQuestions(topicId, seededRandom(814))
  const session = createFillGapSession(topicId, fixedQuestions, seededRandom(815), generated)
  const questions = session.rounds.flatMap((round) => round.questions.map((item) => item.question))
  assert.equal(questions.length, FILL_GAP_SESSION_QUESTION_COUNT)
  assert.equal(questions.filter((question) => question.templateId).length, 6)
  assert.equal(questions.filter((question) => !question.templateId).length, 4)
  assert.equal(new Set(questions.map((question) => question.id)).size, 10)
})

test('ten sessions track distinct question combinations and semantic contexts separately', () => {
  for (const topic of generatedFillGapTopics) {
    const storage = new MemoryStorage()
    const combinationsByTemplate = new Map<string, Set<string>>()
    const contextsByTemplate = new Map<string, Set<string>>()
    for (let run = 0; run < 10; run += 1) {
      const generated = generateFillGapQuestions(
        topic.id,
        seededRandom(2400 + run),
        loadRecentFillGapSignatures(topic.id, storage),
        loadRecentFillGapContextSignatures(topic.id, storage),
      )
      const signaturesByTemplate = new Map<string, Set<string>>()
      const contextsInSession = new Map<string, Set<string>>()
      for (const question of generated) {
        const signature = fillGapQuestionSignature(question)
        const context = fillGapQuestionContextSignature(question)
        const seen = combinationsByTemplate.get(question.templateId!) ?? new Set<string>()
        seen.add(signature)
        combinationsByTemplate.set(question.templateId!, seen)
        const seenContexts = contextsByTemplate.get(question.templateId!) ?? new Set<string>()
        seenContexts.add(context)
        contextsByTemplate.set(question.templateId!, seenContexts)
        const sessionSignatures = signaturesByTemplate.get(question.templateId!) ?? new Set<string>()
        sessionSignatures.add(signature)
        signaturesByTemplate.set(question.templateId!, sessionSignatures)
        const sessionContexts = contextsInSession.get(question.templateId!) ?? new Set<string>()
        sessionContexts.add(context)
        contextsInSession.set(question.templateId!, sessionContexts)
      }
      assert.ok([...signaturesByTemplate.values()].every((signatures) => signatures.size === 2), topic.id)
      assert.ok([...contextsInSession.values()].every((contexts) => contexts.size === 2), topic.id)
      rememberFillGapQuestions(topic.id, generated, storage)
    }
    assert.ok([...combinationsByTemplate.values()].every((signatures) => signatures.size >= 10), topic.id)
    assert.ok([...contextsByTemplate.values()].every((contexts) => contexts.size >= 4), topic.id)
  }
})

test('context history avoids available contexts, then falls back within a bounded pool', () => {
  const topicId = 'personal-pronouns'
  const storage = new MemoryStorage()
  const first = generateFillGapQuestions(topicId, seededRandom(740))
  const firstDialogue = first.filter((question) => question.templateId === 'pronoun-dialogue')
  assert.equal(new Set(firstDialogue.map(fillGapQuestionContextSignature)).size, 2)
  rememberFillGapQuestions(topicId, first, storage)

  const second = generateFillGapQuestions(
    topicId,
    seededRandom(741),
    loadRecentFillGapSignatures(topicId, storage),
    loadRecentFillGapContextSignatures(topicId, storage),
  )
  const secondDialogue = second.filter((question) => question.templateId === 'pronoun-dialogue')
  assert.equal(new Set(secondDialogue.map(fillGapQuestionContextSignature)).size, 2)
  assert.equal(
    secondDialogue.some((question) => firstDialogue.some((prior) => fillGapQuestionContextSignature(prior) === fillGapQuestionContextSignature(question))),
    false,
  )
  rememberFillGapQuestions(topicId, second, storage)

  // Exhaust the four dialogue contexts; the finite fallback must still finish
  // every later session with two distinct contexts and without looping.
  for (let run = 0; run < 12; run += 1) {
    const next = generateFillGapQuestions(
      topicId,
      seededRandom(742 + run),
      loadRecentFillGapSignatures(topicId, storage),
      loadRecentFillGapContextSignatures(topicId, storage),
    )
    const dialogue = next.filter((question) => question.templateId === 'pronoun-dialogue')
    assert.equal(dialogue.length, 2)
    assert.equal(new Set(dialogue.map(fillGapQuestionContextSignature)).size, 2)
    rememberFillGapQuestions(topicId, next, storage)
  }
})

test('context signatures ignore distractors while question signatures retain them', () => {
  const question = generateFillGapQuestions('numbers', seededRandom(765)).find((item) => item.templateId === 'number-in-price')!
  const changedDistractors: FillGapQuestion = {
    ...question,
    options: question.options.map((option, index) => option.id === question.correctOptionId
      ? option
      : { ...option, text: `different-${index}` }),
  }
  assert.notEqual(fillGapQuestionSignature(question), fillGapQuestionSignature(changedDistractors))
  assert.equal(fillGapQuestionContextSignature(question), fillGapQuestionContextSignature(changedDistractors))
})

test('sessions keep five rounds and use generated questions only where templates exist', () => {
  for (const topic of trainerTopics) {
    const generated = generateFillGapQuestions(topic.id, seededRandom(89))
    const session = createFillGapSession(topic.id, trainerFillGapQuestions, seededRandom(90), generated)
    const questions = session.rounds.flatMap((round) => round.questions.map((item) => item.question))
    assert.equal(session.rounds.length, FILL_GAP_ROUND_COUNT)
    assert.ok(session.rounds.every((round) => round.questions.length === FILL_GAP_QUESTIONS_PER_ROUND))
    assert.equal(questions.length, FILL_GAP_SESSION_QUESTION_COUNT)
    const expectedGenerated = generatedFillGapTopics.includes(topic) ? 6 : 0
    assert.equal(questions.filter((question) => question.templateId).length, expectedGenerated)
    assert.equal(questions.filter((question) => !question.templateId).length, 10 - expectedGenerated)
    assert.equal(new Set(questions.map((question) => question.id)).size, 10)
    assert.ok(session.rounds.flatMap((round) => round.questions).every((item) => item.selectedOptionId === null && !item.checked))
  }
})

test('selection can change before checking; empty and repeated checks are blocked', () => {
  const session = createFillGapSession('personal-pronouns', trainerFillGapQuestions, seededRandom(17), generateFillGapQuestions('personal-pronouns', seededRandom(18)))
  const active = session.rounds[0]!.questions[0]!
  const noAnswer = checkFillGapAnswer(session)
  assert.equal(noAnswer.outcome, 'no-selection')
  assert.equal(noAnswer.session, session)

  const firstChoice = active.question.options.find((option) => option.id !== active.question.correctOptionId)!
  const selectedFirst = selectFillGapOption(session, firstChoice.id)
  assert.equal(selectedFirst.session.rounds[0]!.questions[0]!.selectedOptionId, firstChoice.id)
  assert.equal(session.rounds[0]!.questions[0]!.selectedOptionId, null)
  const selectedCorrect = selectFillGapOption(selectedFirst.session, active.question.correctOptionId)
  assert.equal(selectedCorrect.session.rounds[0]!.questions[0]!.selectedOptionId, active.question.correctOptionId)

  const checked = checkFillGapAnswer(selectedCorrect.session)
  assert.equal(checked.outcome, 'checked')
  assert.equal(checked.session.rounds[0]!.questions[0]!.isCorrect, true)
  assert.equal(checkFillGapAnswer(checked.session).outcome, 'already-checked')
  assert.equal(selectFillGapOption(checked.session, firstChoice.id).outcome, 'already-checked')
  assert.equal(advanceFillGapSession(session), session)
})

test('five rounds finish once and results report correct answers, errors, accuracy, and rounds', () => {
  const topicId = 'personal-pronouns-genitive'
  let session = createFillGapSession(topicId, trainerFillGapQuestions, seededRandom(22), generateFillGapQuestions(topicId, seededRandom(23)))
  for (let index = 0; index < 10; index += 1) session = answerCurrent(session, ![2, 5, 9].includes(index))

  assert.equal(session.completed, true)
  const result = getFillGapSessionResults(session)
  assert.deepEqual(result, {
    totalQuestions: 10,
    correctAnswers: 7,
    errors: 3,
    accuracyPercent: 70,
    completedRounds: 5,
    totalRounds: 5,
  })
  assert.equal(advanceFillGapSession(session), session)
  assert.equal(checkFillGapAnswer(session).outcome, 'session-completed')
})

test('restart starts clean and receives varied generated content', () => {
  const topicId = 'verb-eimai'
  const firstGenerated = generateFillGapQuestions(topicId, seededRandom(330))
  const first = createFillGapSession(topicId, trainerFillGapQuestions, seededRandom(331), firstGenerated)
  const inProgress = answerCurrent(first, false)
  const secondGenerated = generateFillGapQuestions(topicId, seededRandom(332), {
    ...Object.fromEntries(firstGenerated.reduce<Map<string, string[]>>((history, question) => {
      const values = history.get(question.templateId!) ?? []
      history.set(question.templateId!, [...values, fillGapQuestionSignature(question)])
      return history
    }, new Map<string, string[]>())),
  }, Object.fromEntries(firstGenerated.reduce<Map<string, string[]>>((history, question) => {
    const values = history.get(question.templateId!) ?? []
    history.set(question.templateId!, [...values, fillGapQuestionContextSignature(question)])
    return history
  }, new Map<string, string[]>())))
  const restarted = restartFillGapSession(inProgress, trainerFillGapQuestions, secondGenerated, seededRandom(333))
  assert.equal(restarted.currentRoundIndex, 0)
  assert.equal(restarted.currentQuestionIndex, 0)
  assert.equal(restarted.completed, false)
  assert.ok(restarted.rounds.every((round) => !round.completed && round.questions.every((item) => !item.checked && item.selectedOptionId === null)))
  const previousSignatures = new Set(firstGenerated.map(fillGapQuestionSignature))
  assert.ok(secondGenerated.some((question) => !previousSignatures.has(fillGapQuestionSignature(question))))
})

test('adding one fixed question does not change session balance, rounds, IDs, or completion', () => {
  const original = trainerFillGapQuestions.find((question) => question.id === 'pronouns-i-here')!
  const extraId = 'test-extra-pronouns-question'
  const added: FillGapQuestion = {
    ...original,
    id: extraId,
    sentenceAfter: ' είμαι στο σπίτι.',
    hint: 'Я сейчас дома.',
    explanation: 'С «я» используется είμαι: Εγώ είμαι στο σπίτι — «Я дома».',
    options: original.options.map((option, index) => ({ ...option, id: `${extraId}-option-${index + 1}` })),
    correctOptionId: `${extraId}-option-${original.options.findIndex((option) => option.id === original.correctOptionId) + 1}`,
  }
  const extended = [...trainerFillGapQuestions, added]
  assert.deepEqual(validateFillGapQuestionBank(extended), [])
  assert.equal(trainerFillGapQuestions.some((question) => question.id === extraId), false)

  const topicId = 'personal-pronouns'
  const generated = generateFillGapQuestions(topicId, seededRandom(500))
  let session = createFillGapSession(topicId, extended, seededRandom(501), generated)
  const questions = session.rounds.flatMap((round) => round.questions.map((item) => item.question))
  assert.equal(session.rounds.length, 5)
  assert.equal(questions.length, 10)
  assert.equal(questions.filter((question) => question.templateId).length, 6)
  assert.equal(questions.filter((question) => !question.templateId).length, 4)
  assert.equal(new Set(questions.map((question) => question.id)).size, 10)
  for (let index = 0; index < 10; index += 1) session = answerCurrent(session, true)
  assert.equal(session.completed, true)
  assert.equal(getFillGapSessionResults(session).correctAnswers, 10)
})

test('T3 state and history stay independent from pair matching and T2', () => {
  const storage = new MemoryStorage()
  const oldMultiSelect = generateMultiSelectQuestions('numbers', seededRandom(600))
  rememberGeneratedQuestions('numbers', oldMultiSelect, storage)
  const beforeT2History = loadRecentQuestionSignatures('numbers', storage)
  assert.deepEqual(loadRecentFillGapSignatures('numbers', storage), {})

  const t1 = createTrainerSession('personal-pronouns', [{ id: 'pair-a', prompt: 'я', answer: 'εγώ' }, { id: 'pair-b', prompt: 'ты', answer: 'εσύ' }], seededRandom(61))
  const t2 = createMultiSelectSession(
    'numbers',
    trainerMultiSelectQuestions,
    seededRandom(62),
    undefined,
    generateMultiSelectQuestions('numbers', seededRandom(63)),
  )
  const t3 = createFillGapSession('numbers', trainerFillGapQuestions, seededRandom(64), generateFillGapQuestions('numbers', seededRandom(65)))
  const t3Question = t3.rounds[0]!.questions[0]!
  const t3Selected = selectFillGapOption(t3, t3Question.question.correctOptionId).session
  rememberFillGapQuestions('numbers', generateFillGapQuestions('numbers', seededRandom(66)), storage)

  assert.deepEqual(t1.rounds[0]!.foundPairIds, [])
  assert.ok(t2.rounds[0]!.questions.every((question) => !question.checked && question.selectedOptionIds.length === 0))
  assert.equal(t3Selected.rounds[0]!.questions[0]!.selectedOptionId, t3Question.question.correctOptionId)
  assert.deepEqual(loadRecentQuestionSignatures('numbers', storage), beforeT2History)
  assert.equal(storage.values.size, 2)
  assert.ok([...storage.values.keys()].some((key) => key.includes('multi-select')))
  assert.ok([...storage.values.keys()].some((key) => key.includes('fill-gap')))
})

test('history is bounded, ignores corruption, and tolerates unavailable storage', () => {
  const storage = new MemoryStorage()
  const first = generateFillGapQuestions('numbers', seededRandom(700))
  rememberFillGapQuestions('numbers', first, storage)
  assert.equal(Object.keys(loadRecentFillGapSignatures('numbers', storage)).length, 3)
  const repeat = generateFillGapQuestions('numbers', seededRandom(700), loadRecentFillGapSignatures('numbers', storage))
  assert.ok(repeat.some((question) => !first.some((prior) => fillGapQuestionSignature(prior) === fillGapQuestionSignature(question))))

  for (let seed = 0; seed < 40; seed += 1) {
    rememberFillGapQuestions('numbers', generateFillGapQuestions('numbers', seededRandom(800 + seed)), storage)
  }
  const bounded = loadRecentFillGapSignatures('numbers', storage)
  assert.ok(Object.values(bounded).every((signatures) => signatures.length <= FILL_GAP_HISTORY_LIMIT_PER_TEMPLATE))
  const boundedContexts = loadRecentFillGapContextSignatures('numbers', storage)
  assert.ok(Object.values(boundedContexts).every((signatures) => signatures.length <= FILL_GAP_HISTORY_LIMIT_PER_TEMPLATE))
  assert.equal(JSON.parse(storage.values.get('greek-app:fill-gap-question-history')!).version, FILL_GAP_HISTORY_VERSION)

  const legacyQuestion = first[0]!
  storage.values.set('greek-app:fill-gap-question-history', JSON.stringify({
    version: 1,
    topics: { numbers: { [legacyQuestion.templateId!]: [fillGapQuestionSignature(legacyQuestion)] } },
  }))
  assert.deepEqual(loadRecentFillGapSignatures('numbers', storage)[legacyQuestion.templateId!], [fillGapQuestionSignature(legacyQuestion)])
  assert.deepEqual(loadRecentFillGapContextSignatures('numbers', storage), {})

  storage.values.set('greek-app:fill-gap-question-history', '{broken json')
  assert.deepEqual(loadRecentFillGapSignatures('numbers', storage), {})
  assert.doesNotThrow(() => rememberFillGapQuestions('numbers', first, storage))

  const failingStorage: FillGapHistoryStorage = {
    getItem() { throw new Error('storage blocked') },
    setItem() { throw new Error('storage blocked') },
  }
  assert.deepEqual(loadRecentFillGapSignatures('numbers', failingStorage), {})
  assert.doesNotThrow(() => rememberFillGapQuestions('numbers', first, failingStorage))
  assert.deepEqual(loadRecentFillGapSignatures('unknown', undefined), {})
  assert.deepEqual(generateFillGapQuestions('unknown-topic', seededRandom(1)), [])
})

test('routes and fill-gap controls keep the exercise button-based, accessible, and reduced-motion friendly', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: trainerRoutes })
  for (const topic of trainerTopics) {
    const route = router.resolve(`/trainers/${topic.id}/fill-gaps`)
    assert.equal(route.name, 'trainer-fill-gaps')
    assert.equal(route.params.topicId, topic.id)
  }

  const exercise = await readFile('src/components/trainers/FillGapExercise.vue', 'utf8')
  assert.doesNotMatch(exercise, /<(?:input|textarea)\b/i)
  assert.doesNotMatch(exercise, /v-html/)
  assert.match(exercise, /type="button"/)
  assert.match(exercise, /aria-pressed=/)
  const feedback = await readFile('src/components/trainers/TrainerFeedback.vue', 'utf8')
  const styles = await readFile('src/styles/trainers.css', 'utf8')
  assert.match(exercise, /<TrainerFeedback/)
  assert.match(feedback, /aria-live="polite"/)
  assert.match(exercise, /sentence-gap/)
  assert.match(exercise, /v-if="selectedOption">\{\{ selectedOption\.text/)
  assert.match(exercise, /completeFillGapSentence/)
  assert.match(exercise, /option\.id === question\.correctOptionId/)
  assert.match(exercise, /is-incorrect/)
  assert.match(styles, /focus-visible/)
  assert.match(styles, /prefers-reduced-motion/)
  assert.match(exercise, /\.fill-gap-exercise \.trainer-instruction\s*\{[^}]*font-size: \.9375rem/s)
  assert.match(exercise, /\.fill-gap-hint\s*\{[^}]*font-size: 1\.125rem/s)
  assert.match(exercise, /\.sentence-line\s*\{[^}]*clamp\(1\.375rem/s)
})
