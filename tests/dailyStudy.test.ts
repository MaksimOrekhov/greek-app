import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import {
  DAY_MS, classifyReview, completedReviews, dailyAvailability, defaultStudySettings, isRetry, isStudySettings,
  latestStudySettings, mergeExtraBudget, nextExtraBudget, planWordIds, prioritizeReviews, shuffleRemaining,
  studyDay, type StudyReviewRecord, type StudySettings,
} from '../src/lib/dailyStudy.ts'
import { mergeStudyRecords, readExtraBudget, readPortion, readStudyReviews, readStudySettings,
  saveStudySettings, studyScopeKey, writeLocalValue } from '../src/lib/studyPlanStorage.ts'
import { syncDailyStudy, type StudyPlanTransport } from '../src/lib/studyPlanSync.ts'
import type { ProgressByWord } from '../src/lib/studyRules.ts'

const now = Date.parse('2026-11-30T10:00:00Z')
const settings = defaultStudySettings('Asia/Nicosia')
const day = studyDay(now, settings.timeZone)
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function due(size: number): ProgressByWord {
  return Object.fromEntries(Array.from({ length: size }, (_, i) => [`word-${i}`, {
    dueAt: now - (i + 1) * 60_000, intervalDays: i % 30, repetitions: 2, lapses: 0, lastReviewedAt: now - 40 * DAY_MS,
  }]))
}

function action(id: number, wordId: string, kind: StudyReviewRecord['kind'] = 'primary'): StudyReviewRecord {
  return { id: uuid(id), wordId, at: now, day, kind }
}

class MemoryStorage implements Storage {
  readonly items = new Map<string, string>()
  get length() { return this.items.size }
  key(index: number) { return [...this.items.keys()][index] ?? null }
  getItem(key: string) { return this.items.get(key) ?? null }
  removeItem(key: string) { this.items.delete(key) }
  setItem(key: string, value: string) { this.items.set(key, value) }
  clear() { this.items.clear() }
}

test('Study 2.1 validates defaults, steps, ranges, zero, and timezone names independently of storage', () => {
  assert.deepEqual({ reviewLimit: settings.reviewLimit, newLimit: settings.newLimit, adaptive: settings.adaptive },
    { reviewLimit: 30, newLimit: 5, adaptive: true })
  assert.equal(isStudySettings({ ...settings, reviewLimit: 200, newLimit: 0 }), true)
  for (const overrides of [{ reviewLimit: 9 }, { reviewLimit: 11 }, { reviewLimit: 205 },
    { newLimit: -1 }, { newLimit: 31 }, { newLimit: 0.5 }, { timeZone: 'unsupported-zone' },
    { adaptive: 'true' }, { updatedAt: Infinity }, { revision: 'bad' }]) {
    assert.equal(isStudySettings({ ...settings, ...overrides }), false)
  }
})

test('Study 2.1 settings, extra budget, journal and session cursor reload within their own scope', () => {
  const storage = new MemoryStorage()
  const guest = studyScopeKey(null)
  const first = studyScopeKey('first')
  const second = studyScopeKey('second')
  assert.equal(readStudySettings(undefined, first).reviewLimit, 30)
  storage.setItem(first + 'settings', 'broken-json')
  saveStudySettings(storage, first, { ...settings, newLimit: 0, updatedAt: now, revision: uuid(1) }, settings.timeZone)
  writeLocalValue(storage, first + 'extra:' + day, 10)
  const record = {
    ...action(2, 'word-0'), progress: { ...due(1)['word-0'], dueAt: now + DAY_MS,
      lastReviewedAt: now, introducedAt: now - 40 * DAY_MS, reviewId: uuid(2) },
  }
  writeLocalValue(storage, first + 'review:' + record.id, record)
  const portion = { day, mode: 'review', ids: ['word-0', 'word-1'], position: 1 }
  writeLocalValue(storage, first + 'portion', portion)
  assert.equal(readStudySettings(storage, first).newLimit, 0)
  assert.equal(readExtraBudget(storage, first, day), 10)
  assert.equal(readExtraBudget(storage, first, studyDay(now + DAY_MS, settings.timeZone)), 0)
  assert.deepEqual(readPortion(storage, first), portion)
  assert.deepEqual(readStudyReviews(storage, first).get(record.id), record)
  for (const scope of [guest, second]) {
    assert.equal(readStudySettings(storage, scope).newLimit, 5)
    assert.equal(readExtraBudget(storage, scope, day), 0)
    assert.equal(readPortion(storage, scope), null)
    assert.equal(readStudyReviews(storage, scope).size, 0)
  }
  storage.setItem(first + 'review:corrupt', JSON.stringify({ ...action(7, 'bad'), progress: { dueAt: 12 } }))
  assert.equal(readStudyReviews(storage, first).size, 1)
  writeLocalValue(storage, first + 'portion', { ...portion, ids: ['word-0', 'word-0'] })
  assert.equal(readPortion(storage, first), null)
})

