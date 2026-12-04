import assert from 'node:assert/strict'
import { test } from 'node:test'
import { words } from '../src/data/words.ts'
import { DAY_MS, completedReviews, dailyAvailability, defaultStudySettings, planWordIds, studyDay } from '../src/lib/dailyStudy.ts'
import { defaultDictionaryFilters, matchingDictionaryEntries } from '../src/lib/dictionaryFilters.ts'
import {
  buildStudyThemes, createThemeChange, effectiveThemePriorities, emptyCollections,
  mergeCollections, normalizeThemeName, parseCollections, type CollectionSnapshot, type ThemePriority,
} from '../src/lib/studyCollections.ts'
import { cacheLoadedCollections, hasLoadedCollections, readCollections, writeCollections } from '../src/lib/studyCollectionStorage.ts'
import { pendingCollectionRows, synchronizeCollections, type CollectionRows } from '../src/lib/studyCollectionSync.ts'
import { createPractice, practicePosition, practiceResult, ratePractice, repeatUnknown, restorePractice, shufflePractice } from '../src/lib/studyPractice.ts'
import { batchWordPreferenceChanges, mergeWordPreference, undoWordPreferenceChanges, type WordPreferences } from '../src/lib/wordPreferences.ts'
import type { ProgressByWord } from '../src/lib/studyRules.ts'

const now = Date.parse('2026-11-30T16:00:00Z')
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const field = <T>(value: T, n = 10) => ({ value, at: now + n, revision: uuid(n) })
const a = uuid(1)
const b = uuid(2)
const [first, second, third, fourth] = words.map(word => word.greek)
const settings = defaultStudySettings('Asia/Nicosia')
const day = studyDay(now, settings.timeZone)

function snapshot(): CollectionSnapshot {
  return { ...emptyCollections(),
    collections: { [a]: { name: field('Урок'), priority: field('focus') }, [b]: { name: field('Повторить'), priority: field('later') } },
    words: { [a]: { [first]: field(true), [second]: field(true) }, [b]: { [first]: field(true), [third]: field(true) } },
  }
}

function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() { return data.size },
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value) },
    removeItem: key => { data.delete(key) },
    key: index => [...data.keys()][index] ?? null,
    clear: () => data.clear(),
  }
}

test('Study 2.3 validates topic names, idempotent creation, and allows empty topics', () => {
  assert.equal(normalizeThemeName('   '), null)
  assert.equal(normalizeThemeName('я'.repeat(61)), null)
  assert.equal(normalizeThemeName('я'.repeat(60))?.length, 60)
  assert.equal(createThemeChange('not-a-uuid', 'Новая', now, uuid(20)), null)
  const first = createThemeChange(a, '  Новая  ', now, uuid(20))!
  const duplicate = mergeCollections(first, first)
  assert.equal(buildStudyThemes([], duplicate).length, 1)
  assert.equal(buildStudyThemes([], duplicate)[0].name, 'Новая')
  assert.equal(buildStudyThemes([], duplicate)[0].ids.size, 0)
})

test('Study 2.3 merges independent names, priorities, and membership versions', () => {
  const local = snapshot()
  const remote: CollectionSnapshot = { ...emptyCollections(), collections: {
    [a]: { name: field('Новый урок', 15), priority: field('later', 9) },
  }, words: { [a]: { [first]: field(false, 16), [fourth]: field(true, 14) } } }
  const merged = mergeCollections(local, remote)
  assert.equal(merged.collections[a].name.value, 'Новый урок')
  assert.equal(merged.collections[a].priority?.value, 'focus')
  assert.deepEqual([...buildStudyThemes(words, merged)[0].ids], [second, fourth])
  assert.equal(merged.words[b][first].value, true)
  assert.equal(mergeCollections(merged, snapshot()).words[a][first].value, false)
  assert.equal(mergeCollections(merged, { ...emptyCollections(), words: { [a]: { [first]: field(true, 20) } } }).words[a][first].value, true)
})

