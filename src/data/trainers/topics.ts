import { trainerPairSets } from './pairSets.ts'
import type { TrainerExerciseType, TrainerPairSet, TrainerTopic } from './types.ts'

const supportedTrainerExercises = new Set<TrainerExerciseType>(['match-pairs', 'multi-select', 'fill-gaps', 'order-items'])

export const trainerTopics: TrainerTopic[] = [
  {
    id: 'personal-pronouns',
    title: 'Личные местоимения',
    description: 'Формы, которые обозначают говорящего, собеседника и тех, о ком говорят.',
    pairSetId: 'personal-pronouns',
    availableExercises: ['match-pairs', 'multi-select', 'fill-gaps'],
  },
  {
    id: 'personal-pronouns-genitive',
    title: 'Личные местоимения в родительном падеже',
    description: 'Сопоставьте русские притяжательные местоимения с греческими формами принадлежности.',
    pairSetId: 'personal-pronouns-genitive',
    availableExercises: ['match-pairs', 'multi-select', 'fill-gaps'],
  },
  {
    id: 'verb-eimai',
    title: 'Глагол είμαι',
    description: 'Формы настоящего времени для шести грамматических лиц.',
    pairSetId: 'verb-eimai',
    availableExercises: ['match-pairs', 'multi-select', 'fill-gaps'],
  },
  {
    id: 'numbers',
    title: 'Числа 0–200',
    description: 'Сопоставление чисел с их греческими названиями в счётной форме.',
    pairSetId: 'numbers',
    availableExercises: ['match-pairs', 'multi-select', 'fill-gaps', 'order-items'],
  },
  {
    id: 'noun-accusative',
    title: 'Кого? Что? Формы слов в предложении',
    description: 'Сопоставьте фразы и выберите форму существительного по его роли в простом предложении.',
    pairSetId: 'noun-accusative',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
  {
    id: 'object-pronouns',
    title: 'Меня, тебя, его, её и это',
    description: 'Используйте με, σε, τον, τη / την и το в коротких репликах.',
    pairSetId: 'object-pronouns',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
  {
    id: 'se-article',
    title: 'Где? Куда?',
    description: 'Используйте στον, στην, στη и στο, когда говорите о месте или направлении.',
    pairSetId: 'se-article',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
  {
    id: 'adjective-agreement',
    title: 'Подбери подходящую форму',
    description: 'Описывайте людей, одежду и предметы и подбирайте форму по контексту.',
    pairSetId: 'adjective-agreement',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
  {
    id: 'present-tense-actions',
    title: 'Глаголы: кто что делает',
    description: 'Подбирайте формы глаголов, когда рассказываете о себе, других людях и совместных планах.',
    pairSetId: 'present-tense-actions',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
  {
    id: 'directions-and-movement',
    title: 'Как найти дорогу',
    description: 'Понимайте повороты, ориентиры и короткие указания по маршруту.',
    pairSetId: 'directions-and-movement',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
  {
    id: 'days-and-parts-of-day',
    title: 'Дни недели и время суток',
    description: 'Договаривайтесь о делах и встречах на разные дни и части дня.',
    pairSetId: 'days-and-parts-of-day',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
  {
    id: 'age-and-numbers',
    title: 'Сколько тебе лет?',
    description: 'Спрашивайте о возрасте и отвечайте, сколько вам или другим людям лет.',
    pairSetId: 'age-and-numbers',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
]

export function getTrainerTopic(id: string): TrainerTopic | undefined {
  return trainerTopics.find((topic) => topic.id === id)
}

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