test('Study 2.1 compares the remaining backlog and budget, with a strict greater-than rule', () => {
  for (const size of [0, 12, 30, 31, 100, 156, 200]) {
    const progress = due(size)
    const ids = [...Object.keys(progress), ...Array.from({ length: 10 }, (_, i) => `fresh-${i}`), 'opened']
    const introductions = { opened: now - DAY_MS }
    const compute = (values = settings, extra = 0) => dailyAvailability(ids, progress, introductions,
      new Set(), values, extra, now)
    const adaptive = compute()
    assert.equal(adaptive.due, size)
    assert.equal(adaptive.fresh.length, size <= 30 ? 5 : 0)
    assert.equal(planWordIds('review', adaptive, progress, now).length, Math.min(size, 30))
    assert.equal(planWordIds('new', adaptive, progress, now)[0], 'opened')
    assert.equal(compute({ ...settings, adaptive: false }).fresh.length, 5)
    assert.equal(compute({ ...settings, newLimit: 0 }).fresh.length, 0)
    assert.equal(compute(settings, 10).fresh.length, size <= 40 ? 5 : 0)
  }
})

test('Study 2.1 recalculates both remaining budgets without spending unopened slots or double-counting skipped cards', () => {
  const progress = due(40)
  const rated = new Set(Object.keys(progress).slice(0, 12))
  for (const id of rated) progress[id].dueAt = now + DAY_MS
  const ids = [...Object.keys(progress), 'opened', 'looked-at', 'next']
  const plan = (goal: number, extra: number) => dailyAvailability(ids, progress, { opened: now }, rated,
    { ...settings, reviewLimit: goal }, extra, now)
  assert.equal(plan(30, 0).primary.length, 28)
  assert.equal(plan(30, 0).remainingReviews, 18)
  assert.equal(plan(30, 0).newCount, 1)
  assert.equal(plan(30, 0).fresh.length, 0)
  assert.equal(plan(40, 0).fresh.length, 2)
  assert.deepEqual(plan(30, 10).fresh, ['looked-at', 'next'])
  assert.equal(plan(10, 0).remainingReviews, 0)
  assert.equal(nextExtraBudget(10, 0, 12), 12)
  assert.equal(nextExtraBudget(30, 10, 40), 20)
  assert.equal(mergeExtraBudget(10, 10), 10)
  assert.equal(mergeExtraBudget(20, 10), 20)
})

test('Study 2.1 counts real primary ratings once, excludes first-day words and merges duplicate deliveries', () => {
  const reviews = [
    action(1, 'word-0'), action(2, 'word-0'), action(3, 'word-1', 'retry'),
    action(4, 'word-2', 'initial'), action(5, 'word-3'), action(6, 'καφέ'), action(7, 'καφές'),
  ]
  const journal = mergeStudyRecords(reviews.slice(0, 3), [...reviews, reviews[0]])
  assert.equal(journal.size, 7)
  assert.deepEqual([...completedReviews(journal.values(), day, settings.timeZone, { 'word-3': now })], ['word-0', 'καφές'])
  const previous = due(1)['word-0']
  assert.equal(classifyReview(previous, undefined, day, settings.timeZone, false), 'primary')
  assert.equal(classifyReview(previous, undefined, day, settings.timeZone, true), 'retry')
  assert.equal(classifyReview(previous, now, day, settings.timeZone, false), 'retry')
  assert.equal(classifyReview(undefined, now, day, settings.timeZone, false), 'initial')
  const progress = { 'word-0': { ...previous, intervalDays: 0, lapses: 1, dueAt: now + 600_000 } }
  const plan = (at: number) => dailyAvailability(['word-0', 'viewed'], progress, { viewed: now }, new Set(['word-0']), settings, 0, at)
  assert.equal(plan(now).due, 0)
  assert.deepEqual(plan(now + 600_000).retries, ['word-0'])
  assert.deepEqual(plan(now + 600_000).unfinished, ['viewed'])
  assert.equal(plan(now + 600_000).primary.length, 0)
})

