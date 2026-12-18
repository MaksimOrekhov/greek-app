import { analogMinute, CLOCK_PERIOD, CLOCK_STEP } from './time.ts'
import { generateClockQuestions } from './generator.ts'
import type { ClockHistory } from './history.ts'
import { CLOCK_MECHANICS, CLOCK_PER_ROUND, type ClockQuestion, type ClockSettings } from './types.ts'

export interface ClockRoundItem {
  question: ClockQuestion
  selected: number | null
  correct: boolean | null
}

export interface ClockSession {
  settings: ClockSettings
  rounds: readonly (readonly ClockRoundItem[])[]
  round: number
  index: number
  completed: boolean
}

export function startClockSession(settings: ClockSettings, history: ClockHistory, random: () => number): ClockSession {
  const items = generateClockQuestions(settings, history, random).map(question => ({
    question, selected: question.mechanic === 'set' ? question.initial : null, correct: null,
  }))
  const rounds = Array.from({ length: items.length / CLOCK_PER_ROUND }, (_, i) =>
    items.slice(i * CLOCK_PER_ROUND, (i + 1) * CLOCK_PER_ROUND))
  return { settings: { ...settings }, rounds, round: 0, index: 0, completed: false }
}

export function currentClockItem(session: ClockSession) {
  return session.rounds[session.round]?.[session.index]
}

function updateItem(session: ClockSession, item: ClockRoundItem): ClockSession {
  return { ...session, rounds: session.rounds.map((items, round) =>
    round === session.round ? items.map((old, i) => i === session.index ? item : old) : items) }
}

export function selectClockAnswer(session: ClockSession, value: number): ClockSession {
  const item = currentClockItem(session)
  if (!item || session.completed || item.correct !== null) return session
  const question = item.question
  if (question.mechanic === 'set') {
    if (!Number.isInteger(value) || value < 0 || value >= CLOCK_PERIOD || value % CLOCK_STEP !== 0) return session
  } else if (!question.options.includes(value)) return session
  return updateItem(session, { ...item, selected: value })
}

export function checkClockAnswer(session: ClockSession): ClockSession {
  const item = currentClockItem(session)
  if (!item || session.completed || item.correct !== null || item.selected === null) return session
  const correct = item.question.mechanic === 'event' && item.question.dayClock
    ? item.selected === item.question.minute
    : analogMinute(item.selected) === analogMinute(item.question.minute)
  return updateItem(session, { ...item, correct })
}

export function advanceClockSession(session: ClockSession): ClockSession {
  const item = currentClockItem(session)
  if (!item || session.completed || item.correct === null) return session
  if (session.index + 1 < session.rounds[session.round]!.length) return { ...session, index: session.index + 1 }
  if (session.round + 1 < session.rounds.length) return { ...session, round: session.round + 1, index: 0 }
  return { ...session, completed: true }
}

export function clockResults(session: ClockSession) {
  const items = session.rounds.flat()
  const correct = items.filter(item => item.correct === true).length
  const total = items.length
  return {
    correct, total, errors: items.filter(item => item.correct === false).length,
    accuracy: Math.round(correct * 100 / total),
    rounds: session.rounds.filter(round => round.every(item => item.correct !== null)).length,
    mechanics: CLOCK_MECHANICS.map(mechanic => {
      const byMechanic = items.filter(item => item.question.mechanic === mechanic)
      return { mechanic, total: byMechanic.length, correct: byMechanic.filter(item => item.correct === true).length }
    }),
  }
}
