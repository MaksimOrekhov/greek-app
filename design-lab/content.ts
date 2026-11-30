import { BookOpen, GraduationCap, Layers, Puzzle } from '@lucide/vue'
import { words } from '../src/data/words'
import { trainerFillGapQuestions } from '../src/data/trainers/fillGapQuestions'

export const concepts = [
  { id: 'a', name: 'Mediterranean Premium' },
  { id: 'b', name: 'Modern Learning' },
  { id: 'c', name: 'Editorial Premium' },
] as const
export type Concept = typeof concepts[number]['id']

export const screens = [
  { id: 'study', title: 'Карточки', icon: Layers },
  { id: 'dictionary', title: 'Словарь', icon: BookOpen },
  { id: 'theory', title: 'Теория', icon: GraduationCap },
  { id: 'trainer', title: 'Тренажёр', icon: Puzzle },
] as const
export type Screen = typeof screens[number]['id']

const byGreek = new Map(words.map(word => [word.greek, word]))
function demoWord(greek: string) {
  const word = byGreek.get(greek)
  if (!word) throw new Error(`Не найдена демонстрационная карточка ${greek}`)
  return word
}

export const todayWords = ['περιμένω', 'θάλασσα', 'παράθυρο', 'αεροπλάνο', 'καλημέρα'].map(demoWord)
export const newWords = ['βιβλίο', 'δωμάτιο', 'τραπέζι', 'νερό', 'πόλη'].map(demoWord)
export const reviewWords = [todayWords[0], todayWords[3], todayWords[1], todayWords[4], todayWords[2]]
export const retryWords = [todayWords[1], todayWords[3], todayWords[2], todayWords[0], todayWords[4]]
export const longWords = [
  [...words].sort((a, b) => b.greek.length - a.greek.length)[0],
  [...words].sort((a, b) => b.russian.length - a.russian.length)[0],
  [...words].filter(word => !/\s/.test(word.greek)).sort((a, b) => b.greek.length - a.greek.length)[0],
]
export const dictionaryWords = [...new Map(
  [...todayWords, ...newWords, ...longWords].map(word => [word.greek, word]),
).values()]

export const frequencies = [
  { id: 'often', label: 'Чаще', detail: 'Сокращённый интервал' },
  { id: 'normal', label: 'Обычно', detail: 'Стандартный интервал' },
  { id: 'rare', label: 'Реже', detail: 'Увеличенный интервал' },
  { id: 'paused', label: 'Не повторять', detail: 'Исключить из автоматического плана' },
] as const
export type Frequency = typeof frequencies[number]['id']

export const trainerQuestions = trainerFillGapQuestions.filter(question =>
  ['pronouns-you-home', 'pronouns-we-here', 'pronouns-she-home', 'genitive-our-house', 'pronouns-i-from-greece'].includes(question.id),
)
