import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DAY_MS, completedReviews, dailyAvailability, defaultStudySettings, planWordIds, prioritizeReviews, studyDay,
} from '../src/lib/dailyStudy.ts'
import { nextInterval, type WordProgress, type ReviewRating } from '../src/lib/studyRules.ts'
import {
  effectiveInterval, effectiveSchedule, formatPreferenceDue, mergeWordPreference, nextPreferenceField, pendingPreferenceChanges, wordFrequency,
  type WordFrequency, type WordPreference, type WordPreferences,
} from '../src/lib/wordPreferences.ts'
import {
  cacheLoadedWordPreferences, hasLoadedWordPreferences, readWordPreferences,
  wordPreferenceStorageKey, writeWordPreferences,
} from '../src/lib/wordPreferenceStorage.ts'
import { preferencesFromCloud, synchronizePreferences, type WordPreferenceRow } from '../src/lib/wordPreferenceSync.ts'

const now = Date.parse('2026-11-30T10:00:00Z')
const settings = defaultStudySettings('Asia/Nicosia')
const uuid = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const field = <T>(value: T, n = 1) => nextPreferenceField(value, undefined, now + n, uuid(n))
const preference = (frequency: WordFrequency): WordPreference => ({ frequency: field(frequency) })

function progress(intervalDays: number, lastReviewedAt = now - 30 * DAY_MS): WordProgress {
  return { intervalDays, lastReviewedAt, dueAt: lastReviewedAt + (intervalDays ? intervalDays * DAY_MS : 600_000),
    repetitions: intervalDays ? 3 : 0, lapses: intervalDays ? 0 : 1 }
}

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value) },
    removeItem: (key) => { values.delete(key) },
    key: (index) => [...values.keys()][index] ?? null,
    clear: () => values.clear(),
  }
}

test('Study 2.2 effective interval matches every requested example and preserves the ten-minute retry', () => {
  for (const [base, often, rare] of [[0, 0, 0], [1, 1, 1], [3, 2, 3], [7, 4, 14], [14, 7, 28], [30, 15, 60], [200, 100, 365], [365, 183, 365]]) {
    assert.equal(effectiveInterval(base, 'often'), often)
    assert.equal(effectiveInterval(base, 'normal'), base)
    assert.equal(effectiveInterval(base, 'rare'), rare)
    assert.equal(effectiveInterval(base, 'paused'), null)
  }
  const again = progress(0, now)
  for (const frequency of ['often', 'normal', 'rare'] as const) {
    assert.deepEqual(effectiveSchedule(again, frequency), { intervalDays: 0, dueAt: now + 600_000 })
  }
  assert.equal(effectiveSchedule(again, 'paused'), null)
})

test('Study 2.2 preserves legacy due dates and restores the base schedule after a reset', () => {
  const legacy = { ...progress(14, now - 5 * DAY_MS), dueAt: now + 10 * DAY_MS }
  const snapshot = { ...legacy }
  assert.equal(effectiveSchedule(legacy, 'normal')?.dueAt, legacy.dueAt)
  assert.equal(effectiveSchedule(legacy, 'often')?.dueAt, now + 2 * DAY_MS)
  assert.equal(effectiveSchedule(legacy, 'rare')?.dueAt, now + 23 * DAY_MS)
  assert.equal(effectiveSchedule(legacy, 'normal')?.dueAt, snapshot.dueAt)
  const short = { ...legacy, intervalDays: 3 }
  assert.equal(effectiveSchedule(short, 'rare')?.dueAt, legacy.dueAt)
  assert.deepEqual(legacy, snapshot)
})

test('Study 2.2 frequency menu previews the time remaining from existing progress', () => {
  const word = progress(14, now - 5 * DAY_MS)
  assert.equal(formatPreferenceDue(word, 'often', now), '2 дня')
  assert.equal(formatPreferenceDue(word, 'normal', now), '9 дней')
  assert.equal(formatPreferenceDue(word, 'rare', now), '23 дня')
  assert.equal(formatPreferenceDue(word, 'paused', now), null)
  assert.equal(formatPreferenceDue(word, 'often', now + 2 * DAY_MS), '0 дней')
  assert.equal(formatPreferenceDue(word, 'often', now + 3 * DAY_MS), '0 дней')
  assert.equal(formatPreferenceDue(word, 'often', now + DAY_MS - 60_000), '2 дня')
  assert.equal(formatPreferenceDue(progress(0, now), 'rare', now), '10 мин')
})

