import { trainerPairSets } from './pairSets.ts'
import type { TrainerExerciseType, TrainerPairSet, TrainerTopic } from './types.ts'
import { trainerTopics } from './topicRegistry.ts'

const supportedTrainerExercises = new Set<TrainerExerciseType>(['match-pairs', 'multi-select', 'fill-gaps', 'order-items'])

export { getTrainerTopic, trainerTopics } from './topicRegistry.ts'

export function getTrainerPairSet(topic: TrainerTopic): TrainerPairSet | undefined {
  return trainerPairSets[topic.pairSetId]
}

export function validateTrainerRegistry(
  topics: TrainerTopic[] = trainerTopics,
  pairSets: Record<string, TrainerPairSet> = trainerPairSets,
): string[] {
  const errors: string[] = []
  const topicIds = new Set<string>()

  for (const topic of topics) {
    if (topicIds.has(topic.id)) errors.push(`Повторяется тема тренажёра: ${topic.id}`)
    topicIds.add(topic.id)

    if (!topic.id || !topic.title || !topic.description || !topic.pairSetId) {
      errors.push(`Неполные данные темы тренажёра: ${topic.id}`)
    }
    if (topic.availableExercises.length === 0) {
      errors.push(`Для темы ${topic.id} не зарегистрировано ни одного упражнения`)
    }
    const exerciseTypes = new Set<string>()
    for (const exercise of topic.availableExercises) {
      if (!supportedTrainerExercises.has(exercise)) {
        errors.push(`Неизвестный тип упражнения ${exercise} в теме ${topic.id}`)
      }
      if (exerciseTypes.has(exercise)) errors.push(`Тип упражнения ${exercise} повторяется в теме ${topic.id}`)
      exerciseTypes.add(exercise)
    }

    const pairSet = pairSets[topic.pairSetId]
    if (!pairSet) {
      errors.push(`Для темы ${topic.id} не найден набор пар ${topic.pairSetId}`)
      continue
    }
    if (pairSet.id !== topic.pairSetId) {
      errors.push(`Идентификатор набора пар ${pairSet.id} не совпадает с темой ${topic.id}`)
    }
    if (pairSet.pairs.length === 0) errors.push(`Пустой набор пар: ${pairSet.id}`)

    const pairIds = new Set<string>()
    for (const pair of pairSet.pairs) {
      if (pairIds.has(pair.id)) errors.push(`Повторяется пара ${pair.id} в наборе ${pairSet.id}`)
      pairIds.add(pair.id)
      if (!pair.id || !pair.prompt.trim() || !pair.answer.trim()) {
        errors.push(`Неполная пара в наборе ${pairSet.id}`)
      }
    }
  }

  return errors
}
