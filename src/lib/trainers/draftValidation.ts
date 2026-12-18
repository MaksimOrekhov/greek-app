import { mistakeReport, reviewOf } from './reviewState.ts'
import type { TrainerSession } from './session.ts'
import type { MultiSelectSession, MultiSelectQuestionState } from './multiSelectSession.ts'
import type { FillGapSession, FillGapQuestionState } from './fillGap/fillGapSession.ts'
import type { OrderItemsSession, OrderItemsQuestionState } from './orderItems/orderItemsSession.ts'
import { isOrderItemsOrderCorrect } from './orderItems/orderItems.ts'
import type { DialogueSession, DialogueQuestionState } from './dialogue/dialogueSession.ts'
import type { ReadingSession, ReadingQuestionState } from './readingComprehension/readingSession.ts'
import type { ArticleGenderSession } from './articleGender/articleGenderSession.ts'
import { NOMINATIVE_ARTICLES } from './articleGender/articleGenderTypes.ts'
import type { ClockSession } from './clockTime/session.ts'
import { CLOCK_MECHANICS } from './clockTime/types.ts'
import { getTrainerTopic } from '../../data/trainers/topicRegistry.ts'

export interface Sessions {
  t1: TrainerSession
  t2: MultiSelectSession
  t3: FillGapSession
  t4: OrderItemsSession
  t5: TrainerSession
  t6: DialogueSession
  t7: ReadingSession
  t10: ArticleGenderSession
  t11: ClockSession
}
export type Format = keyof Sessions
export type DraftUI = { half: { side: 'left' | 'right'; id: string } | null; expanded: boolean }

const exercises = { t1: 'match-pairs', t2: 'multi-select', t3: 'fill-gaps', t4: 'order-items' } as const
const at = (index: number, size: number) => Number.isInteger(index) && index >= 0 && index < size
const id = (value: unknown) => typeof value === 'string' && value.trim().length > 0
const distinct = (ids: string[]) => ids.every(id) && new Set(ids).size === ids.length
const subset = (a: string[], b: readonly string[]) => distinct(a) && a.every(key => b.includes(key))
const permutation = (a: string[], b: readonly string[]) => a.length === b.length && subset(a, b)
const same = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i])

function validPairs(s: TrainerSession, ui: DraftUI) {
  const pos = s.currentRoundIndex
  const review = reviewOf(s)
  const reading = review?.stage === 'review'
  if (review) {
    const order = review.pairOrder
    if (!Array.isArray(order) || order.length !== 5 || order.some(({ leftOrder, rightOrder }) =>
      !Array.isArray(rightOrder) || !at(leftOrder.length - 1, 4) || !permutation(leftOrder, rightOrder))
      || order.flatMap(r => r.leftOrder).length !== review.original.total) return false
  }
  if (!at(pos, s.rounds.length)) return false
  if (ui.half !== null) {
    const { side, id } = ui.half
    const active = s.rounds[pos]!
    if (!['left', 'right'].includes(side) || !active.leftOrder.includes(id) || active.foundPairIds.includes(id)) return false
  }
  return s.rounds.every((round, i) => {
    const ids = round.pairs.map(pair => pair.id)
    const mistakes = Object.entries(round.mistakesByPair)
    return round.number === i + 1 && ids.length > 0 && ids.length <= 4 && distinct(ids)
      && round.pairs.every(pair => id(pair.prompt) && id(pair.answer))
      && permutation(round.leftOrder, ids) && permutation(round.rightOrder, ids)
      && subset(round.foundPairIds, ids) && round.completed === (round.foundPairIds.length === ids.length)
      && (!review || ('sourceNumber' in round && typeof round.sourceNumber === 'number' && at(round.sourceNumber - 1, 5)
        && permutation(ids, review.pairOrder![round.sourceNumber - 1]!.leftOrder)))
      && (reading ? round.completed && round.errors > 0
        : (i >= pos || round.completed) && (i <= pos || (!round.errors && !round.foundPairIds.length)))
      && Number.isSafeInteger(round.errors) && round.errors >= 0
      && mistakes.every(([key, n]) => ids.includes(key) && Number.isSafeInteger(n) && n > 0 && n <= round.errors)
      && mistakes.reduce((total, [, n]) => total + n, 0) === round.errors * 2
      && round.firstTryCorrect === round.foundPairIds.filter(key => !round.mistakesByPair[key]).length
  })
}

