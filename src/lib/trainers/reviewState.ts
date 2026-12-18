import type { Format, Sessions } from './draftValidation.ts'
import type { TrainerRound, TrainerSession } from './session.ts'

type Session = Sessions[Format]
export interface Review {
  stage: 'review' | 'retry'
  original: { correct: number; total: number }
  pairOrder?: Pick<TrainerRound, 'leftOrder' | 'rightOrder'>[]
  multiSelectOrder?: string
}

export function reviewOf(session: object | null): Review | undefined {
  return (session as { review?: Review } | null)?.review
}

export function pairs(s: Session): s is TrainerSession {
  return 'pairs' in s.rounds[0]!
}

export function mistakeReport(s: Session) {
  const review = reviewOf(s)
  if (pairs(s)) {
    const total = s.rounds.length
    const remaining = s.rounds.filter(r => r.errors > 0).length
    const original = review?.original ?? {
      correct: s.rounds.reduce((n, r) => n + r.firstTryCorrect, 0),
      total: s.rounds.reduce((n, r) => n + r.pairs.length, 0),
    }
    const errors = s.rounds.reduce((n, r) => n + r.errors, 0)
    return { original, total, remaining, errors, matching: true, retry: Boolean(review) }
  }
  const scores = 'settings' in s ? s.rounds.flat().map(q => q.correct)
    : s.rounds.flatMap(r => r.questions.map(q => q.isCorrect))
  const total = scores.length
  const remaining = scores.filter(v => v === false).length
  const original = review?.original ?? { correct: total - remaining, total }
  return { original, total, remaining, errors: remaining, matching: false, retry: Boolean(review) }
}
