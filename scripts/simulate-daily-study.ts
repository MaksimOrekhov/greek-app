import assert from 'node:assert/strict'
import { DAY_MS, dailyAvailability, defaultStudySettings, planWordIds } from '../src/lib/dailyStudy.ts'
import { defaultDictionaryFilters, matchingDictionaryEntries } from '../src/lib/dictionaryFilters.ts'
import { buildStudyThemes, effectiveThemePriorities, emptyCollections, mergeCollections, type CollectionSnapshot } from '../src/lib/studyCollections.ts'
import { pendingCollectionRows, synchronizeCollections } from '../src/lib/studyCollectionSync.ts'
import { nextInterval, selectSessionWords, type IntroductionsByWord, type ProgressByWord, type ReviewRating } from '../src/lib/studyRules.ts'
import { effectiveSchedule, wordFrequency, type WordFrequency, type WordPreferences } from '../src/lib/wordPreferences.ts'

const FIRST_DAY = Date.UTC(2026, 0, 1, 8)
const scenarios = [
  { name: 'regular', breakDays: 0, seen: .2, failure: .12, limit: 30, fresh: 5, capacity: 36 },
  { name: 'miss-2', breakDays: 2, seen: .2, failure: .12, limit: 30, fresh: 5, capacity: 36 },
  { name: 'miss-7', breakDays: 7, seen: .2, failure: .12, limit: 30, fresh: 5, capacity: 36 },
  { name: 'miss-21', breakDays: 21, seen: .2, failure: .12, limit: 30, fresh: 5, capacity: 36 },
  { name: 'backlog', breakDays: 0, seen: .7, failure: .12, limit: 30, fresh: 5, capacity: 250 },
  { name: 'high-lapse', breakDays: 0, seen: .5, failure: .45, limit: 30, fresh: 5, capacity: 36 },
  { name: 'zero-new', breakDays: 0, seen: .5, failure: .12, limit: 60, fresh: 0, capacity: 70 },
  { name: 'low-goal', breakDays: 0, seen: .5, failure: .12, limit: 10, fresh: 5, capacity: 36 },
]
type Scenario = typeof scenarios[number]
type Model = 'previous' | 'adaptive' | 'fixed'

// A stable word/attempt score keeps each rating sequence identical across policies.
function sample(seed: number, n: number) {
  let value = Math.imul(seed + 1779033703, 3432918353) ^ Math.imul(n + 1, 2246822519)
  value = Math.imul(value ^ (value >>> 16), 3266489917)
  return ((value ^ (value >>> 13)) >>> 0) / 2 ** 32
}