test('Study 2.2 rating previews and schedules use the same calculation without feedback into SRS', () => {
  for (const mode of ['often', 'normal', 'rare'] as const) {
    for (const rating of ['again', 'hard', 'good', 'easy'] as ReviewRating[]) {
      const old = progress(10)
      const base = nextInterval(rating, old.intervalDays)
      const recorded = progress(base, now)
      assert.equal(effectiveSchedule(recorded, mode)?.intervalDays, effectiveInterval(base, mode))
      assert.equal(effectiveSchedule(recorded, mode)?.dueAt, now + (base ? effectiveInterval(base, mode)! * DAY_MS : 600_000))
      assert.equal(nextInterval('good', old.intervalDays), 22)
      assert.equal(recorded.intervalDays, base)
    }
  }
})

test('Study 2.2 excludes paused words from all automatic pools and preserves completed work and first reveals', () => {
  const yesterday = now - DAY_MS
  const bases = { due: progress(7), learned: progress(30), retry: progress(0, now - 600_001) }
  const introductions = { unfinished: now, due: yesterday, learned: yesterday }
  const ids = ['unseen', 'due', 'learned', 'retry', 'unfinished', 'active']
  const preferences = Object.fromEntries(ids.slice(0, 5).map(id => [id, preference('paused')]))
  const recorded = [{ id: uuid(1), wordId: 'due', at: now - 1000, day: studyDay(now, settings.timeZone), kind: 'primary' as const }]
  const done = completedReviews(recorded, studyDay(now, settings.timeZone), settings.timeZone, introductions)
  const plan = dailyAvailability(ids, bases, introductions, done, settings, 10, now, preferences)
  assert.deepEqual(plan.primary, [])
  assert.deepEqual(plan.retries, [])
  assert.deepEqual(plan.unfinished, [])
  assert.deepEqual(plan.fresh, ['active'])
  assert.equal(plan.due, 0)
  assert.equal(plan.remainingReviews, 39)
  assert.equal(plan.newCount, 1)
  assert.equal(bases.learned.intervalDays, 30)
  assert.equal(recorded.length, 1)
  const restored = dailyAvailability(ids, bases, introductions, done, settings, 0, now, { ...preferences, learned: preference('normal') })
  assert.deepEqual(planWordIds('review', restored, bases, now, { ...preferences, learned: preference('normal') }), ['learned'])
})

test('Study 2.2 picks unfinished, explicitly queued, often, normal, and rare words in deterministic order', () => {
  const ids = ['regular', 'rare', 'second', 'often', 'first', 'older', 'hidden', 'second', 'opened']
  const preferences = {
    first: { priority: field(now - 300) }, second: { priority: field(now - 200) },
    older: { priority: field(now - 400) }, often: preference('often'), rare: preference('rare'),
    hidden: { ...preference('paused'), priority: field(now - 500) }, opened: { priority: field(now - 600) },
  }
  const introductions = { opened: now - DAY_MS }
  const withLimit = (newLimit: number) => dailyAvailability(ids, {}, introductions, new Set(), { ...settings, newLimit }, 0, now, preferences)
  assert.deepEqual(planWordIds('new', withLimit(6), {}, now, preferences), ['opened', 'older', 'first', 'second', 'often', 'regular', 'rare'])
  assert.deepEqual(planWordIds('new', withLimit(2), {}, now, preferences), ['opened', 'older', 'first'])
  const afterCancel = { ...preferences, older: { priority: field(null, 2) } }
  const withoutOlder = dailyAvailability(ids, {}, introductions, new Set(), { ...settings, newLimit: 2 }, 0, now, afterCancel)
  assert.deepEqual(withoutOlder.fresh, ['first', 'second'])
})

