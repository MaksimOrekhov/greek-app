import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'
import type { Browser, Page } from 'playwright-core'
import { words } from '../../src/data/words.ts'
import { DAY_MS, defaultStudySettings, studyDay } from '../../src/lib/dailyStudy.ts'
import { collectionStorageKey } from '../../src/lib/studyCollectionStorage.ts'
import { studyScopeKey } from '../../src/lib/studyPlanStorage.ts'
import { wordPreferenceStorageKey } from '../../src/lib/wordPreferenceStorage.ts'
import type { ThemeKey } from '../../src/lib/studyCollections.ts'

const { chromium } = createRequire(import.meta.url)('playwright-core') as typeof import('playwright-core')
const now = Date.UTC(2026, 10, 30, 12)
const day = studyDay(now, 'UTC')
const scope = studyScopeKey(null)
const collectionsKey = collectionStorageKey(null)
const prefsKey = wordPreferenceStorageKey(null)
const progressKey = 'greek-flashcards:spaced-repetition:v1'
const introductionsKey = 'greek-flashcards:word-introductions:v1'
const uuid = (number: number) => '10000000-0000-4000-8000-' + String(number).padStart(12, '0')
const firstTopic = uuid(1)
const secondTopic = uuid(2)
const themeKey = (topic: string): ThemeKey => `collection:${topic}`
const [fresh, due, learned, paused, priority, otherDue, openedToday] = words.map(word => word.greek)
const field = <T,>(value: T, n = 1) => ({ value, at: now - 60_000 + n, revision: uuid(n) })

let browser: Browser
let server: Awaited<ReturnType<typeof createServer>>
let root: string
let fixtureUrl: string

before(async () => {
  process.env.VITE_SUPABASE_URL = ''
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = ''
  server = await createServer({
    envDir: false,
    server: { host: '127.0.0.1', port: 0 },
  })
  await server.listen()
  root = server.resolvedUrls!.local[0]
  fixtureUrl = root + 'tests/browser/study-2-3-fixture.ts'
  const executablePath = process.env.STUDY_CHROME_PATH
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
})

after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

function progress(intervalDays: number, dueAt: number) {
  return { intervalDays, dueAt, lastReviewedAt: dueAt - intervalDays * DAY_MS, repetitions: 3, lapses: 1, introducedAt: now - 65 * DAY_MS }
}

async function openFixture(members: string[], path = 'cards?theme=' + themeKey(firstTopic), complete = 1) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', timezoneId: 'UTC' })
  await context.route(url => url.origin !== new URL(root).origin, route => route.abort())
  const reviewed = {
    [due]: progress(7, now - DAY_MS), [learned]: progress(30, now + 10 * DAY_MS),
    [paused]: progress(7, now - DAY_MS), [otherDue]: progress(5, now - DAY_MS / 2),
  }
  const topics = {
    collections: { [firstTopic]: { name: field('Первый урок') }, [secondTopic]: { name: field('Второй урок') } },
    words: {
      [firstTopic]: Object.fromEntries(members.map(word => [word, field(true)])),
      [secondTopic]: { [due]: field(true), [otherDue]: field(true) },
    },
    categories: {},
  }
  const entries: Record<string, unknown> = {
    [collectionsKey]: topics,
    [prefsKey]: { [paused]: { frequency: field('paused') }, [priority]: { priority: field(now - 120_000) } },
    [progressKey]: reviewed,
    [introductionsKey]: { ...Object.fromEntries(Object.entries(reviewed).map(([id, item]) => [id, item.introducedAt])), [openedToday]: now - 60_000 },
    [scope + 'settings']: { ...defaultStudySettings('UTC'), reviewLimit: 10, updatedAt: now - DAY_MS, revision: uuid(9) },
    [scope + 'extra:' + day]: complete === 20 ? 10 : 2,
  }
  for (let index = 0; index < complete; index++) {
    const id = uuid(30 + index)
    entries[scope + 'review:' + id] = { id, wordId: words[20 + index].greek, at: now - 60_000, day, kind: 'primary' }
  }
  await context.addInitScript(({ entries, collectionsKey }) => {
    if (!localStorage.getItem(collectionsKey)) {
      for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, JSON.stringify(value))
    }
    // Install before the app's listeners. During a race test, the next click
    // must be the first chance to read the change persisted by the second tab.
    function holdRefresh(event: Event) {
      const body = document.body
      if (body?.dataset.holdRefresh !== 'true') return
      event.stopImmediatePropagation()
      if (event instanceof StorageEvent && event.key === collectionsKey) body.dataset.heldCollectionEvent = 'true'
    }
    for (const name of ['storage', 'focus', 'pageshow', 'online']) window.addEventListener(name, holdRefresh, true)
    document.addEventListener('visibilitychange', holdRefresh, true)
  }, { entries, collectionsKey })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.clock.setFixedTime(now)
  await page.goto(root + '#/' + path)
  return { context, page }
}

