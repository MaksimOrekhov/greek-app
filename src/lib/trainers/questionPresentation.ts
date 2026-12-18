import { reviewOf } from './reviewState.ts'

interface QuestionSession {
  rounds: readonly { questions: readonly unknown[] }[]
  currentRoundIndex: number
  currentQuestionIndex: number
  completed: boolean
}

export function questionProgress(session: QuestionSession | null) {
  if (!session || session.completed) return undefined
  const previous = session.rounds.slice(0, session.currentRoundIndex)
  const value = previous.reduce((total, round) => total + round.questions.length, 0) + session.currentQuestionIndex + 1
  const max = session.rounds.reduce((total, round) => total + round.questions.length, 0)
  return {
    label: `Задание ${value} из ${max}`,
    value,
    max,
    round: reviewOf(session) ? undefined : `Раунд ${session.currentRoundIndex + 1} из ${session.rounds.length}`,
  }
}

export function questionContinueLabel(session: QuestionSession | null) {
  if (!session) return 'Дальше'
  if (session.currentQuestionIndex < (session.rounds[session.currentRoundIndex]?.questions.length ?? 0) - 1) {
    return 'Следующее задание'
  }
  return session.currentRoundIndex === session.rounds.length - 1 ? 'Показать результат' : 'Следующий раунд'
}