test('Study 2.2 adaptive budget uses active due dates and retains reserved old reviews even with a frequency boost', () => {
  const ids = Array.from({ length: 100 }, (_, index) => `word-${index}`)
  const bases = Object.fromEntries(ids.map(id => [id, progress(14)]))
  const preferences = Object.fromEntries(ids.slice(0, 80).map(id => [id, preference('paused')]))
  const inputs = [...ids, 'queued']
  const prioritized = { ...preferences, queued: { priority: field(now) } }
  assert.equal(dailyAvailability(inputs, bases, {}, new Set(), settings, 0, now, { queued: prioritized.queued }).newPaused, true)
  const available = dailyAvailability(inputs, bases, {}, new Set(), settings, 0, now, prioritized)
  assert.equal(available.due, 20)
  assert.deepEqual(available.fresh, ['queued'])

  const dated = { often: progress(14, now - 8 * DAY_MS), rare: progress(7, now - 9 * DAY_MS), old: progress(60, now - 140 * DAY_MS) }
  const frequencies = { often: preference('often'), rare: preference('rare') }
  const eligible = dailyAvailability(Object.keys(dated), dated, {}, new Set(), settings, 0, now, frequencies)
  assert.deepEqual(eligible.primary, ['often', 'old'])
  assert.deepEqual(prioritizeReviews(eligible.primary, dated, 2, now, frequencies), ['old', 'often'])
})

test('Study 2.2 recalculates active repeats across midnight using the account calendar', () => {
  const assessment = Date.parse('2026-11-30T21:40:00Z')
  const due = progress(0, assessment)
  const before = Date.parse('2026-11-30T21:59:59Z')
  const after = before + 1000
  const prefs = { one: preference('rare') }
  const available = (at: number) => dailyAvailability(['one'], { one: due }, {}, new Set(), settings, 0, at, prefs)
  assert.deepEqual(available(before).retries, ['one'])
  assert.deepEqual(available(after).primary, ['one'])
})

test('Study 2.2 persists independent account scopes, explicit resets, and ignores invalid fields', () => {
  const storage = memoryStorage()
  const first = { word: { frequency: field('normal', 10), priority: field(null, 11) } } satisfies WordPreferences
  const second = { word: preference('rare') }
  writeWordPreferences(storage, 'first', first)
  writeWordPreferences(storage, 'second', second)
  writeWordPreferences(storage, null, { word: preference('often') })
  assert.deepEqual(readWordPreferences(storage, 'first'), first)
  assert.equal(wordFrequency(readWordPreferences(storage, 'second'), 'word'), 'rare')
  assert.equal(wordFrequency(readWordPreferences(storage, null), 'word'), 'often')
  assert.deepEqual(readWordPreferences(storage, 'missing'), {})
  writeWordPreferences(storage, 'first', { word: { frequency: { value: 'invalid', at: 0, revision: 'bad' } } } as unknown as WordPreferences)
  assert.deepEqual(readWordPreferences(storage, 'first'), {})
})

test('Study 2.2 combines independent edits, uses a deterministic frequency version, and never restores an older reset', () => {
  const queued = { priority: field(now - 20, 2) }
  const paused = { frequency: field('paused', 4) } satisfies WordPreference
  const reset = { frequency: field('normal', 8), priority: field(null, 9) } satisfies WordPreference
  assert.deepEqual(mergeWordPreference(paused, queued), { ...paused, ...queued })
  const merged = mergeWordPreference(reset, { ...paused, ...queued })
  assert.deepEqual(merged, reset)
  const tie = { frequency: { value: 'rare', at: paused.frequency.at, revision: uuid(50) } } satisfies WordPreference
  assert.equal(mergeWordPreference(tie, paused).frequency?.value, 'rare')
  assert.equal(mergeWordPreference(paused, tie).frequency?.value, 'rare')
  assert.equal(pendingPreferenceChanges({ word: { ...paused, ...queued } }, { word: paused })[0][1].frequency, undefined)
  assert.equal(mergeWordPreference(queued, { priority: { ...queued.priority, value: null } }).priority?.value, null)
})

