import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import { getTheoryTopic } from '../src/data/theory/topics.ts'
import { theoryRoutes } from '../src/data/theory/routes.ts'
import { parseTheoryMarkdown } from '../src/data/theory/markdown.ts'
import { dialogueQuestions } from '../src/data/trainers/dialogueQuestions.ts'
import { completeFillGapSentence, trainerFillGapQuestions } from '../src/data/trainers/fillGapQuestions.ts'
import { trainerPairSets } from '../src/data/trainers/pairSets.ts'
import { readingTexts } from '../src/data/trainers/readingTexts.ts'
import { trainerRoutes } from '../src/data/trainers/routes.ts'
import { getTrainerTopic } from '../src/data/trainers/topicRegistry.ts'
import { articleGenderNouns, verifiedArticleNounRecords } from '../src/data/trainers/verifiedArticleNouns.ts'
import { verbs } from '../src/data/verbs.ts'
import { normalizeSearchText } from '../src/lib/searchNormalization.ts'
import { createArticleGenderHistory, loadArticleGenderHistory, recordArticleGenderAnswer } from '../src/lib/trainers/articleGender/articleGenderHistory.ts'
import { createArticleGenderSession } from '../src/lib/trainers/articleGender/articleGenderSession.ts'
import { dialogueExactQuestionSignature, emptyDialogueQuestionHistory, loadDialogueQuestionHistory, rememberDialogueQuestions } from '../src/lib/trainers/dialogue/dialogueHistory.ts'
import { createDialogueSession } from '../src/lib/trainers/dialogue/dialogueSession.ts'
import { generatedFillGapTemplates } from '../src/lib/trainers/fillGap/fillGapGenerator.ts'
import { createFillGapSession } from '../src/lib/trainers/fillGap/fillGapSession.ts'
import { loadReadingHistory } from '../src/lib/trainers/readingComprehension/readingHistory.ts'
import { createReadingSession } from '../src/lib/trainers/readingComprehension/readingSession.ts'
import { createTrainerSession } from '../src/lib/trainers/session.ts'
import { p81VerbReference } from './fixtures/p81VerbReference.ts'

const topics = ['basic-prepositions', 'time-frequency-and-reason', 'noun-genitive'] as const
const audit = readFileSync('docs/p81-w35-theory-trainers-audit.md', 'utf8')
const newGaps = trainerFillGapQuestions.filter(({ id }) => id.includes('-p81-'))
const oldDialogues = dialogueQuestions.slice(0, 53)
const oldTexts = readingTexts.slice(0, 25)
const newTexts = readingTexts.slice(25, 30)
const p84Texts = readingTexts.slice(30)
const p84Dialogues = dialogueQuestions.slice(61)