async function snapshot(page: Page) {
  return page.evaluate(async ({ fixtureUrl, progressKey, introductionsKey, scope }) => {
    const { learningSnapshot } = await import(fixtureUrl) as typeof import('./study-2-3-fixture.ts')
    const persisted = Object.fromEntries(Object.keys(localStorage).filter(key =>
      key === progressKey || key === introductionsKey || key.startsWith(scope + 'review:') ||
      key.startsWith(scope + 'extra:') || key === scope + 'settings',
    ).sort().map(key => [key, JSON.parse(localStorage.getItem(key)!)]))
    return { ...learningSnapshot(), persisted }
  }, { fixtureUrl, progressKey, introductionsKey, scope })
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const wordShown = (page: Page) => page.locator('.card-front .word-text').textContent()
const flip = (page: Page) => page.locator('.card-flip').click()
const openToday = (page: Page) => button(page, 'Сегодня').click()
const rate = (page: Page) => page.locator('.rating-good').click()

async function writeFromSecondTab(page: Page, member?: string) {
  const editor = await page.context().newPage()
  await editor.clock.setFixedTime(now)
  await editor.goto(root + '#/topics')
  await page.bringToFront()
  await page.waitForFunction(() => document.hasFocus(), undefined, { timeout: 8000 })
  await page.evaluate(() => { document.body.dataset.holdRefresh = 'true' })
  await editor.evaluate(({ key, topic, member, version }) => {
    const data = JSON.parse(localStorage.getItem(key)!)
    if (member) data.words[topic][member] = { ...version, value: false }
    else data.collections[topic].deleted = version
    localStorage.setItem(key, JSON.stringify(data))
  }, { key: collectionsKey, topic: firstTopic, member, version: field(true, 99) })
  await page.waitForFunction(() => document.body.dataset.heldCollectionEvent === 'true', undefined, { timeout: 8000 })
}

test('A topic deleted in another tab blocks first reveal and provides a return to the general plan', async t => {
  const { context, page } = await openFixture([fresh])
  t.after(() => context.close())
  await openToday(page)
  assert.equal(await wordShown(page), fresh)
  const before = await snapshot(page)
  await writeFromSecondTab(page)
  assert.equal(await wordShown(page), fresh)
  await flip(page)
  await page.getByText('Тема недоступна. Можно вернуться к общему плану.').waitFor()
  assert.deepEqual(await snapshot(page), before)
  await page.getByRole('link', { name: 'Общий план', exact: true }).click()
  await openToday(page)
  await flip(page)
  await rate(page)
  const after = await snapshot(page)
  assert.equal(after.reviews.length, before.reviews.length + 1)
  assert.equal(after.counters.reviews, before.counters.reviews + 1)
})

test('A revealed review is discarded if refresh finds its topic deleted', async t => {
  const { context, page } = await openFixture([due])
  t.after(() => context.close())
  await openToday(page)
  assert.equal(await wordShown(page), due)
  await flip(page)
  const before = await snapshot(page)
  await writeFromSecondTab(page)
  await rate(page)
  await page.getByText('Тема недоступна. Можно вернуться к общему плану.').waitFor()
  assert.deepEqual(await snapshot(page), before)
})

test('Removing only the revealed word during refresh advances to the next eligible card without a review', async t => {
  const { context, page } = await openFixture([due, fresh])
  t.after(() => context.close())
  await openToday(page)
  assert.equal(await wordShown(page), due)
  await flip(page)
  const before = await snapshot(page)
  await writeFromSecondTab(page, due)
  await rate(page)
  await page.getByText('Состав занятия обновился', { exact: true }).waitFor()
  assert.equal(await wordShown(page), fresh)
  assert.equal(await page.locator('.rating-good').count(), 0)
  assert.deepEqual(await snapshot(page), before)
})

test('Removing an unrevealed new word advances to another card without recording an introduction', async t => {
  const nextWord = words[9].greek
  const { context, page } = await openFixture([fresh, nextWord])
  t.after(() => context.close())
  await openToday(page)
  assert.equal(await wordShown(page), fresh)
  const before = await snapshot(page)
  await writeFromSecondTab(page, fresh)
  await flip(page)
  assert.equal(await wordShown(page), nextWord)
  assert.equal(await page.locator('.rating-good').count(), 0)
  assert.deepEqual(await snapshot(page), before)
})

test('Deleted-theme handlers cannot spend an eligible extra budget, write a portion, or change settings', async t => {
  const { context, page } = await openFixture([due], 'topics', 20)
  t.after(() => context.close())
  await page.getByRole('heading', { name: 'Темы', exact: true }).waitFor()
  const before = await snapshot(page)
  const result = await page.evaluate(async ({ fixtureUrl, topic, theme, key, version }) => {
    const { mountDailyStudy } = await import(fixtureUrl) as typeof import('./study-2-3-fixture.ts')
    const { study, calls, dispose } = mountDailyStudy(theme)
    const stale = study.actions.value
    const eligibleBeforeDelete = study.canAddExtra.value
    const previousPortions = Object.keys(localStorage).filter(key => key.endsWith('portion'))
    const data = JSON.parse(localStorage.getItem(key)!)
    data.collections[topic].deleted = version
    localStorage.setItem(key, JSON.stringify(data))
    stale.addExtra()
    for (const actions of [stale, study.actions.value]) {
      actions.start('today')
      actions.flip()
      actions.rate('good')
      actions.move(1)
      actions.shuffle()
      actions.addExtra()
      actions.saveLimits({ reviewLimit: 15, newLimit: 6, adaptive: false })
      actions.finish()
    }
    const result = {
      eligibleBeforeDelete, previousPortions, calls,
      activeScope: study.scope.value, portion: study.portion.value,
      portions: Object.keys(localStorage).filter(key => key.endsWith('portion')),
    }
    dispose()
    return result
  }, { fixtureUrl, topic: firstTopic, theme: themeKey(firstTopic), key: collectionsKey, version: field(true, 99) })
  assert.equal(result.eligibleBeforeDelete, true)
  assert.equal(result.activeScope, null)
  assert.equal(result.portion, null)
  assert.deepEqual(result.portions, result.previousPortions)
  assert.deepEqual(result.calls, [])
  assert.deepEqual(await snapshot(page), before)
  await page.getByRole('link', { name: 'Карточки', exact: true }).click()
  await button(page, 'Повторить ещё 10 слов').click()
  const extra = await snapshot(page)
  assert.equal(extra.extraBudget, before.extraBudget + 10)
  assert.equal(extra.counters.reviewGoal, before.counters.reviewGoal + 10)
  assert.deepEqual(extra.reviews, before.reviews)
})

test('A captured rating cannot be replayed in a different theme even for the same revealed word', async t => {
  const { context, page } = await openFixture([due], 'topics')
  t.after(() => context.close())
  await page.getByRole('heading', { name: 'Темы', exact: true }).waitFor()
  const result = await page.evaluate(async ({ fixtureUrl, first, second }) => {
    const { mountDailyStudy, learningSnapshot } = await import(fixtureUrl) as typeof import('./study-2-3-fixture.ts')
    const { study, selectedTheme, ready, calls, dispose } = mountDailyStudy(first)
    study.actions.value.start('review')
    study.actions.value.flip()
    const firstWord = study.activeId.value
    const stale = study.actions.value
    selectedTheme.value = second
    study.actions.value.start('review')
    study.actions.value.flip()
    const secondWord = study.activeId.value
    const before = learningSnapshot()
    stale.rate('easy')
    const afterOldTheme = learningSnapshot()
    const staleReady = study.actions.value
    ready.value = false
    ready.value = true
    study.actions.value.flip()
    staleReady.rate('easy')
    const afterOldProfile = learningSnapshot()
    study.actions.value.rate('good')
    const afterCurrent = learningSnapshot()
    dispose()
    return { firstWord, secondWord, before, afterOldTheme, afterOldProfile, afterCurrent, calls }
  }, { fixtureUrl, first: themeKey(firstTopic), second: themeKey(secondTopic) })
  assert.equal(result.firstWord, due)
  assert.equal(result.secondWord, due)
  assert.deepEqual(result.afterOldTheme, result.before)
  assert.deepEqual(result.afterOldProfile, result.before)
  assert.equal(result.afterCurrent.reviews.length, result.before.reviews.length + 1)
  assert.deepEqual(result.calls, ['review:' + due])
})

test('The browser practice flow preserves live and persisted study data, except for an explicit frequency change', async t => {
  const route = 'topics/' + themeKey(firstTopic) + '/practice'
  const { context, page } = await openFixture([fresh, due, learned, paused, priority], route)
  t.after(() => context.close())
  await button(page, 'Начать практику').waitFor()
  const before = await snapshot(page)
  assert.equal(before.progress[fresh], undefined)
  assert.equal(before.introductions[fresh], undefined)
  assert.ok(before.progress[due].dueAt < now)
  assert.ok(before.progress[learned].intervalDays >= 21 && before.progress[learned].dueAt > now)
  assert.deepEqual(before.counters, { reviews: 1, newWords: 1, reviewGoal: 12 })
  assert.equal(before.reviews.length, 1)
  assert.equal(before.extraBudget, 2)
  assert.ok(before.priorities[priority])
  const include = page.getByRole('checkbox', { name: 'Включить исключённые слова' })
  assert.equal(await include.isChecked(), false)
  await include.check()
  await button(page, 'Начать практику').click()
  assert.equal(await wordShown(page), fresh)
  await flip(page)
  await button(page, 'Не знаю').click()
  assert.equal(await wordShown(page), due)
  await flip(page)
  await button(page, 'Знаю').click()
  assert.equal(await wordShown(page), learned)
  await button(page, 'Дальше →').click()
  assert.equal(await wordShown(page), paused)
  await page.reload()
  assert.equal(await wordShown(page), paused)
  await flip(page)
  await button(page, 'Знаю').click()
  assert.equal(await wordShown(page), priority)
  await flip(page)
  await button(page, 'Не знаю').click()
  await page.getByText('Просмотрено 5 · Знаю 2 · Не знаю 2', { exact: true }).waitFor()
  await button(page, 'Повторить незнакомые').click()
  assert.equal(await wordShown(page), fresh)
  await flip(page)
  await button(page, 'Знаю').click()
  assert.equal(await wordShown(page), priority)
  await flip(page)
  await button(page, 'Знаю').click()
  await page.getByText('Просмотрено 2 · Знаю 2 · Не знаю 0', { exact: true }).waitFor()
  assert.deepEqual(await snapshot(page), before)
  await button(page, 'Начать заново').click()
  await button(page, 'Дальше →').click()
  assert.equal(await wordShown(page), due)
  await button(page, 'Настройки слова').click()
  await page.getByRole('dialog').getByRole('button', { name: /^Чаще/ }).click()
  await page.reload()
  await button(page, 'Настройки слова').click()
  assert.equal(await page.getByRole('dialog').getByRole('button', { name: /^Чаще/ }).getAttribute('aria-pressed'), 'true')
  const preferences = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), prefsKey)
  assert.equal(preferences[due].frequency.value, 'often')
  assert.equal(preferences[paused].frequency.value, 'paused')
  assert.deepEqual(await snapshot(page), before)
})