test('Study 2.2 distinguishes a confirmed empty cloud cache from local edits and keeps it scoped to the account', () => {
  const storage = memoryStorage()
  assert.equal(hasLoadedWordPreferences(storage, 'first'), false)
  writeWordPreferences(storage, 'first', { word: preference('often') })
  assert.equal(hasLoadedWordPreferences(storage, 'first'), false)

  assert.equal(cacheLoadedWordPreferences(storage, 'second', {}), true)
  assert.deepEqual(readWordPreferences(storage, 'second'), {})
  assert.equal(hasLoadedWordPreferences(storage, 'second'), true)
  assert.equal(hasLoadedWordPreferences(storage, 'first'), false)
  storage.removeItem(wordPreferenceStorageKey('second'))
  assert.equal(hasLoadedWordPreferences(storage, 'second'), false)
  assert.equal(cacheLoadedWordPreferences(undefined, 'second', {}), false)
})

test('Study 2.2 confirms a successful read before upload and ignores failed reads and superseded accounts', async () => {
  const storage = memoryStorage()
  const local = { word: preference('often') }
  let active = true
  const options = (id: string) => ({
    isActive: () => active,
    async read(): Promise<WordPreferenceRow[]> { return [] },
    async send(): Promise<WordPreferenceRow[]> { throw Error('upload unavailable') },
    reconcile: () => local,
    onLoaded(preferences: WordPreferences) { cacheLoadedWordPreferences(storage, id, preferences) },
  })

  await assert.rejects(synchronizePreferences({ ...options('missing'), async read() { throw Error('missing table') } }), /missing table/)
  assert.equal(hasLoadedWordPreferences(storage, 'missing'), false)
  await synchronizePreferences({ ...options('previous'), async read() { active = false; return [] } })
  assert.equal(hasLoadedWordPreferences(storage, 'previous'), false)

  active = true
  await assert.rejects(synchronizePreferences(options('current')), /upload unavailable/)
  assert.equal(hasLoadedWordPreferences(storage, 'current'), true)
  const cached = readWordPreferences(storage, 'current').word
  assert.deepEqual(cached.frequency, local.word.frequency)
  assert.equal(cached.priority, undefined)
})

test('Study 2.2 sync skips an inactive account, retries an offline upload, and idempotently merges two devices', async () => {
  let cloud: WordPreferences = {}
  let online = false
  let sent = 0
  let first: WordPreferences = { word: preference('often') }
  let second: WordPreferences = { word: { priority: field(now, 2) } }
  const row = (id: string, item: WordPreference): WordPreferenceRow => ({
    word_id: id, frequency: item.frequency?.value ?? null, frequency_updated_ms: item.frequency?.at ?? null,
    frequency_revision: item.frequency?.revision ?? null, priority_queued_ms: item.priority?.value ?? null,
    priority_updated_ms: item.priority?.at ?? null, priority_revision: item.priority?.revision ?? null,
  })
  const transport = (device: 'first' | 'second', isActive = () => true) => ({
    isActive,
    async read() { return Object.entries(cloud).map(([id, item]) => row(id, item)) },
    async send(rows: WordPreferenceRow[]) {
      if (!online) throw Error('offline')
      sent += rows.length
      for (const [id, entry] of Object.entries(preferencesFromCloud(rows))) cloud = { ...cloud, [id]: mergeWordPreference(cloud[id], entry) }
      return rows.map((item) => row(item.word_id, cloud[item.word_id]))
    },
    reconcile(remote: WordPreferences) {
      const local = device === 'first' ? first : second
      const result = { word: remote.word ? mergeWordPreference(local.word, remote.word) : local.word }
      if (device === 'first') first = result
      else second = result
      return result
    },
  })
  await assert.rejects(synchronizePreferences(transport('first')), /offline/)
  assert.equal(first.word.frequency?.value, 'often')
  online = true
  await synchronizePreferences(transport('first'))
  await synchronizePreferences(transport('second'))
  await synchronizePreferences(transport('first'))
  assert.deepEqual(first, second)
  assert.deepEqual(first, cloud)
  assert.equal(sent, 2)
  await synchronizePreferences(transport('second', () => false))
  assert.equal(sent, 2)
})
