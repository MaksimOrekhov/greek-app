import type { TrainerTopic } from './types.ts'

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
  {
    id: 'basic-prepositions',
    title: 'Предлоги в повседневной речи',
    description: 'Говорите о транспорте, компании, месте, направлении и цели с με, από, για, σε.',
    pairSetId: 'basic-prepositions',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
  {
    id: 'time-frequency-and-reason',
    title: 'Когда, почему и как часто',
    description: 'Задавайте вопросы о времени и причине, рассказывайте о привычках и порядке действий.',
    pairSetId: 'time-frequency-and-reason',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
  {
    id: 'noun-genitive',
    title: 'Чей? Принадлежность',
    description: 'Указывайте, кому принадлежит вещь или чью семью вы описываете.',
    pairSetId: 'noun-genitive',
    availableExercises: ['match-pairs', 'fill-gaps'],
  },
]

export function getTrainerTopic(id: string): TrainerTopic | undefined {
  return trainerTopics.find((topic) => topic.id === id)
}