test('Study 2.3 keeps collection deletion ahead of offline renames and membership changes', () => {
  const local = snapshot()
  const deleted = mergeCollections(local, { ...emptyCollections(), collections: { [a]: { ...local.collections[a], deleted: field(true, 11) } } })
  const stale = snapshot()
  stale.collections[a].name = field('Переименовали офлайн', 40)
  stale.words[a][fourth] = field(true, 40)
  assert.equal(mergeCollections(deleted, stale).collections[a].deleted?.value, true)
  assert.equal(mergeCollections(deleted, stale).collections[a].name.value, 'Урок')
  assert.equal(mergeCollections(stale, deleted).words[a], undefined)
  assert.equal(mergeCollections(deleted, stale).words[b][first].value, true)
  assert.ok(buildStudyThemes(words, deleted).every(theme => theme.key !== `collection:${a}`))
})

test('Study 2.3 prioritizes focus over later across custom themes and built-in categories', () => {
  const data = snapshot()
  const category = words[0].category
  data.categories[category] = field('later')
  const themes = buildStudyThemes(words, data)
  const categories = themes.filter(theme => theme.kind === 'category')
  assert.equal(categories.length, new Set(words.map(word => word.category)).size)
  assert.ok(categories.find(theme => theme.id === category)?.ids.has(first))
  assert.equal(effectiveThemePriorities(themes).get(first), 'focus')
  assert.equal(effectiveThemePriorities(themes).get(third), 'later')
  data.collections[a].deleted = field(true, 11)
  assert.equal(effectiveThemePriorities(buildStudyThemes(words, data)).get(first), 'later')
})

test('Study 2.3 new-word hierarchy respects explicit priorities, paused and rare words, and prior reveals', () => {
  const ids = ['paused', 'deferred', 'rareFocus', 'normal', 'focus', 'oftenLater', 'chosenLater', 'opened']
  const priorities = new Map<string, ThemePriority>([
    ['paused', 'focus'], ['deferred', 'later'], ['rareFocus', 'focus'], ['focus', 'focus'],
    ['oftenLater', 'later'], ['chosenLater', 'later'], ['opened', 'later'],
  ])
  const preferences: WordPreferences = {
    paused: { frequency: field('paused'), priority: field(now - 1000) },
    rareFocus: { frequency: field('rare') },
    oftenLater: { frequency: field('often') },
    chosenLater: { priority: field(now - 500) },
  }
  const introductions = { opened: now - DAY_MS }
  const plan = dailyAvailability(ids, {}, introductions, new Set(), settings, 0, now, preferences, { priorities })
  assert.deepEqual(planWordIds('new', plan, {}, now, preferences), ['opened', 'chosenLater', 'oftenLater', 'focus', 'normal', 'rareFocus'])
  const deferred = dailyAvailability(['deferred'], {}, {}, new Set(), settings, 0, now, preferences, { priorities })
  assert.equal(deferred.newDeferred, true)
  assert.deepEqual(deferred.fresh, [])
  const explicit = dailyAvailability(ids, {}, introductions, new Set(), settings, 0, now, preferences, { priorities, ids: new Set(['deferred', 'paused']) })
  assert.deepEqual(explicit.fresh, ['deferred'])
})