function seeded(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

function rowsOf(heading: string) {
  return audit.split('## ' + heading)[1]!.split(/\n## /u)[0]!.split('\n')
}

function reviewedRows(section: string, columns: number) {
  let topic = ''
  return rowsOf(section).flatMap((line) => {
    if (line.startsWith('### ')) topic = line.slice(4)
    if (!line.startsWith('| ') || /^\| (---|Задание)/u.test(line)) return []
    const fields = line.slice(2, -2).split(' | ')
    assert.equal(fields.length, columns, line)
    return [[topic + '-p81-' + fields[0], ...fields.slice(1)]]
  })
}

test('P81 keeps all original expanded-bank records exactly as at ba60d15', () => {
  const priorPairs = Object.fromEntries(Object.entries(trainerPairSets)
    .filter(([id]) => !topics.some(topic => topic === id))
    .map(([id, set]) => [id, { ...set, pairs: set.pairs.filter(pair => !pair.id.includes('-p84-')) }]))
  const checks = [
    [priorPairs, '5d4a1c317f8ee6c4d5056dcd0cd7d3b58ac26ba7a1f719ed725d04a6d331516b'],
    [trainerFillGapQuestions.filter(({ id }) => !/-p(?:81|84)-/.test(id)), 'd9cbface66d1360b214eaefa724ca0f46a64c51228c2a8a4befa058e7922a9f2'],
    [oldDialogues, 'deb8b925eb401276e0b0d92df333ffa7352f4ccb9642dfe73bd1c8f8e4722f2b'],
    [oldTexts, '3cdb1dd303e1e08ca1c63f7b17a12a8c14c2f139ba0f51e310b9bc312b6fc930'],
    [verifiedArticleNounRecords.slice(0, 208), '33322581d1de310ac92760e749c7838e0074daf13cea7ba0dad0da5347b8e593'],
  ] as const
  for (const [entries, expected] of checks) {
    assert.equal(createHash('sha256').update(JSON.stringify(entries)).digest('hex'), expected)
  }
})

test('P81 verb forms match the separate six-person references for all four paradigms', () => {
  const added = verbs.slice(47, 55)
  assert.deepEqual(added.map(({ lemma }) => lemma).sort(), Object.keys(p81VerbReference).sort())
  for (const [lemma, [present, aorist, simple]] of Object.entries(p81VerbReference)) {
    const verb = verbs.find(entry => entry.lemma === lemma)!
    assert.equal(verb.pastLabel, 'Прошедшее (аорист)', lemma)
    assert.deepEqual(verb.forms.present, present.split(' '), lemma)
    assert.deepEqual(verb.forms.past, aorist.split(' '), lemma)
    assert.deepEqual(verb.future.map(({ aspect, forms }) => [aspect, forms]), [
      ['continuous', present.split(' ').map(form => 'θα ' + form)],
      ['simple', simple.split(' ').map(form => 'θα ' + form)],
    ], lemma)
  }
  assert.match(verbs.find(({ lemma }) => lemma === 'απαντάω')!.note!, /απαντώ.*απαντά.*απαντούν/u)
  assert.match(verbs.find(({ lemma }) => lemma === 'τηλεφωνάω')!.note!, /τηλεφωνώ.*τηλεφωνά.*τηλεφωνούν/u)
  for (const lemma of ['παίζω', 'τρώω', ...Object.keys(p81VerbReference)]) {
    assert.equal(verbs.filter(entry => entry.lemma === lemma).length, 1)
  }
})

test('P81 theory renders the separately checked noun forms and resolves both added articles', () => {
  const router = createRouter({ history: createMemoryHistory(), routes: theoryRoutes })
  const cases = readFileSync('src/data/theory/content/noun-cases/explanation.md', 'utf8')
  const nounForms = [
    ['φίλος', 'φίλο', 'φίλου'], ['αδερφός', 'αδερφό', 'αδερφού'],
    ['πατέρας', 'πατέρα', 'πατέρα'], ['φοιτητής', 'φοιτητή', 'φοιτητή'],
    ['καθηγητής', 'καθηγητή', 'καθηγητή'], ['Νίκος', 'Νίκο', 'Νίκου'],
    ['Κώστας', 'Κώστα', 'Κώστα'], ['Γιάννης', 'Γιάννη', 'Γιάννη'],
  ]
  const feminine = [
    ['η γυναίκα', 'τη γυναίκα', 'της γυναίκας'], ['η αδερφή', 'την αδερφή', 'της αδερφής'],
    ['η φίλη', 'τη φίλη', 'της φίλης'], ['η γιαγιά', 'τη γιαγιά', 'της γιαγιάς'],
    ['η Μαρία', 'τη Μαρία', 'της Μαρίας'], ['η Ελένη', 'την Ελένη', 'της Ελένης'],
  ]
  for (const [nom, acc, gen] of [...nounForms.map(([n, a, g]) => ['ο ' + n, 'τον ' + a, 'του ' + g]), ...feminine]) {
    assert.ok(cases.includes(`| ${nom} | ${acc} | ${gen} |`), nom)
  }
  for (const text of ['§ 5.7', 'ποια(ν)', 'Ποια φίλη περιμένετε;', 'Ποιον περιμένεις;', 'Ποιους φίλους περιμένεις;', 'index_B_02.html']) {
    assert.ok(cases.includes(text), text)
  }
  for (const id of topics.slice(0, 2)) {
    assert.equal(router.resolve('/theory/' + id).name, 'theory-topic')
    const topic = getTheoryTopic(id)!
    assert.ok(topic.greekTitle)
    const source = readFileSync('src/data/theory/' + topic.explanation, 'utf8')
    assert.ok(parseTheoryMarkdown(source, 'explanation').headings.length >= 5)
    assert.ok(source.includes('ebooks.edu.gr'))
  }
})

test('P81 T1 and T3 match the reviewed bilingual audit with no duplicate signals or competing variants', () => {
  const pairReference = reviewedRows('Поэлементная проверка T1', 3)
  const pairs = topics.flatMap(topic => trainerPairSets[topic]!.pairs.filter(({ id }) => !id.includes('-p84-')))
  assert.equal(pairReference.length, 62)
  assert.deepEqual(pairs.map(({ id, answer, prompt }) => [id, answer, prompt]), pairReference)
  for (const topic of topics) {
    const { pairs } = trainerPairSets[topic]!
    for (const field of ['prompt', 'answer'] as const) {
      assert.equal(new Set(pairs.map(pair => normalizeSearchText(pair[field]))).size, pairs.length, topic)
    }
  }

  const introductoryPairs = [
    ['visit', 'Πηγαίνετε ποτέ στην Κρήτη;', 'Вы бываете на Крите?'],
    ['taste', 'Τρως ποτέ χταπόδι;', 'Ты иногда ешь осьминога?'],
    ['direction', 'Πρώτα πηγαίνω ευθεία, έπειτα στρίβω αριστερά.', 'Сначала я иду прямо, потом поворачиваю налево.'],
  ]
  for (const [suffix, greek, russian] of introductoryPairs) {
    const pair = pairs.find(({ id }) => id === 'time-frequency-and-reason-p81-' + suffix)!
    assert.equal(pair.answer, greek)
    assert.equal(pair.prompt, russian)
  }

  const gapReference = reviewedRows('Поэлементная проверка T3', 6)
  assert.equal(gapReference.length, 96)
  assert.deepEqual(newGaps.map(({ id }) => id), gapReference.map(([id]) => id))
  const equivalent = [
    ['τη', 'την'], ['στη', 'στην'], ['δε', 'δεν'], ['μετά', 'έπειτα'],
    ['απαντάει', 'απαντά'], ['τηλεφωνάει', 'τηλεφωνά'], ['ακούν', 'ακούνε'], ['ποια', 'ποιαν'],
  ]
  const introductoryGaps = [
    ['time-frequency-and-reason-p81-crete', 'Πηγαίνεις ποτέ στην Κρήτη;', 'ποτέ'],
    ['time-frequency-and-reason-p81-octopus', 'Τρώτε ποτέ χταπόδι;', 'ποτέ'],
    ['time-frequency-and-reason-p81-travel', 'Ταξιδεύεις ποτέ μόνος σου;', 'ποτέ'],
    ['noun-accusative-p81-payer', 'Ποιος πληρώνει τον λογαριασμό;', 'Ποιος'],
    ['noun-accusative-p81-waiting-man', 'Ποιον αδερφό περιμένεις; — Τον Νίκο.', 'Ποιον'],
    ['noun-accusative-p81-waiting-woman', 'Ποια φίλη περιμένετε; — Την Ελένη.', 'Ποια'],
    ['noun-accusative-p81-read-what', 'Τι διαβάζουν τα παιδιά; — Ένα παραμύθι.', 'Τι'],
  ]
  for (const [id, sentence, correct] of introductoryGaps) {
    const question = newGaps.find(q => q.id === id)!
    assert.equal(completeFillGapSentence(question), sentence, id)
    assert.equal(question.options.find(option => option.id === question.correctOptionId)?.text, correct, id)
  }

  const signatures = new Set<string>()
  for (const [id, hint, sentence, correct, rejected, explanation] of gapReference) {
    const question = newGaps.find(q => q.id === id)!
    assert.equal(question.hint, hint, id)
    assert.equal(question.explanation, explanation, id)
    assert.equal(completeFillGapSentence(question), sentence, id)
    const answer = question.options.filter(({ text }) => text === correct)
    assert.deepEqual(answer.map(({ id }) => id), [question.correctOptionId], id)
    assert.deepEqual(question.options.filter(option => option.id !== question.correctOptionId)
      .map(({ text }) => text).sort(), rejected!.split(' / ').sort(), id)
    const options = question.options.map(({ text }) => text.toLocaleLowerCase('el'))
    for (const variants of equivalent) {
      assert.ok(variants.filter(variant => options.includes(variant)).length <= 1, id)
    }
    const signature = normalizeSearchText(question.hint + ' ' + sentence)
    assert.ok(!signatures.has(signature), id)
    signatures.add(signature)
  }
})

test('P81 fixed topics resolve through existing trainer routes and appear across 100 fixed seeds', () => {
  const router = createRouter({ history: createMemoryHistory(), routes: trainerRoutes })
  for (const topic of topics) {
    assert.deepEqual(getTrainerTopic(topic)?.availableExercises, ['match-pairs', 'fill-gaps'])
    assert.equal(router.resolve('/trainers/' + topic).name, 'trainer-session')
    assert.equal(router.resolve('/trainers/' + topic + '/fill-gaps').name, 'trainer-fill-gaps')
    assert.deepEqual(generatedFillGapTemplates(topic), [])
    const pairs = trainerPairSets[topic]!.pairs
    const seenPairs = new Set<string>()
    const seenGaps = new Set<string>()
    for (let seed = 0; seed < 100; seed += 1) {
      const match = createTrainerSession(topic, pairs, seeded(seed))
      const gap = createFillGapSession(topic, trainerFillGapQuestions, seeded(seed))
      assert.ok(match.rounds.length === 5 && match.rounds.every(round => round.pairs.length === 4))
      assert.equal(gap.rounds.length, 5)
      const questions = gap.rounds.flatMap(round => round.questions.map(({ question }) => question.id))
      assert.equal(new Set(questions).size, 10)
      match.rounds.flatMap(round => round.pairs).forEach(({ id }) => seenPairs.add(id))
      questions.forEach(id => seenGaps.add(id))
    }
    assert.equal(seenPairs.size, pairs.length)
    assert.equal(seenGaps.size, 24)
  }
})

test('P81 T6 situations have eight unique intents and one reviewed reply each', () => {
  const reference = {
    'split-bill': 'Έναν για τους δυο μας, παρακαλώ.',
    'vegetarian-replacement': 'Τότε μια τυρόπιτα, παρακαλώ.',
    'side-on-other-plate': 'Όχι, τις πατάτες σε άλλο πιάτο, παρακαλώ.',
    'pass-the-pepper': 'Ορίστε το πιπέρι.',
    'phone-for-sister': 'Ναι, θα της το πω όταν γυρίσει.',
    'meeting-landmark': 'Όχι, σ’ αυτήν απέναντι από την πλατεία.',
    'weekend-company': 'Ωραία, τότε έρχομαι κι εγώ.',
    'stay-by-sea': 'Μπορούμε να πάμε μια βόλτα δίπλα στη θάλασσα.',
  }
  const added = dialogueQuestions.slice(53, 61)
  assert.equal(added.length, 8)
  assert.equal(new Set(dialogueQuestions.map(dialogueExactQuestionSignature)).size, 67)
  assert.deepEqual(['A1', 'A2'].map(level => dialogueQuestions.filter(q => q.level === level).length), [36, 31])
  assert.equal(added.find(({ id }) => id === 'd-p81-weekend-company')?.level, 'A2')
  const phone = added.find(({ id }) => id === 'd-p81-phone-for-sister')!
  assert.equal(phone.explanation,
    'Панос сообщает, что Анна на работе. Он соглашается передать ей просьбу позвонить Еве, когда Анна вернётся.')
  const used = new Set(oldDialogues.map(({ intentId }) => intentId))
  for (const [suffix, reply] of Object.entries(reference)) {
    const item = added.find(({ id }) => id === 'd-p81-' + suffix)!
    assert.ok(!used.has(item.intentId), item.intentId)
    used.add(item.intentId)
    assert.deepEqual(item.options.filter(option => option.greek === reply).map(({ id }) => id), [item.correctOptionId])
    assert.ok(item.options.every(option => option.explanation.trim() && option.translation.trim()))
  }
})

test('P81 T7 facts have disjoint evidence and all three question combinations occur', () => {
  const facts = {
    'friend-before-work': ['У бабушки.', 'На автобусе.', 'Читает.'],
    'lay-family-table': ['Хлеб.', 'На шестерых.', 'После ужина.'],
    'restaurant-lunch-break': ['Её пришлось бы ждать.', 'Воду.', 'Картой.'],
    'seaside-weekend': ['У дяди.', 'Сильный ветер.', 'В воскресенье после полудня.'],
    'call-after-class': ['У неё занятие.', 'Сестру.', 'У таверны, снаружи.'],
  }
  const { genreId, ...call } = newTexts.find(({ id }) => id === 'r-p81-call-after-class')!
  assert.equal(genreId, 'daily-story')
  assert.equal(readingTexts.slice(0, 30).filter(text => text.genreId === 'daily-story').length, 11)
  assert.equal(readingTexts.slice(0, 30).filter(text => text.genreId === 'message').length, 4)
  // Reviewed PR head, excluding the corrected genre.
  assert.equal(createHash('sha256').update(JSON.stringify(call)).digest('hex'),
    '450b8719b665d1e38e420fcc4e8aa1c7aa71d6ae6f8b8a5bf70192ed8fb062cf')
  const seenHistory = { version: 1 as const, recentTextIds: [...oldTexts, ...p84Texts].map(({ id }) => id), recentQuestionIds: [] }
  for (const text of newTexts) {
    const answers = facts[text.id.slice('r-p81-'.length) as keyof typeof facts]
    assert.ok(answers, text.id)
    assert.deepEqual(text.questions.map(q => q.options.find(option => option.id === q.correctOptionId)?.textRu), answers)
    const observed = new Set<string>()
    for (let seed = 1; seed <= 100; seed += 1) {
      const round = createReadingSession(readingTexts, seeded(seed), seenHistory).rounds.find(round => round.text.id === text.id)!
      observed.add(round.questions.map(({ question }) => question.id.at(-1)).sort().join(''))
    }
    assert.deepEqual([...observed].sort(), ['12', '13', '23'], text.id)
    for (const [left, right] of [[0, 1], [0, 2], [1, 2]] as const) {
      const a = text.questions[left]!, b = text.questions[right]!
      assert.ok(a.evidenceEl.every(el => text.greek.includes(el) && !b.evidenceEl.includes(el)))
      assert.ok(b.evidenceEl.every(el => text.greek.includes(el) && !a.evidenceEl.includes(el)))
      assert.ok(!a.promptRu.toLowerCase().includes(answers[right]!.toLowerCase().replace(/\.$/u, '')))
      assert.ok(!b.promptRu.toLowerCase().includes(answers[left]!.toLowerCase().replace(/\.$/u, '')))
      assert.ok(!a.options.some(({ textRu }) => textRu === answers[right]))
      assert.ok(!b.options.some(({ textRu }) => textRu === answers[left]))
    }
  }
})

test('P81 rotations load prior stored T6–T7 histories and T10 completion and mistakes', () => {
  const random = seeded(81)
  const saved = <T>(history: T) => ({ getItem: () => JSON.stringify(history), setItem: () => {} })
  const dialogue = rememberDialogueQuestions(emptyDialogueQuestionHistory(), [...oldDialogues, ...p84Dialogues])
  const loadedDialogues = loadDialogueQuestionHistory(dialogueQuestions, saved(dialogue))
  assert.deepEqual(loadedDialogues, dialogue)
  const questions = createDialogueSession(dialogueQuestions, random, loadedDialogues).rounds.flatMap(round => round.questions)
  assert.equal(questions.filter(({ question }) => question.id.startsWith('d-p81-')).length, 8)

  const reading = {
    version: 1, recentTextIds: [...oldTexts, ...p84Texts].map(({ id }) => id),
    recentQuestionIds: oldTexts.flatMap(text => text.questions.map(({ id }) => id)),
  }
  const loadedTexts = loadReadingHistory(readingTexts, saved(reading))
  assert.deepEqual(loadedTexts, reading)
  assert.deepEqual(createReadingSession(readingTexts, random, loadedTexts).rounds.map(({ text }) => text.id).sort(),
    newTexts.map(({ id }) => id).sort())

  const prev = articleGenderNouns.slice(0, 208).map(({ wordId }) => wordId)
  const article = { ...createArticleGenderHistory(prev, random, 4, 17), completedIds: prev, mistakeQueue: [prev[0]!] }
  let history = loadArticleGenderHistory(articleGenderNouns, random, saved(article))
  assert.deepEqual(history.completedIds, article.completedIds)
  assert.deepEqual(history.mistakeQueue, article.mistakeQueue)
  assert.deepEqual(history.order.slice(0, prev.length), article.order)
  assert.equal(history.cycle, 4)
  const seen = new Set<string>()
  for (let launch = 0; launch < 4; launch += 1) {
    const session = createArticleGenderSession(articleGenderNouns, history, random)
    for (const { noun } of session.rounds.flatMap(round => round.questions)) {
      if (!prev.includes(noun.wordId)) seen.add(noun.wordId)
      history = recordArticleGenderAnswer(history, noun.wordId, true, articleGenderNouns, { random })
    }
  }
  assert.equal(seen.size, 24)
})
