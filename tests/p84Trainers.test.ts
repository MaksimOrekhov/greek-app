import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { dialogueQuestions } from '../src/data/trainers/dialogueQuestions.ts'
import { completeFillGapSentence, trainerFillGapQuestions, validateFillGapQuestionBank } from '../src/data/trainers/fillGapQuestions.ts'
import { trainerPairSets } from '../src/data/trainers/pairSets.ts'
import { readingTexts } from '../src/data/trainers/readingTexts.ts'
import { articleGenderNouns } from '../src/data/trainers/verifiedArticleNouns.ts'
import { normalizeSearchText } from '../src/lib/searchNormalization.ts'

test('P84 fixed matching and cloze items match the reviewed audit and preserve distinct choices', () => {
  const match = Object.values(trainerPairSets).flatMap(({ pairs }) => pairs)
  const audit = readFileSync('docs/p84-w39-theory-trainers-audit.md', 'utf8')
  const rows = audit.split('\n').filter(line => /^\| `[^ ]+-p84-/.test(line)).map(row => row.slice(2, -2).split(' | '))
  const pairRef = rows.filter(row => row.length === 3)
  const gapRef = rows.filter(row => row.length === 5)
  assert.equal(match.length, 273)
  assert.equal(trainerFillGapQuestions.length, 389)
  assert.deepEqual(validateFillGapQuestionBank(), [])
  assert.equal(pairRef.length, 28)
  assert.equal(gapRef.length, 35)
  for (const [id, ru, greek] of pairRef) {
    assert.deepEqual(match.find(pair => pair.id === id!.slice(1, -1))?.prompt, ru)
    assert.deepEqual(match.find(pair => pair.id === id!.slice(1, -1))?.answer, greek)
  }
  for (const { pairs } of Object.values(trainerPairSets)) {
    if (!pairs.some(({ id }) => id.includes('-p84-'))) continue
    for (const field of ['prompt', 'answer'] as const) {
      assert.equal(new Set(pairs.map(pair => normalizeSearchText(pair[field]))).size, pairs.length)
    }
  }
  for (const [id, ru, sentence, options, explanation] of gapRef) {
    const question = trainerFillGapQuestions.find(item => item.id === id!.slice(1, -1))!
    const answer = options!.match(/^\*\*(.*?)\*\*/u)![1]!
    assert.equal(question.hint, ru)
    assert.equal(question.explanation, explanation)
    assert.equal(completeFillGapSentence(question), sentence!.replace('___', answer))
  }
})

test('P84 dialogue roles and reading answers match independent context checks', () => {
  const oldIntents = new Set(dialogueQuestions.slice(0, 61).map(({ intentId }) => intentId))
  const replies = new Map([
    ['month-wish', 'Ευχαριστώ, Μαρία! Επίσης!'], ['bank-hours', 'Ανοίγει στις οκτώ το πρωί.'],
    ['menu', 'Μου δίνετε τον κατάλογο, παρακαλώ;'], ['address', 'Ναι, μένω στην οδό Σόλωνος, στον αριθμό δέκα.'],
    ['parcel', 'Για την Ιταλία.'], ['studies', 'Σπουδάζω ιστορία στο πανεπιστήμιο.'],
  ])
  const dialogue = dialogueQuestions.slice(61)
  assert.equal(dialogue.length, replies.size)
  for (const item of dialogue) {
    assert.notEqual(item.context.at(-1)?.speaker, item.replySpeaker)
    assert.ok(!oldIntents.has(item.intentId), item.intentId)
    oldIntents.add(item.intentId)
    assert.deepEqual(item.options.filter(option => option.id === item.correctOptionId).map(option => option.greek),
      [replies.get(item.id.slice('d-p84-'.length))])
  }
  const texts = readingTexts.slice(30)
  const correct = [
    ['В два часа дня.', 'В субботу и воскресенье.', 'Автобусная остановка.'],
    ['У музея.', 'Пешком.', 'В сумке.'],
    ['Во вторник.', 'Третья.', 'Только учебник.'],
    ['Математика.', 'С сестрой.', 'Слушает классическую музыку.'],
  ]
  assert.equal(texts.length, correct.length)
  for (const [index, text] of texts.entries()) {
    assert.deepEqual(text.questions.map(item => item.options.find(option => option.id === item.correctOptionId)?.textRu), correct[index])
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) {
      const first = text.questions[a]!, second = text.questions[b]!
      assert.ok(first.evidenceEl.every(proof => !second.evidenceEl.includes(proof)))
      assert.ok(first.options.every(({ textRu }) => textRu !== correct[index]![b]))
      assert.ok(second.options.every(({ textRu }) => textRu !== correct[index]![a]))
    }
  }
  assert.equal(articleGenderNouns.length, 232)
  assert.ok(!articleGenderNouns.some(({ greek }) => greek === 'μεσάνυχτα'))
})