test('Study 2.3 theme sessions share introductions, completed reviews and global adaptive backlog', () => {
  const due: ProgressByWord = Object.fromEntries(Array.from({ length: 31 }, (_, i) => [
    'review-' + i, { dueAt: now - 1000, intervalDays: 1, repetitions: 1, lapses: 0, lastReviewedAt: now - DAY_MS },
  ]))
  const ids = [...Object.keys(due), 'new-in-theme', 'outside']
  const openings = { outside: now }
  const reviews = [{ id: uuid(10), wordId: 'review-0', kind: 'primary' as const, at: now, day }]
  const complete = completedReviews(reviews, day, settings.timeZone, openings)
  const selection = { ids: new Set(['review-0', 'review-1', 'new-in-theme']) }
  const plan = dailyAvailability(ids, due, openings, complete, settings, 0, now, {}, selection)
  assert.equal(plan.remainingReviews, 29)
  assert.deepEqual(plan.primary, ['review-1'])
  assert.deepEqual(plan.retries, ['review-0'])
  assert.equal(plan.newCount, 1)
  assert.equal(plan.newPaused, true)
  assert.deepEqual(plan.fresh, [])
  assert.equal(due['review-0'].dueAt, now - 1000)
  const secondTheme = dailyAvailability(ids, due, openings, complete, { ...settings, newLimit: 1, adaptive: false }, 0, now,
    { 'review-1': { frequency: field('paused') } }, selection)
  assert.equal(secondTheme.primary.length, 0)
  assert.equal(secondTheme.remainingReviews, 29)
  assert.deepEqual(secondTheme.fresh, [])
})

test('Study 2.3 selects all matching dictionary results once and changes frequency without overwriting priority', () => {
  const entries = words.map(word => ({ ...word, status: 'new' as const, frequency: 'normal' as const, prioritized: false }))
  const filters = defaultDictionaryFilters()
  const selected = new Set(matchingDictionaryEntries(entries, filters, '').map(word => word.greek))
  assert.equal(selected.size, entries.length)
  const firstState: WordPreferences = { [first]: { priority: field(now - 1000) } }
  const change = batchWordPreferenceChanges(firstState, selected, { frequency: 'paused' }, now, () => uuid(101))
  assert.equal(change.undo.length, selected.size)
  assert.equal(change.patches[first].priority, undefined)
  const merged = mergeWordPreference(firstState[first], change.patches[first])
  assert.equal(merged.priority?.value, now - 1000)
  assert.equal(merged.frequency?.value, 'paused')
})

test('Study 2.3 intersects theme, transliteration search, status, frequency, and part of speech', () => {
  const [card, other] = words
  const entries = [
    { ...card, status: 'new' as const, frequency: 'often' as const, prioritized: true },
    { ...other, status: 'learning' as const, frequency: 'normal' as const, prioritized: false },
  ]
  const filters = { ...defaultDictionaryFilters(), theme: `collection:${uuid(1)}` as const, status: 'new' as const,
    partOfSpeech: card.partOfSpeech[0], frequency: 'priority' as const }
  assert.deepEqual(matchingDictionaryEntries(entries, filters, card.transliteration.toUpperCase(), new Set([card.greek])), [entries[0]])
  assert.deepEqual(matchingDictionaryEntries(entries, filters, card.transliteration, new Set([other.greek])), [])
  assert.deepEqual(matchingDictionaryEntries(entries, { ...filters, frequency: 'rare' }, card.transliteration, new Set([card.greek])), [])
  assert.deepEqual(matchingDictionaryEntries(entries, defaultDictionaryFilters(), ''), entries)
})

test('Study 2.3 bulk undo preserves newer remote edits and consumed priorities', () => {
  const changes = batchWordPreferenceChanges({}, [first, second], { frequency: 'often' }, now, () => uuid(100))
  const concurrent = { [first]: { frequency: field('rare', 1) }, [second]: changes.patches[second] }
  const undo = undoWordPreferenceChanges(concurrent, changes.undo, () => true)
  assert.ok(!undo[first])
  assert.equal(undo[second].frequency?.value, 'normal')
  assert.equal(mergeWordPreference(undo[second], concurrent[first]).frequency?.value, 'rare')
  const priority = batchWordPreferenceChanges({ [first]: { priority: field(now - 20) } }, [first],
    { priority: false }, now, () => uuid(200))
  assert.deepEqual(undoWordPreferenceChanges(priority.patches, priority.undo, () => false), {})
})