function simulate(size: number, days: number, scenario: Scenario, model: Model, preferences: WordPreferences = {},
  themePriorities?: ReturnType<typeof effectiveThemePriorities>) {
  const ids = Array.from({ length: size }, (_, index) => String(index))
  const progress: ProgressByWord = {}
  const introductions: IntroductionsByWord = {}
  const attempts = new Map<string, number>()
  for (const id of ids.slice(0, Math.floor(size * scenario.seen))) {
    const word = Number(id)
    const interval = 1 + Math.floor(sample(word, 2) * 35)
    const signedAge = scenario.name === 'backlog' ? sample(word, 3) * 120 : sample(word, 3) * 30 - 12
    const dueAt = FIRST_DAY - Math.floor(signedAge) * DAY_MS
    progress[id] = { dueAt, intervalDays: interval, repetitions: 2, lapses: 0, lastReviewedAt: dueAt - interval * DAY_MS }
    introductions[id] = FIRST_DAY - 180 * DAY_MS
  }

  const settings = { ...defaultStudySettings('UTC'), reviewLimit: scenario.limit, newLimit: scenario.fresh, adaptive: model === 'adaptive' }
  let total = 0
  let peak = 0
  let reviews = 0
  let fresh = 0
  let dueEpisodes = 0
  let onTime = 0
  const dueByFrequency = { often: 0, normal: 0, rare: 0, paused: 0 }
  const onTimeByFrequency = { ...dueByFrequency }
  let introducedFromPriority = 0
  let introducedFromFocus = 0
  const dueAt = (id: string) => progress[id] && effectiveSchedule(progress[id], wordFrequency(preferences, id))?.dueAt
  const waiting = new Set<string>()
  for (let day = 0; day < days; day++) {
    const now = FIRST_DAY + day * DAY_MS
    const newDue = new Set(ids.filter((id) => (dueAt(id) ?? Infinity) <= now && !waiting.has(id)))
    dueEpisodes += newDue.size
    for (const id of newDue) {
      waiting.add(id)
      dueByFrequency[wordFrequency(preferences, id)]++
    }
    // Day 1 is observed in every scenario. Breaks begin on the second day.
    if (day > 0 && day <= scenario.breakDays) continue
    const seenToday = new Set<string>()
    let work = 0
    const rate = (id: string, at: number) => {
      if (work >= scenario.capacity) return
      const old = progress[id]
      if (old) {
        reviews++
        if (newDue.has(id) && waiting.has(id)) {
          onTime++
          onTimeByFrequency[wordFrequency(preferences, id)]++
        }
        waiting.delete(id)
      } else {
        introductions[id] = at
        fresh++
        if (preferences[id]?.priority?.value != null) introducedFromPriority++
        if (themePriorities?.get(id) === 'focus') introducedFromFocus++
      }
      const attempt = attempts.get(id) ?? 0
      attempts.set(id, attempt + 1)
      const score = sample(Number(id), 100 + attempt)
      const rating: ReviewRating = score < scenario.failure ? 'again'
        : score < scenario.failure + .14 ? 'hard' : score > .94 ? 'easy' : 'good'
      const intervalDays = nextInterval(rating, old?.intervalDays ?? 0)
      progress[id] = { lastReviewedAt: at, intervalDays, dueAt: at + (rating === 'again' ? 600_000 : intervalDays * DAY_MS),
        repetitions: rating === 'again' ? 0 : (old?.repetitions ?? 0) + 1, lapses: (old?.lapses ?? 0) + Number(rating === 'again') }
      work++
    }
    if (model === 'previous') {
      const selected = selectSessionWords(ids, progress, introductions, now, 10, 'today')
      const due = selected.filter((id) => progress[id])
        .sort((a, b) => sample(Number(a), day + 1000) - sample(Number(b), day + 1000))
      for (const id of [...due, ...selected.filter((id) => !progress[id])]) rate(id, now)
    } else {
      const plan = () => dailyAvailability(ids, progress, introductions, seenToday, settings, 0, now, preferences, { priorities: themePriorities })
      for (const id of planWordIds('review', plan(), progress, now, preferences)) {
        if (work >= scenario.capacity) break
        rate(id, now)
        seenToday.add(id)
      }
      for (const id of planWordIds('new', plan(), progress, now, preferences)) rate(id, now)
      for (const id of planWordIds('retry', plan(), progress, now, preferences)) rate(id, now)
    }
    total += work
    peak = Math.max(peak, work)
  }
  const end = FIRST_DAY + (days - 1) * DAY_MS
  const overdue = ids.flatMap(id => {
    const date = dueAt(id)
    return date !== undefined && date <= end ? [date] : []
  })
  const age = Math.floor(Math.max(0, ...overdue.map(date => (end - date) / DAY_MS)))
  const percentage = (rated: number, due: number) => due ? (100 * rated / due).toFixed(1) : '—'
  const metrics = [reviews, (total / days).toFixed(1), peak, overdue.length, fresh, age, percentage(onTime, dueEpisodes)]
  const deferredNew = ids.filter(id => !introductions[id] && themePriorities?.get(id) === 'later'
    && !['often', 'paused'].includes(wordFrequency(preferences, id)) && preferences[id]?.priority?.value == null).length
  return { metrics, onTimeOften: percentage(onTimeByFrequency.often, dueByFrequency.often),
    onTimeNormal: percentage(onTimeByFrequency.normal, dueByFrequency.normal), introducedFromPriority, introducedFromFocus, deferredNew }
}