test('Study 2.1 uses the account calendar at midnight, during DST and when devices use different local zones', () => {
  const before = Date.parse('2026-11-30T21:59:59Z')
  const after = before + 1000
  assert.equal(studyDay(before, 'Asia/Nicosia'), '2026-11-30')
  assert.equal(studyDay(after, 'Asia/Nicosia'), '2026-12-01')
  assert.equal(studyDay(after, 'America/Los_Angeles'), '2026-11-30')
  const act = { ...action(1, 'word'), at: after }
  assert.equal(completedReviews([act], '2026-12-01', 'Asia/Nicosia', {}).size, 1)
  assert.equal(completedReviews([act], '2026-11-30', 'Asia/Nicosia', {}).size, 0)
  assert.equal(studyDay(Date.parse('2026-03-29T21:00:00Z'), settings.timeZone), '2026-03-30')
  assert.equal(studyDay(Date.parse('2026-10-25T21:00:00Z'), settings.timeZone), '2026-10-25')
})

test('Study 2.1 retries new and reviewed words on the same day without spending the main budget twice', () => {
  const introducedEarlier = now - DAY_MS
  const afterAgain = { intervalDays: 0, dueAt: now + 600_000, lastReviewedAt: now, repetitions: 0, lapses: 1 }
  const progress = { 'new-word': afterAgain, familiar: afterAgain }
  const introductions = { 'new-word': now, familiar: introducedEarlier }
  const firstReview = classifyReview(due(1)['word-0'], introducedEarlier, day, settings.timeZone, false)
  assert.equal(firstReview, 'primary')
  assert.equal(classifyReview(undefined, now, day, settings.timeZone, false), 'initial')
  assert.equal(classifyReview(afterAgain, now, day, settings.timeZone, false), 'retry')
  assert.equal(classifyReview(afterAgain, introducedEarlier, day, settings.timeZone, true), 'retry')
  const reviews = [action(1, 'familiar', firstReview), action(2, 'familiar', 'retry'), action(3, 'new-word', 'initial')]
  const counted = completedReviews(reviews, day, settings.timeZone, introductions)
  assert.deepEqual([...counted], ['familiar'])
  const available = (at: number) => dailyAvailability(Object.keys(progress), progress, introductions, counted, settings, 0, at)
  assert.deepEqual(available(now + 599_999).retries, [])
  assert.deepEqual(available(now + 600_000).retries, ['new-word', 'familiar'])
  assert.equal(available(now + 600_000).remainingReviews, 29)
})

test('Study 2.1 puts yesterday’s forgotten words back in the main plan after account midnight', () => {
  const ratedAt = Date.parse('2026-11-30T21:45:00Z')
  const midnight = Date.parse('2026-11-30T22:00:00Z')
  const afterAgain = { intervalDays: 0, dueAt: ratedAt + 600_000, lastReviewedAt: ratedAt, repetitions: 0, lapses: 1 }
  const progress = { 'word-0': afterAgain }
  const introductions = { 'word-0': ratedAt - DAY_MS }
  const cachedDeviceZone = 'America/Los_Angeles'
  assert.equal(studyDay(ratedAt, cachedDeviceZone), studyDay(midnight, cachedDeviceZone))
  const beforeDay = studyDay(midnight - 1, settings.timeZone)
  const afterDay = studyDay(midnight, settings.timeZone)
  assert.equal(isRetry(afterAgain, beforeDay, settings.timeZone), true)
  assert.equal(isRetry(afterAgain, afterDay, settings.timeZone), false)
  assert.equal(classifyReview(afterAgain, introductions['word-0'], afterDay, settings.timeZone, false), 'primary')
  const availability = (at: number) => dailyAvailability(['word-0'], progress, introductions, new Set(), settings, 0, at)
  assert.deepEqual(planWordIds('retry', availability(midnight - 1), progress, midnight - 1), ['word-0'])
  assert.deepEqual(planWordIds('retry', availability(midnight), progress, midnight), [])
  assert.deepEqual(planWordIds('review', availability(midnight), progress, midnight), ['word-0'])
})

