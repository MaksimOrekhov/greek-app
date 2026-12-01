import type { TrainerRound, TrainerSession } from './session.ts'

export function matchProgress(session: TrainerSession | null, round: TrainerRound | null) {
  if (!session || session.completed || !round) return undefined
  return {
    label: `Найдено пар: ${round.foundPairIds.length} из ${round.pairs.length}`,
    value: round.foundPairIds.length,
    max: round.pairs.length,
    round: `Раунд ${round.number} из ${session.rounds.length}`,
    detail: `Ошибочных попыток: ${round.errors}`,
  }
}