type Choice = FillGapQuestionState | DialogueQuestionState | ReadingQuestionState | MultiSelectQuestionState
function validChoice(item: Choice, future: boolean) {
  const ids = item.question.options.map(option => option.id)
  if (ids.length < 2 || !permutation(item.optionOrder, ids)) return false
  if ('selectedOptionIds' in item) {
    const chosen = item.selectedOptionIds
    if (!subset(chosen, ids) || (future && chosen.length) || (item.checked && !chosen.length)) return false
    const correct = item.question.options.filter(o => o.correct).map(o => o.id)
    const missed = item.checked ? correct.filter(key => !chosen.includes(key)) : []
    const wrong = item.checked ? chosen.filter(key => !correct.includes(key)) : []
    return item.question.options.every(o => typeof o.correct === 'boolean' && id(o.text))
      && correct.length >= 2 && correct.length < ids.length && same(item.missedOptionIds, missed)
      && same(item.incorrectOptionIds, wrong) && item.isCorrect === (item.checked ? !missed.length && !wrong.length : null)
  }
  const answer = item.selectedOptionId
  return ids.includes(item.question.correctOptionId)
    && (answer === null ? !item.checked : !future && ids.includes(answer))
    && item.isCorrect === (item.checked ? answer === item.question.correctOptionId : null)
}

function validOrder(item: OrderItemsQuestionState, future: boolean) {
  const ids = item.question.items.map(card => card.id)
  return ids.length === 4 && ['ascending', 'descending'].includes(item.question.direction)
    && item.question.items.every(card => id(card.greek) && Number.isSafeInteger(card.value))
    && permutation(item.cardOrder, ids) && subset(item.selectedOrder, ids)
    && (!future || item.selectedOrder.length === 0) && (!item.checked || item.selectedOrder.length === ids.length)
    && item.isCorrect === (item.checked ? isOrderItemsOrderCorrect(item.question, item.selectedOrder) : null)
}

function validQuestions(kind: Format, s: MultiSelectSession | FillGapSession | OrderItemsSession | DialogueSession | ReadingSession, ui: DraftUI) {
  const pos = s.currentRoundIndex
  const index = 'currentQuestionIndex' in s ? s.currentQuestionIndex : 0
  const review = reviewOf(s)
  const reading = review?.stage === 'review'
  if (!at(pos, s.rounds.length) || !at(index, s.rounds[pos]!.questions.length) || (kind === 't7') !== !('currentQuestionIndex' in s)) return false
  if (ui.expanded && (!(kind === 't6' || kind === 't7') || !s.rounds[pos]!.questions[index]!.checked)) return false
  const seen = new Set<string>()
  const texts = new Set<string>()
  return s.rounds.every((round, i) => {
    const short = review && (kind === 't7' || i === s.rounds.length - 1)
    if (round.number !== i + 1 || (round.questions.length !== 2 && !(short && round.questions.length === 1))
      || round.completed !== (i < pos)) return false
    if (kind === 't7') {
      if (!('text' in round) || !id(round.text.id) || texts.has(round.text.id)
        || !id(round.text.greek) || !id(round.text.translationRu)) return false
      texts.add(round.text.id)
    }
    return round.questions.every((item, j) => {
      const q = item.question
      const offset = (i - pos) * 2 + (kind === 't7' ? 0 : j - index)
      if (!id(q.id) || seen.has(q.id) || typeof item.checked !== 'boolean'
        || (reading ? !item.checked || item.isCorrect !== false : offset !== 0 && item.checked !== (offset < 0))) return false
      seen.add(q.id)
      if ('text' in round && (round.checked !== item.checked || !round.text.questions.some(x => x.id === q.id)
        || !('evidenceEl' in q) || !q.evidenceEl.every(id) || !id(q.promptRu))) return false
      if (kind === 't6' && (!('context' in q) || !id(q.replySpeaker) || !q.context.length
        || !q.context.every(line => id(line.greek) && id(line.translation)))) return false
      if (kind === 't2' || kind === 't3') {
        if (!('topicId' in s) || !('topicId' in q) || q.topicId !== s.topicId || q.type !== exercises[kind]) return false
      }
      if ('selectedOrder' in item) return kind === 't4' && validOrder(item, !reading && offset > 0)
      return kind !== 't4' && (kind === 't2') === ('selectedOptionIds' in item) && validChoice(item, !reading && offset > 0)
    })
  })
}