test('Study 2.1 applies the review limit and adaptation to a backlog of previously forgotten words', () => {
  const progress = Object.fromEntries(Object.entries(due(100)).map(([id, item]) => [id, {
    ...item, intervalDays: 0, lapses: 1, repetitions: 0,
  }]))
  const availability = dailyAvailability([...Object.keys(progress), 'unseen'], progress, {}, new Set(), settings, 0, now)
  assert.equal(availability.primary.length, 100)
  assert.equal(availability.retries.length, 0)
  assert.equal(availability.newPaused, true)
  assert.deepEqual(availability.fresh, [])
  const portion = planWordIds('today', availability, progress, now)
  assert.equal(portion.length, 30)
  assert.ok(portion.every((id) => id in progress))
})

test('Study 2.1 reserves old cards and prioritizes vulnerable cards deterministically, including zero intervals', () => {
  const progress = due(200)
  Object.assign(progress, {
    oldest: { ...progress['word-0'], intervalDays: 365, dueAt: now - 100 * DAY_MS },
    weak: { ...progress['word-0'], intervalDays: 1, dueAt: now - DAY_MS, repetitions: 1, lapses: 1, lastReviewedAt: now - 2 * DAY_MS },
    zero: { ...progress['word-0'], intervalDays: 0, dueAt: now - DAY_MS },
    future: { ...progress['word-0'], dueAt: now + 1 },
  })
  const ids = Object.keys(progress)
  const selected = prioritizeReviews([...ids, 'oldest', 'missing'], progress, 10, now)
  assert.equal(selected.length, 10)
  assert.equal(new Set(selected).size, 10)
  assert.equal(selected[0], 'oldest')
  assert.ok(selected.includes('weak'))
  assert.ok(selected.includes('zero'))
  assert.ok(!selected.includes('future'))
  assert.deepEqual(prioritizeReviews([...ids].reverse(), progress, 10, now), selected)
  assert.equal(prioritizeReviews(ids, progress, 500, now).length, ids.length - 1)
  const alone = ['oldest', 'weak', 'future']
  assert.deepEqual(prioritizeReviews(alone, progress, 30, now), ['oldest', 'weak'])
})

test('Study 2.1 shuffles only remaining cards, preserving mode, cursor, and the daily count', () => {
  const portion = { day, mode: 'today' as const, ids: ['skipped', 'first', 'second', 'third'], position: 1 }
  const shuffled = shuffleRemaining(portion, () => 0.9999)
  assert.deepEqual(shuffled, { ...portion, ids: ['skipped', 'second', 'first', 'third'] })
  assert.deepEqual(portion.ids, ['skipped', 'first', 'second', 'third'])
  assert.equal(completedReviews([action(1, 'rated')], day, settings.timeZone, {}).size, 1)
})