test('Study 2.3 free practice tracks local marks and retries only unknown words', () => {
  let state = createPractice([first, second, third, first])
  state = ratePractice(state, 'unknown')
  state = ratePractice(state, 'known')
  state = practicePosition(state, state.ids.length)
  assert.deepEqual(practiceResult(state), { total: 3, seen: 3, known: 1, unknown: 1, unrated: 1 })
  assert.deepEqual(repeatUnknown(state).ids, [first])
  assert.deepEqual(shufflePractice(createPractice([first, second, third]), () => 0).ids, [second, third, first])
})

test('Study 2.3 restores a saved practice position without resurrecting removed words', () => {
  const state = ratePractice(createPractice([first, second, third]), 'unknown')
  const restored = restorePractice(state, new Set([first, third]))!
  assert.equal(restored.ids[restored.position], third)
  assert.deepEqual(restored.seen, [first, third])
  assert.equal(restored.ratings[first], 'unknown')
  assert.equal(restorePractice({ ids: null }, new Set()), null)
})

test('Practice results count only the latest rating and distinguish unrated and unseen words', () => {
  const fourth = words[3].greek
  let state = createPractice([first, second, third, fourth])
  state = ratePractice(state, 'unknown')
  state = practicePosition(state, 0)
  state = ratePractice(state, 'known')
  state = practicePosition(state, 2)
  state = practicePosition(state, state.ids.length)
  assert.deepEqual(practiceResult(state), { total: 4, seen: 3, known: 1, unknown: 0, unrated: 2 })
  assert.deepEqual(repeatUnknown(state, new Set(state.ids)).ids, [])
})

test('Practice retries intersect explicit unknown ratings with current eligibility', () => {
  let state = createPractice([first, second, third])
  state = ratePractice(state, 'unknown')
  state = ratePractice(state, 'unknown')
  state = practicePosition(state, state.ids.length)
  assert.deepEqual(repeatUnknown(state, new Set([second, third])), createPractice([second]))
  const restored = restorePractice(state, new Set([second, third]))!
  assert.equal(restored.position, restored.ids.length)
  assert.deepEqual(practiceResult(restored), { total: 2, seen: 2, known: 0, unknown: 1, unrated: 1 })
})

test('Study 2.3 storage distinguishes trusted empty, local-only, guest and isolated accounts', () => {
  const storage = memoryStorage()
  writeCollections(storage, 'first', snapshot())
  assert.equal(hasLoadedCollections(storage, 'first'), false)
  assert.equal(cacheLoadedCollections(storage, 'second', emptyCollections()), true)
  assert.equal(hasLoadedCollections(storage, 'second'), true)
  assert.deepEqual(readCollections(storage, 'second'), emptyCollections())
  assert.equal(Object.keys(readCollections(storage, null).collections).length, 0)
  assert.equal(Object.keys(readCollections(storage, 'first').collections).length, 2)
  assert.deepEqual(parseCollections({ collections: { invalid: null } }), emptyCollections())
})

test('Study 2.3 sync batches full-dictionary memberships and cancels before merging an old account response', async () => {
  const local = snapshot()
  local.words[a] = Object.fromEntries(words.map(word => [word.greek, field(true)]))
  const empty: CollectionRows = { collections: [], words: [], categories: [] }
  const sizes: [string, number][] = []
  let loaded = false
  await synchronizeCollections({
    async read() { return empty },
    async send(kind, rows) { sizes.push([kind, rows.length]) },
    reconcile: () => local,
    onLoaded() { loaded = true },
    isActive: () => true,
  })
  assert.equal(loaded, true)
  const membershipCount = words.length + 2
  const fullBatches = Array.from({ length: Math.floor(membershipCount / 100) }, () => ['words', 100])
  const finalBatch = membershipCount % 100 ? [['words', membershipCount % 100]] : []
  assert.deepEqual(sizes, [['collections', 2], ...fullBatches, ...finalBatch])
  assert.equal(pendingCollectionRows(local, local).words.length, 0)
  let active = true
  await synchronizeCollections({
    async read() { active = false; return empty },
    async send() { assert.fail() },
    reconcile() { assert.fail() },
    onLoaded() { assert.fail() },
    isActive: () => active,
  })
})
