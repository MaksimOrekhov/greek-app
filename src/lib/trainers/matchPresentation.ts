import { reviewOf } from './reviewState.ts'
import type { TrainerRound, TrainerSession } from './session.ts'

export function matchProgress(session: TrainerSession | null, round: TrainerRound | null) {
  if (!session || session.completed || !round) return undefined
  if (reviewOf(session)?.stage === 'review') {
    const value = round.number
    const max = session.rounds.length
    return { label: `Раунд ${value} из ${max}`, value, max }
  }
  return {
    label: `Найдено пар: ${round.foundPairIds.length} из ${round.pairs.length}`,
    value: round.foundPairIds.length,
    max: round.pairs.length,
    round: `Раунд ${round.number} из ${session.rounds.length}`,
    detail: `Ошибочных попыток: ${round.errors}`,
  }
}