test('Study 2.1 sync unions two devices, retries delivery after a lost response, and keeps the newest settings', async () => {
  let cloudSettings: StudySettings = settings
  let cloudBudget = 0
  const cloudJournal = new Map<string, StudyReviewRecord>()
  let loseResponse = true
  const transport: StudyPlanTransport = {
    async mergeSettings(incoming) {
      cloudSettings = { ...latestStudySettings(cloudSettings, incoming), timeZone: cloudSettings.timeZone }
      return cloudSettings
    },
    async mergeBudget(_day, incoming) { return cloudBudget = mergeExtraBudget(cloudBudget, incoming) },
    async sendReviews(rows) {
      for (const item of rows) if (!cloudJournal.has(item.review_id!)) cloudJournal.set(item.review_id!, {
        id: item.review_id!, wordId: item.word_id, at: Date.parse(item.last_reviewed_at), day: item.study_day, kind: item.kind,
      })
      if (loseResponse) { loseResponse = false; throw new Error('network lost after commit') }
    },
    async readReviews() { return [...cloudJournal.values()] },
  }
  const pending = (id: number, word: string) => ({
    ...action(id, word),
    progress: { ...due(1)['word-0'], reviewId: uuid(id), lastReviewedAt: now, introducedAt: now - DAY_MS },
  })
  function device(initial: StudySettings, journal: StudyReviewRecord[], budget: number) {
    let local = initial
    let extra = budget
    const records = new Map(journal.map((record) => [record.id, record]))
    return {
      records,
      get settings() { return local },
      get extra() { return extra },
      sync: (isActive = () => true) => syncDailyStudy({
        userId: 'owner', transport, now, isActive, settings: local, getBudget: () => extra, getReviews: () => records.values(),
        onSettings: (remote) => { local = { ...latestStudySettings(local, remote), timeZone: remote.timeZone } },
        onBudget: (_day, remote) => { extra = remote },
        onReviews: (items) => { for (const item of items) records.set(item.id, item) },
      }),
    }
  }
  const a = device({ ...settings, reviewLimit: 40, timeZone: 'UTC', updatedAt: 8, revision: uuid(1) },
    [pending(1, 'same'), pending(2, 'from-A')], 10)
  const b = device({ ...settings, reviewLimit: 10, updatedAt: 7, revision: uuid(2) },
    [pending(3, 'same'), pending(4, 'from-B')], 10)
  await assert.rejects(a.sync(), /network lost/)
  assert.ok(a.records.get(uuid(1))?.progress)
  await b.sync()
  await a.sync()
  assert.equal(cloudJournal.size, 4)
  assert.equal(completedReviews(a.records.values(), day, settings.timeZone, {}).size, 3)
  assert.deepEqual(new Set(a.records.keys()), new Set(b.records.keys()))
  assert.equal(b.settings.reviewLimit, 40)
  assert.equal(a.settings.timeZone, settings.timeZone)
  assert.equal(b.extra, 10)
  assert.equal(a.records.get(uuid(1))?.progress, undefined)
  const other = device(defaultStudySettings('UTC'), [], 0)
  await other.sync(() => false)
  assert.equal(other.records.size, 0)
})

test('Study 2.1 leaves offline pending progress untouched when the new starting RPC is unavailable', async () => {
  const record = {
    ...action(1, 'word'),
    progress: { ...due(1)['word-0'], reviewId: uuid(1), lastReviewedAt: now, introducedAt: now - DAY_MS },
  }
  await assert.rejects(syncDailyStudy({
    userId: 'owner', now, settings, isActive: () => true, getBudget: () => 0, getReviews: () => [record],
    transport: {
      async mergeSettings() { throw new Error('PGRST202') },
      async mergeBudget() { assert.fail('budget should stay local') },
      async sendReviews() { assert.fail('journal should stay local') },
      async readReviews() { assert.fail('remote reviews unavailable') },
    },
    onSettings: () => assert.fail('settings should stay local'),
    onBudget: () => assert.fail('budget should stay local'),
    onReviews: () => assert.fail('journal must not be acknowledged'),
  }), /PGRST202/)
  assert.ok(record.progress)
})


test('Study 2.1 language choices do not submit the settings form', async () => {
  const source = await readFile(new URL('../src/components/StudyModeToggle.vue', import.meta.url), 'utf8')
  assert.match(source, /value: 'greek'/)
  assert.match(source, /value: 'russian'/)
  assert.match(source, /<ToggleGroup[^>]+:options="options"/)
  const group = await readFile(new URL('../src/components/ui/ToggleGroup.vue', import.meta.url), 'utf8')
  assert.match(group, /<Button[^>]+type="button"/)
})
