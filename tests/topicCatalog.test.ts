import assert from 'node:assert/strict'
import { test } from 'node:test'
import { words } from '../src/data/words.ts'
import { DAY_MS } from '../src/lib/dailyStudy.ts'
import { buildStudyThemes, emptyCollections, type StudyTheme } from '../src/lib/studyCollections.ts'
import { groupCategories, indexTopicWords, searchTopics } from '../src/lib/topicCatalog.ts'
import { normalizeSearchText } from '../src/lib/searchNormalization.ts'
import { topicStats } from '../src/lib/topicStats.ts'
import type { WordFrequency } from '../src/lib/wordPreferences.ts'

const categoryThemes = buildStudyThemes(words, emptyCollections())
const makeTheme = (name: string, ids: string[], priority: StudyTheme['priority'] = 'normal'): StudyTheme => ({
  key: `collection:${name}`, id: name, name, kind: 'collection', ids: new Set(ids), priority,
})

test('All 47 categories appear exactly once in the seven catalog groups', () => {
  const groups = groupCategories(categoryThemes)
  assert.deepEqual(groups.map(group => group.id), ['communication', 'people', 'everyday', 'travel', 'language', 'description', 'leisure'])
  const categories = groups.flatMap(group => group.categories.map(theme => theme.id))
  assert.equal(categories.length, 47)
  assert.deepEqual(categories.slice().sort(), [...new Set(words.map(word => word.category))].sort())
  for (const group of groups) {
    const names = group.categories.map(theme => theme.name)
    assert.deepEqual(names, names.slice().sort(new Intl.Collator('ru').compare))
    assert.equal(group.total, words.filter(word => group.categories.some(theme => theme.id === word.category)).length)
  }
})

test('An unknown category falls back to the last group without changing the existing theme', () => {
  const unknown: StudyTheme = { ...categoryThemes[0], key: 'category:Новое', id: 'Новое', name: 'Новое' }
  const group = groupCategories([...categoryThemes, unknown]).at(-1)
  assert.equal(group?.name, 'Другие категории')
  assert.equal(group?.categories[0], unknown)
})

test('Search folds case, whitespace, ё and Greek accents, and puts names first without duplicates', () => {
  const word = words.find(item => item.greek === 'περιμένω')!
  const byName = makeTheme('всё   о слове ждать', [word.greek])
  const byWord = makeTheme('Материал с урока', [word.greek])
  const index = indexTopicWords(words)
  const list = [byWord, byName, byWord, byName]

  assert.deepEqual(searchTopics(list, 'ЖДАТЬ', index), [{ theme: byName }, { theme: byWord, matchedWords: 1 }])
  assert.deepEqual(searchTopics(list, 'ВСЕ   О СЛОВЕ', index).map(match => match.theme), [byName])
  assert.deepEqual(searchTopics(list, 'ΠΕΡΙΜΕΝΩ', index).map(match => match.matchedWords), [1, 1])
  assert.deepEqual(searchTopics(list, '  ', index), [])
  assert.deepEqual(searchTopics(list, 'нет такого', index), [])
})

test('Transliteration queries find real categories and a personal topic with or without stress marks', () => {
  const personal = makeTheme('Слова с урока', ['περιμένω', 'καλημέρα', 'ευχαριστώ'])
  const topics = [...categoryThemes, personal, personal]
  const index = indexTopicWords(words)
  const cases = [
    ['пэримэно', 'Глаголы'],
    ['ПЭРИМЭНО', 'Глаголы'],
    ['пэримэ́но', 'Глаголы'],
    ['калимэра', 'Приветствия'],
    ['эфхаристо', 'Вежливые слова'],
  ] as const

  for (const [query, category] of cases) {
    assert.deepEqual(searchTopics(topics, query, index).map(({ theme, matchedWords }) => [theme.key, matchedWords]), [
      [`category:${category}`, 1], [personal.key, 1],
    ], query)
  }
})

test('Search folds Greek final sigma and preserves the Cyrillic breve', () => {
  assert.equal(normalizeSearchText('ΦΊΛΟΣ'), normalizeSearchText('φιλοσ'))
  assert.equal(normalizeSearchText('И\u0306'), 'й')
  assert.notEqual(normalizeSearchText('й'), normalizeSearchText('и'))
})

test('Topic totals exclude paused and unfinished words from fresh, and use effective schedules for due', () => {
  const now = 15 * DAY_MS
  const topic = makeTheme('Отложенная тема', ['fresh', 'paused-new', 'introduced', 'often', 'rare', 'paused-due', 'regular'], 'later')
  const field = (value: WordFrequency) => ({ value, at: now - 1, revision: '00000000-0000-4000-8000-000000000001' })
  const review = (elapsed: number) => ({
    dueAt: now + (8 - elapsed) * DAY_MS, lastReviewedAt: now - elapsed * DAY_MS, intervalDays: 8, lapses: 0, repetitions: 2,
  })
  const progress = { often: review(5), rare: review(9), 'paused-due': review(11), regular: review(8) }
  const prefs = {
    'paused-new': { frequency: field('paused') }, 'paused-due': { frequency: field('paused') },
    often: { frequency: field('often') }, rare: { frequency: field('rare') },
  }
  assert.deepEqual(topicStats([topic], progress, { introduced: now }, prefs, now).get(topic.key),
    { total: 7, due: 2, fresh: 1, paused: 2 })
  assert.deepEqual(topicStats([topic], progress, { introduced: now }, {}, now).get(topic.key),
    { total: 7, due: 3, fresh: 2, paused: 0 })
})