function validArticles(s: ArticleGenderSession) {
  const pos = s.currentQuestionIndex
  const review = reviewOf(s)
  return at(pos, s.rounds.reduce((n, r) => n + r.questions.length, 0)) && distinct(s.rounds.flatMap(r => r.questions.map(q => q.noun.wordId)))
    && s.rounds.every((round, i) => round.number === i + 1
      && (round.questions.length === 4 || (review && i === s.rounds.length - 1 && at(round.questions.length - 1, 3)))
      && round.questions.every((item, j) => {
        const offset = i * 4 + j - pos
        const answer = item.selectedArticle
        return id(item.noun.greek) && id(item.noun.russian)
          && permutation(item.optionOrder, NOMINATIVE_ARTICLES) && NOMINATIVE_ARTICLES.includes(item.noun.article)
          && (review?.stage === 'review' ? answer !== null && item.optionOrder.includes(answer) && item.isCorrect === false
            : answer === null ? offset >= 0 : offset <= 0 && item.optionOrder.includes(answer))
          && item.answered === (answer !== null) && item.isCorrect === (item.answered ? answer === item.noun.article : null)
      }))
}

function validClock(s: ClockSession) {
  const { mode, level } = s.settings
  const review = reviewOf(s)
  const reading = review?.stage === 'review'
  if (!at(s.round, s.rounds.length) || !at(s.index, s.rounds[s.round]!.length) || !['basic', 'full'].includes(level)) return false
  const counts = { read: 0, set: 0, event: 0 }
  const time = (v: number, day = false) => at(v, day ? 1440 : 720) && v % 5 === 0
  const contexts = new Set<string>()
  const valid = s.rounds.every((round, i) => (round.length === 2
    || (review && i === s.rounds.length - 1 && round.length === 1)) && round.every(({ question: q, selected, correct }, j) => {
    const offset = reading ? -1 : (i - s.round) * 2 + j - s.index
    if (reading && correct !== false) return false
    if (!CLOCK_MECHANICS.includes(q.mechanic) || (mode !== 'mixed' && mode !== q.mechanic)
      || !id(q.signature) || !time(q.minute, q.mechanic === 'event') || (level === 'basic' && q.minute % 60 > 30)) return false
    if (!id(q.context) || contexts.has(q.context)) return false
    contexts.add(q.context)
    if (q.mechanic === 'event' && (!id(q.templateId) || !id(q.text) || !id(q.prompt) || q.dayClock !== true
      || (level === 'full' && (q.otherMinute === undefined || q.otherMinute === q.minute || !q.options.includes(q.otherMinute))))) return false
    counts[q.mechanic]++
    if (q.mechanic === 'set') {
      if (!time(q.initial) || (level === 'basic' && q.initial % 60 > 30) || q.initial === q.minute || selected === null || !time(selected)
        || (offset > 0 && selected !== q.initial)) return false
    } else if (q.options.length !== 4 || new Set(q.options).size !== 4 || !q.options.includes(q.minute)
      || !q.options.every(value => time(value, q.mechanic === 'event'))
      || (selected !== null && (offset > 0 || !q.options.includes(selected)))) return false
    return correct === null ? offset >= 0 : offset <= 0 && selected !== null && correct === (selected === q.minute)
  }))
  return valid && (Boolean(review) || mode !== 'mixed' || (counts.read === 4 && counts.set === 3 && counts.event === 3))
}

// All access to untrusted nested records stays inside this boundary.
export function validDraft<K extends Format>(kind: K, topic: string, value: unknown, ui: DraftUI): value is Sessions[K] {
  try {
    const s = value as Sessions[Format]
    if (s.completed !== false || !Array.isArray(s.rounds) || typeof ui.expanded !== 'boolean') return false
    const review = reviewOf(s)
    if ('review' in s) {
      if (!review || !['review', 'retry'].includes(review.stage) || !at(s.rounds.length - 1, 5)) return false
      if (kind === 't2' && !id(review.multiSelectOrder)) return false
      const { total, correct } = review.original
      const matching = kind === 't1' || kind === 't5'
      if (!at(correct, total) || (matching ? !at(total - 1, 20) : total !== (kind === 't10' ? 20 : 10))
        || mistakeReport(s).total > total - correct) return false
    } else if (s.rounds.length !== 5) return false
    if (kind === 't1' || kind === 't2' || kind === 't3' || kind === 't4') {
      if (!getTrainerTopic(topic)?.availableExercises.includes(exercises[kind as keyof typeof exercises]) || !('topicId' in s) || s.topicId !== topic) return false
    } else if (topic !== '') return false
    if (kind === 't1' || kind === 't5') {
      return !ui.expanded && (kind === 't1' || ('topicId' in s && s.topicId === 'vocabulary-match')) && validPairs(s as TrainerSession, ui)
    }
    if (ui.half !== null) return false
    if (kind === 't11') return !ui.expanded && validClock(s as ClockSession)
    if (kind === 't10') return !ui.expanded && validArticles(s as ArticleGenderSession)
    return validQuestions(kind, s as Parameters<typeof validQuestions>[1], ui)
  } catch { return false }
}
