import type { WordCard } from '../data/words.ts'
import type { StudyTheme } from './studyCollections.ts'

const groupDefinitions = [
  { id: 'communication', name: 'Общение', categories: ['Общение', 'Вежливые слова', 'Приветствия', 'Знакомство', 'Выражения', 'Полезные слова', 'Вопросительные слова'] },
  { id: 'people', name: 'Люди и семья', categories: ['Люди', 'Семья', 'Профессии', 'Национальности'] },
  { id: 'everyday', name: 'Повседневная жизнь', categories: ['Еда и семья', 'Еда и напитки', 'Дом', 'Предметы', 'Одежда', 'Покупки', 'Деньги', 'Повседневная жизнь'] },
  { id: 'travel', name: 'Город и путешествия', categories: ['Транспорт', 'В дороге', 'Место', 'Город', 'Места', 'Города', 'Путешествия', 'Страны', 'Языки и страны'] },
  { id: 'language', name: 'Язык и учёба', categories: ['Глаголы', 'Местоимения', 'Предлоги', 'Международные слова', 'Учёба', 'Языки'] },
  { id: 'description', name: 'Время и описание', categories: ['Время', 'Числа', 'Дни недели', 'Количество', 'Цвета', 'Прилагательные'] },
  { id: 'leisure', name: 'Досуг, природа и услуги', categories: ['Здоровье', 'Животные', 'Природа', 'Досуг', 'Спорт', 'Почта', 'Техника и медиа'] },
] as const

const other = { id: 'other', name: 'Другие категории' } as const
export type TopicGroupId = typeof groupDefinitions[number]['id'] | typeof other.id
const groupByCategory = new Map<string, TopicGroupId>(groupDefinitions.flatMap(group =>
  group.categories.map(category => [category, group.id] as const),
))
const russianOrder = new Intl.Collator('ru')

export function topicGroupId(category: string): TopicGroupId {
  return groupByCategory.get(category) ?? other.id
}

export function groupCategories(themes: readonly StudyTheme[]) {
  const members = new Map<TopicGroupId, StudyTheme[]>()
  for (const theme of themes) {
    if (theme.kind !== 'category') continue
    const key = topicGroupId(theme.id)
    const group = members.get(key)
    if (group) group.push(theme)
    else members.set(key, [theme])
  }
  return [...groupDefinitions, other].flatMap(({ id, name }) => {
    const categories = members.get(id)
    if (!categories) return []
    categories.sort((left, right) => russianOrder.compare(left.name, right.name))
    return [{ id, name, categories, total: categories.reduce((sum, theme) => sum + theme.ids.size, 0) }]
  })
}

export function normalizeTopicQuery(value: string) {
  return value.normalize('NFC').toLowerCase().replace(/ё/g, 'е').normalize('NFD')
    .replace(/\p{Script=Greek}\p{M}+/gu, letter => letter[0])
    .replace(/(?<=\p{Script=Cyrillic})\u0301/gu, '')
    .replace(/ς/g, 'σ').normalize('NFC').trim().replace(/\s+/gu, ' ')
}

export function indexTopicWords(words: readonly WordCard[]) {
  return new Map(words.map(word => [word.greek, [word.greek, word.russian, word.transliteration].map(normalizeTopicQuery)]))
}

export interface TopicMatch {
  theme: StudyTheme
  matchedWords?: number
}

export function searchTopics(themes: readonly StudyTheme[], query: string, wordIndex: ReturnType<typeof indexTopicWords>): TopicMatch[] {
  const needle = normalizeTopicQuery(query)
  if (!needle) return []
  const byName: TopicMatch[] = []
  const byWords: TopicMatch[] = []
  const seen = new Set<string>()
  for (const theme of themes) {
    if (seen.has(theme.key)) continue
    seen.add(theme.key)
    if (normalizeTopicQuery(theme.name).includes(needle)) {
      byName.push({ theme })
      continue
    }
    let matchedWords = 0
    for (const id of theme.ids) {
      if (wordIndex.get(id)?.some(text => text.includes(needle))) matchedWords++
    }
    if (matchedWords) byWords.push({ theme, matchedWords })
  }
  const alphabetical = (left: TopicMatch, right: TopicMatch) => russianOrder.compare(left.theme.name, right.theme.name)
  return [...byName.sort(alphabetical), ...byWords.sort(alphabetical)]
}

export function topicCount(count: number, forms: readonly [string, string, string]) {
  const singular = count % 10
  const teens = count % 100 >= 11 && count % 100 <= 14
  const word = !teens && singular === 1 ? forms[0] : !teens && singular >= 2 && singular <= 4 ? forms[1] : forms[2]
  return `${count} ${word}`
}

export const themeCount = (n: number) => topicCount(n, ['тема', 'темы', 'тем'])
export const wordCount = (n: number) => topicCount(n, ['слово', 'слова', 'слов'])
export const categoryCount = (n: number) => topicCount(n, ['категория', 'категории', 'категорий'])
