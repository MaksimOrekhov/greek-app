import { trainerTopics } from '../../data/trainers/topicRegistry.ts'
import type { TrainerExerciseType } from '../../data/trainers/types.ts'
import { normalizeSearchText } from '../searchNormalization.ts'

export const trainerExercises = {
  'match-pairs': { title: 'Соедини пары', route: 'trainer-session' },
  'multi-select': { title: 'Найди все правильные варианты', route: 'trainer-multi-select' },
  'fill-gaps': { title: 'Заполни пропуски', route: 'trainer-fill-gaps' },
  'order-items': { title: 'Расставь по порядку', route: 'trainer-order-items' },
} satisfies Record<TrainerExerciseType, { title: string; route: string }>

const topicSearch = trainerTopics.map(topic => ({
  topic,
  fields: [topic.title, topic.description, ...topic.availableExercises.map(type => trainerExercises[type].title)]
    .map(normalizeSearchText),
}))

export function searchTrainerTopics(query: string) {
  const normalized = normalizeSearchText(query)
  return topicSearch.filter(({ fields }) => fields.some(field => field.includes(normalized))).map(({ topic }) => topic)
}

// Checked against the reading format without loading the texts in the catalog.
export const readingTrainingSize = '5 текстов · 10 вопросов'