if (process.argv.includes('--themes')) {
  const version = <T>(value: T, n: number) => ({
    value, at: FIRST_DAY + n, revision: '20000000-0000-4000-8000-' + String(n).padStart(12, '0'),
  })
  console.log('| Словарь | Дни | Профиль | Повторы | Оценок/день | Пик | Осталось | Новых | Возраст, д | Вовремя, % | Из focus | Отложено новых |')
  console.log('|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
  for (const size of [587, 1000, 2000]) {
    const vocabulary = Array.from({ length: size }, (_, id) => ({ greek: String(id), category: 'Категория ' + (id % 8) }))
    const snapshot = Array.from({ length: 24 }, (_, n) => version(n, n)).reduce<CollectionSnapshot>((data, { revision: id, value: n }) => {
      data.collections[id] = { name: version('Подборка ' + n, n), priority: version(n < 4 ? 'focus' : 'later', n) }
      data.words[id] = Object.fromEntries(vocabulary.filter(({ greek }) => Number(greek) % (n % 7 + 2) === n % (n % 7 + 2))
        .map(({ greek }) => [greek, version(true, n)]))
      return data
    }, emptyCollections())
    const themes = buildStudyThemes(vocabulary, snapshot)
    const bulkId = version('Весь словарь', 100).revision
    const bulk: CollectionSnapshot = { ...snapshot, collections: { ...snapshot.collections, [bulkId]: { name: version('Весь словарь', 100) } },
      words: { ...snapshot.words, [bulkId]: Object.fromEntries(vocabulary.map(({ greek }) => [greek, version(true, 100)])) } }
    const batches: number[] = []
    await synchronizeCollections({
      read: async () => pendingCollectionRows(snapshot, emptyCollections()), reconcile: remote => mergeCollections(bulk, remote),
      onLoaded: () => {}, isActive: () => true,
      send: async (kind, rows) => { if (kind === 'words') batches.push(rows.length) },
    })
    assert.equal(batches.length, Math.ceil(size / 100))
    assert.equal(batches.reduce((sum, count) => sum + count, 0), size)
    const priorities = effectiveThemePriorities(themes)
    const mixedPrefs: WordPreferences = Object.fromEntries(vocabulary.filter(({ category }) => category === 'Категория 0')
      .map(({ greek }) => [greek, { frequency: version('paused', 101) }]))
    const entries = vocabulary.map(word => ({ ...word, russian: '', transliteration: '', examples: [], partOfSpeech: [],
      status: 'new' as const, frequency: wordFrequency(mixedPrefs, word.greek), prioritized: false }))
    for (let turn = 0; turn < 200; turn++) {
      const theme = themes[turn % themes.length]
      const matches = matchingDictionaryEntries(entries, { ...defaultDictionaryFilters(), theme: theme.key }, '', theme.ids)
      assert.equal(matches.length, theme.ids.size)
    }
    const delayed = new Map(vocabulary.map(({ greek }) => [greek, 'later'] as const))
    for (const days of [30, 90]) {
      for (const [profile, map, prefs] of [
        ['normal', undefined, {}], ['overlap', priorities, {}], ['mixed', priorities, mixedPrefs], ['later', delayed, {}],
      ] as const) {
        const { metrics, introducedFromFocus, deferredNew } = simulate(size, days, scenarios[0], 'adaptive', prefs, map)
        if (profile === 'later') assert.equal(metrics[4], 0)
        console.log(`| ${[size, days, profile, ...metrics, introducedFromFocus, deferredNew].join(' | ')} |`)
      }
    }
    console.error(`${size} слов · ${themes.length} тем · 200 смен фильтров · ${batches.length} пакетов членства · ${Object.keys(mixedPrefs).length} исключённых слов`)
  }
} else if (process.argv.includes('--preferences')) {
  const profiles = [
    { name: 'normal', often: 0, rare: 0, paused: 0 },
    { name: 'often', often: .25, rare: 0, paused: 0 },
    { name: 'rare', often: 0, rare: .25, paused: 0 },
    { name: 'paused', often: 0, rare: 0, paused: .5 },
    { name: 'mixed', often: .2, rare: .2, paused: .25 },
  ]
  console.log('| Словарь | Дни | Профиль | Повторы | Оценок/день | Пик | Осталось | Новых | Возраст, д | Вовремя, % | Чаще вовремя, % | Обычно вовремя, % | Из очереди новых |')
  console.log('|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
  for (const size of [587, 1000, 2000]) {
    for (const days of [30, 90]) {
      for (const profile of profiles) {
        const preferences: WordPreferences = Object.fromEntries(Array.from({ length: size }, (_, id) => {
          const score = sample(id, 42)
          const value: WordFrequency = score < profile.often ? 'often' : score < profile.often + profile.rare ? 'rare'
            : score < profile.often + profile.rare + profile.paused ? 'paused' : 'normal'
          const at = FIRST_DAY - 600_000 + id
          const revision = '20000000-0000-4000-8000-' + String(id).padStart(12, '0')
          // The same first ten unseen words are explicitly selected in each profile.
          const priority = id >= Math.floor(size * scenarios[0].seen) && id < Math.floor(size * scenarios[0].seen) + 10
            ? { value: at, at, revision } : undefined
          return [String(id), { frequency: { value, at, revision }, priority }]
        }))
        const { metrics, onTimeOften, onTimeNormal, introducedFromPriority } = simulate(size, days, scenarios[0], 'adaptive', preferences)
        console.log(`| ${[size, days, profile.name, ...metrics, onTimeOften, onTimeNormal, introducedFromPriority].join(' | ')} |`)
      }
    }
  }
} else {
  console.log('| Словарь | Дни | Сценарий | Модель | Повторы | Оценок/день | Пик | Осталось | Новых | Возраст, д | Вовремя, % |')
  console.log('|---:|---:|---|---|---:|---:|---:|---:|---:|---:|---:|')
  for (const size of [200, 587, 1000, 2000]) {
    for (const days of [7, 30, 90]) {
      for (const scenario of scenarios) {
        for (const model of ['previous', 'adaptive', 'fixed'] as const) {
          console.log(`| ${[size, days, scenario.name, model, ...simulate(size, days, scenario, model).metrics].join(' | ')} |`)
        }
      }
    }
  }
}
