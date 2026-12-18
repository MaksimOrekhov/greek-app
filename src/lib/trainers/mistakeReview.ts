import type { Format, Sessions } from './draftValidation.ts'
import { mistakeReport, pairs, reviewOf, type Review } from './reviewState.ts'
import type { ClockRoundItem } from './clockTime/session.ts'
import type { FillGapQuestionState } from './fillGap/fillGapSession.ts'
import { multiSelectOrderSignature } from './generation/questionHistory.ts'
import type { MultiSelectQuestionState, MultiSelectSession } from './multiSelectSession.ts'
import { isOrderItemsOrderCorrect } from './orderItems/orderItems.ts'
import type { OrderItemsQuestionState } from './orderItems/orderItemsSession.ts'
import type { DialogueQuestionState } from './dialogue/dialogueSession.ts'
import type { ReadingQuestionState } from './readingComprehension/readingSession.ts'
import { initialClockPosition, supportedClockMinutes } from './clockTime/generator.ts'

type Session = Sessions[Format]
type Question = FillGapQuestionState | MultiSelectQuestionState | OrderItemsQuestionState | DialogueQuestionState | ReadingQuestionState
type Random = () => number

function shuffled<T>(values: readonly T[], random: Random): T[] {
  const items = [...values]
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[items[i], items[j]] = [items[j]!, items[i]!]
  }
  if (items.length > 1 && items.every((v, i) => v === values[i])) items.push(items.shift()!)
  return items
}

function groups<T>(items: T[], size: number) {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size))
}

function resetQuestion<T extends Question>(q: T, random: Random) {
  const base = { ...q, checked: false, isCorrect: null }
  if ('cardOrder' in q) {
    const cardOrder = shuffled(q.cardOrder, random)
    if (isOrderItemsOrderCorrect(q.question, cardOrder)) cardOrder.reverse()
    return { ...base, cardOrder, selectedOrder: [] }
  }
  const optionOrder = shuffled(q.optionOrder, random)
  return 'selectedOptionIds' in q
    ? { ...base, optionOrder, selectedOptionIds: [], missedOptionIds: [], incorrectOptionIds: [] }
    : { ...base, optionOrder, selectedOptionId: null }
}

function resetClock({ question }: ClockRoundItem, allowed: number[], random: Random): ClockRoundItem {
  if (question.mechanic === 'set') {
    const initial = initialClockPosition(question.minute, allowed.filter(v => v !== question.initial), random)
    return { question: { ...question, initial }, selected: initial, correct: null }
  }
  return { question: { ...question, options: shuffled(question.options, random) }, selected: null, correct: null }
}

// Both passes use native session shapes. Review retains checked answers, retry
// resets only mutable exercise state. Neither path invokes a session generator.
function extract(s: Session, retry: boolean, random: Random) {
  if (pairs(s)) {
    const rounds = s.rounds.filter(r => r.errors > 0).map((r, i) => {
      const round = { ...r, number: i + 1, sourceNumber: 'sourceNumber' in r ? r.sourceNumber : r.number }
      if (!retry) return round
      const leftOrder = shuffled(r.leftOrder, random)
      const rightOrder = shuffled(r.rightOrder, random)
      if (leftOrder.every((id, i) => rightOrder[i] === id)) rightOrder.reverse()
      return { ...round, leftOrder, rightOrder,
        foundPairIds: [], errors: 0, mistakesByPair: {}, firstTryCorrect: 0, completed: false }
    })
    return { ...s, rounds, currentRoundIndex: 0 }
  }
  if ('settings' in s) {
    const allowed = supportedClockMinutes(s.settings)
    const items = s.rounds.flat().filter(q => q.correct === false).map(q => retry ? resetClock(q, allowed, random) : q)
    return { ...s, rounds: groups(items, 2), round: 0, index: 0 }
  }
  if (!('currentRoundIndex' in s)) {
    const words = s.rounds.flatMap(r => r.questions).filter(q => q.isCorrect === false)
      .map(q => retry ? { ...q, selectedArticle: null, answered: false, isCorrect: null, optionOrder: shuffled(q.optionOrder, random) } : q)
    const rounds = groups(words, 4).map((questions, i) => ({ number: i + 1, questions }))
    return { ...s, currentQuestionIndex: 0, rounds }
  }
  if (!('currentQuestionIndex' in s)) {
    const rounds = s.rounds.filter(r => r.questions.some(q => q.isCorrect === false)).map((r, i) => ({
      ...r, number: i + 1, checked: !retry, completed: false,
      questions: r.questions.filter(q => q.isCorrect === false).map(q => retry ? resetQuestion(q, random) : q),
    }))
    return { ...s, currentRoundIndex: 0, rounds }
  }
  const items = s.rounds.flatMap<Question>(r => r.questions).filter(q => q.isCorrect === false)
    .map(q => retry ? resetQuestion(q, random) : q)
  const rounds = groups(items, 2).map((questions, i) => ({ number: i + 1, completed: false, questions }))
  return { ...s, rounds, currentRoundIndex: 0, currentQuestionIndex: 0 }
}

function isMultiSelect(s: Session): s is MultiSelectSession {
  return 'questions' in s.rounds[0]! && 'selectedOptionIds' in s.rounds[0].questions[0]!
}

export function mistakeSession<S extends Session>(source: S, stage: Review['stage'], random?: Random): (S & { review: Review }) | null
export function mistakeSession(source: Session, stage: Review['stage'], random: Random = Math.random) {
  if (!source.completed) return null
  const report = mistakeReport(source)
  if (!report.remaining) return null
  // Carry the full restart context through every narrower pass, including after reload.
  const prior = reviewOf(source)
  const review: Review = { ...prior, stage, original: report.original }
  if (!prior && pairs(source)) {
    review.pairOrder = source.rounds.map(({ leftOrder, rightOrder }) => ({ leftOrder, rightOrder }))
  } else if (!prior && isMultiSelect(source)) {
    review.multiSelectOrder = multiSelectOrderSignature(source)
  }
  return { ...extract(source, stage === 'retry', random), completed: false, review }
}