test('Due retries preserve a suspended portion, its study scope and the daily budget', async t => {
  const scopedPath = 'cards?theme=' + themeKey(firstTopic)
  for (const path of ['cards', scopedPath]) {
    const { context, page } = await openFixture([due, fresh], path)
    t.after(() => context.close())
    await page.clock.install({ time: now })
    await page.clock.pauseAt(now + 100)
    await page.reload()
    await openToday(page)
    assert.equal(await wordShown(page), due)
    await flip(page)
    await page.locator('.rating-again').click()
    const next = await wordShown(page)
    assert.notEqual(next, due)
    const afterAgain = await snapshot(page)
    const retry = button(page, 'Закрепить слова · 1')
    assert.equal(await retry.count(), 0)

    await page.clock.fastForward(10 * 60_000 + 30_000)
    await retry.waitFor()
    await retry.click()
    assert.equal(await wordShown(page), due)
    const retryPanel = page.getByRole('region', { name: 'Закрепление слов' })
    await retryPanel.getByText('1 из 1', { exact: true }).waitFor()
    assert.equal(await page.getByRole('group', { name: 'Режим занятий' }).count(), 0)
    assert.deepEqual(await snapshot(page), afterAgain)

    await page.reload()
    await page.locator('.card-front .word-text').waitFor()
    assert.equal(await wordShown(page), due)
    await retryPanel.getByText('1 из 1', { exact: true }).waitFor()
    const returnToPlan = button(page, 'Вернуться к основному плану')
    await returnToPlan.click()
    assert.equal(await wordShown(page), next)
    assert.equal(await button(page, 'Сегодня').getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('.rating-good').count(), 0)
    assert.deepEqual(await snapshot(page), afterAgain)

    await retry.click()
    await flip(page)
    await rate(page)
    const afterRetry = await snapshot(page)
    assert.equal(afterRetry.reviews.length, afterAgain.reviews.length + 1)
    assert.equal(afterRetry.reviews.filter(review => review.kind === 'retry').length, 1)
    assert.deepEqual(afterRetry.counters, afterAgain.counters)
    assert.deepEqual(afterRetry.introductions, afterAgain.introductions)
    assert.equal(afterRetry.extraBudget, afterAgain.extraBudget)
    await page.getByRole('heading', { name: 'Закрепление завершено' }).waitFor()
    await returnToPlan.click()
    assert.equal(await wordShown(page), next)
  }
})
