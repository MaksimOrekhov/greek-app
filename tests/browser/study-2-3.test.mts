import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { createServer } from './browserServer.ts'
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
const practiceKey = (topic = firstTopic) => scope + 'practice:' + themeKey(topic)
const practiceRoute = (topic = firstTopic) => 'topics/' + themeKey(topic) + '/practice'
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
    window.speechSynthesis.getVoices = () => []
    window.speechSynthesis.speak = utterance => { document.body.dataset.spoken = utterance.text }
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
const practiceCounts = (page: Page) => page.locator('.practice-result-counts > div').evaluateAll(rows =>
  Object.fromEntries(rows.map(row => [row.querySelector('dt')?.textContent, Number(row.querySelector('dd')?.textContent)])),
)
const savedPractice = (page: Page, topic = firstTopic) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), practiceKey(topic))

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
      actions.saveSettings({ reviewLimit: 15, newLimit: 6, adaptive: false }, 'russian')
      actions.finish()
    }
    const result = {
      eligibleBeforeDelete, previousPortions, calls,
      activeScope: study.scope.value, portion: study.portion.value,
      portions: Object.keys(localStorage).filter(key => key.endsWith('portion')),
      directionKeys: Object.keys(localStorage).filter(key => key.endsWith(':front-language')),
    }
    dispose()
    return result
  }, { fixtureUrl, topic: firstTopic, theme: themeKey(firstTopic), key: collectionsKey, version: field(true, 99) })
  assert.equal(result.eligibleBeforeDelete, true)
  assert.equal(result.activeScope, null)
  assert.equal(result.portion, null)
  assert.deepEqual(result.portions, result.previousPortions)
  assert.deepEqual(result.directionKeys, [])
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
  const { context, page } = await openFixture([fresh, due, learned, paused, priority], practiceRoute())
  t.after(() => context.close())
  await button(page, 'Начать практику').waitFor()
  const before = await snapshot(page)
  const collections = await page.evaluate(key => localStorage.getItem(key), collectionsKey)
  const previousPreferences = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), prefsKey)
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
  await include.press('Space')
  assert.equal(await include.isChecked(), true)
  await button(page, 'Начать практику').click()
  assert.equal(await wordShown(page), fresh)
  await page.getByRole('button', { name: 'Прослушать: ' + fresh, exact: true }).click()
  assert.equal(await page.locator('body').getAttribute('data-spoken'), fresh)
  assert.equal(await button(page, 'Не знаю').count(), 0)
  await flip(page)
  await button(page, 'Не знаю').click()
  assert.equal(await wordShown(page), due)
  await flip(page)
  await button(page, 'Знаю').click()
  assert.equal(await wordShown(page), learned)
  await button(page, 'Дальше').click()
  assert.equal(await wordShown(page), paused)
  await page.reload()
  assert.equal(await wordShown(page), paused)
  await flip(page)
  await button(page, 'Знаю').click()
  assert.equal(await wordShown(page), priority)
  await flip(page)
  await button(page, 'Не знаю').click()
  await page.getByRole('heading', { name: 'Практика завершена' }).waitFor()
  assert.deepEqual(await practiceCounts(page), {
    'Слов в порции': 5, 'Просмотрено': 5, 'Знаю': 2, 'Не знаю': 2, 'Просмотрено без оценки': 1,
  })
  await button(page, 'Повторить незнакомые · 2').click()
  assert.equal(await wordShown(page), fresh)
  await flip(page)
  await button(page, 'Знаю').click()
  assert.equal(await wordShown(page), priority)
  await flip(page)
  await button(page, 'Знаю').click()
  await page.getByRole('heading', { name: 'Практика завершена' }).waitFor()
  assert.deepEqual(await practiceCounts(page), { 'Слов в порции': 2, 'Просмотрено': 2, 'Знаю': 2, 'Не знаю': 0 })
  assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), prefsKey), previousPreferences)
  assert.deepEqual(await snapshot(page), before)
  await button(page, 'Начать заново').click()
  await button(page, 'Дальше').click()
  assert.equal(await wordShown(page), due)
  await button(page, 'Настройки слова').click()
  await page.getByRole('dialog').getByRole('button', { name: /^Чаще/ }).click()
  await page.reload()
  await button(page, 'Настройки слова').click()
  assert.equal(await page.getByRole('dialog').getByRole('button', { name: /^Чаще/ }).getAttribute('aria-pressed'), 'true')
  const preferences = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), prefsKey)
  assert.equal(preferences[due].frequency.value, 'often')
  assert.equal(preferences[paused].frequency.value, 'paused')
  assert.deepEqual(preferences, { ...previousPreferences, [due]: { frequency: preferences[due].frequency } })
  assert.equal(await page.evaluate(key => localStorage.getItem(key), collectionsKey), collections)
  assert.deepEqual(await snapshot(page), before)
})

test('Due retries preserve a suspended portion, its study scope and the daily budget', async t => {
  const scopedPath = 'cards?theme=' + themeKey(firstTopic)
  for (const path of ['cards', scopedPath]) {
    const { context, page } = await openFixture([due, fresh], path)
    t.after(() => context.close())
    // The installed clock ticks while Playwright sends pauseAt. Start well before its fixed target.
    await page.clock.install({ time: now - 60_000 })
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

test('Practice starts in a built-in category and shows the right empty and excluded states for personal topics', async t => {
  const { context, page } = await openFixture([], practiceRoute())
  t.after(() => context.close())
  await page.getByText('В этой теме пока нет слов.', { exact: false }).waitFor()
  assert.equal(await button(page, 'Начать практику').count(), 0)
  await page.getByRole('link', { name: 'К теме', exact: true }).click()
  await page.getByRole('heading', { name: 'Первый урок', exact: true }).waitFor()

  const category = words[0].category
  const path = 'topics/' + encodeURIComponent('category:' + category)
  await page.goto(root + '#/' + path)
  await page.getByRole('link', { name: 'Свободная практика', exact: true }).click()
  await page.getByText(category, { exact: true }).first().waitFor()
  await button(page, 'Начать практику').click()
  assert.equal(await wordShown(page), fresh)

  const allPaused = await openFixture([paused], practiceRoute())
  t.after(() => allPaused.context.close())
  const excluded = allPaused.page
  const before = await snapshot(excluded)
  await excluded.getByText('Все слова исключены из повторения.', { exact: false }).waitFor()
  assert.equal(await button(excluded, 'Начать практику').isDisabled(), true)
  await excluded.getByText('Включить исключённые слова', { exact: true }).click()
  assert.equal(await excluded.getByRole('checkbox').isChecked(), true)
  await button(excluded, 'Начать практику').click()
  assert.equal(await wordShown(excluded), paused)
  await button(excluded, 'Завершить практику').click()
  assert.deepEqual(await practiceCounts(excluded), {
    'Слов в порции': 1, 'Просмотрено': 1, 'Знаю': 0, 'Не знаю': 0, 'Просмотрено без оценки': 1,
  })
  assert.equal(await excluded.evaluate(({ key, id }) => JSON.parse(localStorage.getItem(key)!)[id].frequency.value, { key: prefsKey, id: paused }), 'paused')
  assert.deepEqual(await snapshot(excluded), before)
})

test('Practice direction, keyboard navigation, updated ratings and shuffle preserve the cursor and accurately finish early', async t => {
  const { context, page } = await openFixture([fresh, due, learned, priority], practiceRoute())
  t.after(() => context.close())
  await button(page, 'Начать практику').waitFor()
  const before = await snapshot(page)
  await button(page, 'Начать практику').press('Enter')
  assert.equal(await button(page, 'Назад').isDisabled(), true)
  const position = page.getByRole('progressbar', { name: 'Позиция в порции' })
  assert.equal(await position.getAttribute('aria-valuetext'), 'Карточка 1 из 4')
  await page.locator('.card-flip:focus-visible').press('Space')
  assert.equal(await page.locator('.card-back:not([inert]) .word-text').textContent(), words[0].russian)
  await button(page, 'Не знаю').press('Enter')
  assert.equal(await position.getAttribute('aria-valuenow'), '2')
  await button(page, 'Назад').press('Enter')
  await flip(page)
  const saved = await savedPractice(page)
  await button(page, 'Настройки практики').click()
  const settings = page.getByRole('dialog', { name: 'Настройки практики' })
  await settings.getByRole('button', { name: 'Русский' }).click()
  await page.keyboard.press('Escape')
  await settings.waitFor({ state: 'hidden' })
  await page.locator('button[aria-label="Настройки практики"]:focus').waitFor()
  assert.equal(await wordShown(page), words[0].russian)
  assert.equal(await button(page, 'Знаю').count(), 0)
  assert.deepEqual(await savedPractice(page), saved)
  await flip(page)
  assert.equal(await page.locator('.card-back:not([inert]) .word-text').textContent(), fresh)
  await button(page, 'Знаю').press('Enter')
  assert.deepEqual((await savedPractice(page)).practice.ratings, { [fresh]: 'known' })

  await page.evaluate(() => { Math.random = () => 0 })
  await button(page, 'Перемешать оставшиеся карточки').press('Enter')
  await page.locator('.card-flip:focus-visible').waitFor()
  assert.equal(await wordShown(page), words[2].russian)
  assert.equal(await position.getAttribute('aria-valuenow'), '2')
  assert.deepEqual((await savedPractice(page)).practice.ids, [fresh, learned, priority, due])
  await page.getByRole('link', { name: 'К теме', exact: true }).click()
  await page.getByRole('link', { name: 'Свободная практика', exact: true }).click()
  assert.equal(await wordShown(page), learned)
  await button(page, 'Завершить практику').press('Enter')
  await page.locator('.practice-result-title:focus-visible').waitFor()
  assert.deepEqual(await practiceCounts(page), {
    'Слов в порции': 4, 'Просмотрено': 3, 'Знаю': 1, 'Не знаю': 0, 'Просмотрено без оценки': 2,
  })
  assert.equal(await button(page, 'Повторить незнакомые · 1').count(), 0)
  await page.reload()
  await page.getByRole('heading', { name: 'Практика завершена' }).waitFor()
  assert.deepEqual(await snapshot(page), before)
})

test('Unknown retries use current eligibility and restart uses the full current topic', async t => {
  const { context, page } = await openFixture([fresh, due, learned, priority], practiceRoute())
  t.after(() => context.close())
  await button(page, 'Начать практику').click()
  for (let i = 0; i < 3; i++) {
    await flip(page)
    await button(page, 'Не знаю').click()
  }
  await button(page, 'Завершить практику').click()
  await button(page, 'Повторить незнакомые · 3').waitFor()

  const editor = await context.newPage()
  await editor.goto(root + '#/topics')
  await editor.evaluate(({ key, id, update }) => {
    const data = JSON.parse(localStorage.getItem(key)!)
    data[id] = { frequency: update }
    localStorage.setItem(key, JSON.stringify(data))
  }, { key: prefsKey, id: fresh, update: field('paused', 100) })
  await button(page, 'Повторить незнакомые · 2').waitFor()
  await page.evaluate(async ({ root, topic, id, update }) => {
    const { reconcileCollections } = await import(root + 'src/composables/studyCollectionState.ts')
    reconcileCollections({ collections: {}, categories: {}, words: { [topic]: { [id]: update } } })
  }, { root, topic: firstTopic, id: due, update: field(false, 101) })
  await button(page, 'Повторить незнакомые · 1').click()
  assert.equal(await wordShown(page), learned)
  assert.deepEqual((await savedPractice(page)).practice.ids, [learned])
  assert.equal(await button(page, 'Перемешать оставшиеся карточки').isDisabled(), true)
  await flip(page)
  await button(page, 'Не знаю').click()
  await button(page, 'Повторить незнакомые · 1').waitFor()

  await page.evaluate(async ({ root, id, update }) => {
    const { mergeWordPreferences } = await import(root + 'src/composables/wordPreferenceState.ts')
    mergeWordPreferences({ [id]: { frequency: update } })
  }, { root, id: learned, update: field('paused', 102) })
  await button(page, 'Повторить незнакомые · 1').waitFor({ state: 'hidden' })
  assert.deepEqual(await practiceCounts(page), { 'Слов в порции': 0, 'Просмотрено': 0, 'Знаю': 0, 'Не знаю': 0 })
  await button(page, 'Начать заново').click()
  assert.deepEqual((await savedPractice(page)).practice.ids, [priority])
})

test('Practice rechecks cross-tab edits before rating a removed word or acting in a deleted topic', async t => {
  const { context, page } = await openFixture([fresh, due, learned], practiceRoute())
  t.after(() => context.close())
  await button(page, 'Начать практику').click()
  const before = await snapshot(page)
  await flip(page)
  await writeFromSecondTab(page, fresh)
  await button(page, 'Не знаю').click()
  assert.equal(await wordShown(page), due)
  assert.equal(await button(page, 'Не знаю').count(), 0)
  assert.deepEqual((await savedPractice(page)).practice, { ids: [due, learned], position: 0, seen: [due], ratings: {} })

  await flip(page)
  const saved = await savedPractice(page)
  await page.evaluate(() => { delete document.body.dataset.heldCollectionEvent })
  await writeFromSecondTab(page)
  await button(page, 'Знаю').click()
  await page.getByText('Тема недоступна.', { exact: false }).waitFor()
  assert.deepEqual(await savedPractice(page), saved)
  assert.deepEqual(await snapshot(page), before)
  await page.getByRole('link', { name: 'К темам' }).click()
  await page.getByRole('heading', { name: 'Темы', exact: true }).waitFor()
})

test('Stale practice handlers cannot rate or change frequency after moving, changing topics or changing accounts', async t => {
  const { context, page } = await openFixture([due, fresh, learned], 'topics')
  t.after(() => context.close())
  await page.getByRole('heading', { name: 'Темы', exact: true }).waitFor()
  const result = await page.evaluate(async ({ fixtureUrl, root, first, second, member }) => {
    const { mountPractice } = await import(fixtureUrl) as typeof import('./study-2-3-fixture.ts')
    const { activateStudyPlan } = await import(root + 'src/composables/studyPlanState.ts')
    const { activateCollections } = await import(root + 'src/composables/studyCollectionState.ts')
    const { activateWordPreferences, wordPreferences } = await import(root + 'src/composables/wordPreferenceState.ts')
    const { studyScopeKey } = await import(root + 'src/lib/studyPlanStorage.ts')
    const { collectionStorageKey } = await import(root + 'src/lib/studyCollectionStorage.ts')
    const { practice, selectedTheme, calls, dispose } = mountPractice(first)
    const reject = (stale: typeof practice.actions.value) => {
      const current = practice.state.value
      const prefs = wordPreferences.value
      const key = practice.storageKey.value!
      const saved = localStorage.getItem(key)
      stale.rate('known')
      stale.flip()
      stale.move(1)
      stale.shuffle()
      stale.finish()
      stale.start()
      stale.repeat()
      stale.changeFrequency('often')
      return current === practice.state.value && prefs === wordPreferences.value
        && saved === localStorage.getItem(key) && practice.flipped.value
    }
    practice.actions.value.start()
    const oldCard = practice.actions.value
    oldCard.move(1)
    practice.actions.value.flip()
    const cardGuard = reject(oldCard)
    practice.actions.value.move(-1)
    const oldTheme = practice.actions.value
    selectedTheme.value = second
    practice.actions.value.start()
    practice.actions.value.flip()
    const themeGuard = reject(oldTheme)

    const oldAccount = practice.actions.value
    const account = 'practice-other-account'
    localStorage.setItem(collectionStorageKey(account), localStorage.getItem(collectionStorageKey(null))!)
    const saved = { practice: { ids: [member], position: 0, seen: [member], ratings: {} }, includePaused: false }
    localStorage.setItem(studyScopeKey(account) + 'practice:' + second, JSON.stringify(saved))
    activateWordPreferences(account)
    activateCollections(account)
    activateStudyPlan(account)
    practice.actions.value.flip()
    const profileGuard = reject(oldAccount)
    const restored = practice.card.value?.greek
    practice.actions.value.rate('known')
    const newRating = practice.state.value?.ratings[member]
    activateWordPreferences(null)
    activateCollections(null)
    activateStudyPlan(null)
    const guest = practice.state.value?.ratings[member]
    dispose()
    return { cardGuard, themeGuard, profileGuard, restored, newRating, guest, calls }
  }, { fixtureUrl, root, first: themeKey(firstTopic), second: themeKey(secondTopic), member: due })
  assert.deepEqual(result, { cardGuard: true, themeGuard: true, profileGuard: true, restored: due, newRating: 'known', guest: undefined, calls: [] })
})

test('Switching practice accounts and topics closes old dialogs and restores each saved session', async t => {
  const { context, page } = await openFixture([due, fresh, learned], practiceRoute())
  t.after(() => context.close())
  await button(page, 'Начать практику').click()
  assert.equal(await wordShown(page), due)
  await button(page, 'Настройки слова').click()
  const preferences = page.getByRole('dialog', { name: /^Повторение слова/ })
  await preferences.waitFor()
  const guest = await savedPractice(page)

  const account = 'practice-other-account'
  const legacy = { practice: { ids: [fresh, due], position: 1, seen: [fresh, due], ratings: { [fresh]: 'known' } }, includePaused: false }
  await page.evaluate(async ({ root, account, key, legacyKey, legacy }) => {
    const { activateStudyPlan } = await import(root + 'src/composables/studyPlanState.ts')
    const { activateCollections } = await import(root + 'src/composables/studyCollectionState.ts')
    const { activateWordPreferences } = await import(root + 'src/composables/wordPreferenceState.ts')
    const { collectionStorageKey } = await import(root + 'src/lib/studyCollectionStorage.ts')
    localStorage.setItem(collectionStorageKey(account), localStorage.getItem(key)!)
    localStorage.setItem(legacyKey, JSON.stringify(legacy))
    activateWordPreferences(account)
    activateCollections(account)
    activateStudyPlan(account)
  }, { root, account, key: collectionsKey, legacyKey: studyScopeKey(account) + 'practice:' + themeKey(firstTopic), legacy })
  await preferences.waitFor({ state: 'hidden' })
  await page.getByText('Карточка 2 из 2', { exact: true }).waitFor()
  assert.equal(await wordShown(page), due)
  await button(page, 'Настройки практики').click()
  const settings = page.getByRole('dialog', { name: 'Настройки практики' })
  await settings.waitFor()
  await page.evaluate(path => { location.hash = '#/' + path }, practiceRoute(secondTopic))
  await settings.waitFor({ state: 'hidden' })
  await page.getByText('Второй урок', { exact: true }).waitFor()
  await button(page, 'Начать практику').click()
  assert.equal(await wordShown(page), due)
  await page.evaluate(path => { location.hash = '#/' + path }, practiceRoute())
  await page.getByText('Карточка 2 из 2', { exact: true }).waitFor()

  await page.evaluate(async base => {
    const { activateStudyPlan } = await import(base + 'src/composables/studyPlanState.ts')
    const { activateCollections } = await import(base + 'src/composables/studyCollectionState.ts')
    const { activateWordPreferences } = await import(base + 'src/composables/wordPreferenceState.ts')
    activateWordPreferences(null)
    activateCollections(null)
    activateStudyPlan(null)
  }, root)
  await page.getByText('Карточка 1 из 3', { exact: true }).waitFor()
  assert.deepEqual(await savedPractice(page), guest)
  const before = await snapshot(page)
  await flip(page)
  await button(page, 'Настройки слова').click()
  await preferences.getByText('Частота влияет на автоматические занятия.', { exact: false }).waitFor()
  await preferences.getByRole('button', { name: /^Не повторять/ }).click()
  await page.getByRole('button', { name: fresh + '. Показать ответ', exact: true }).waitFor()
  assert.equal(await button(page, 'Знаю').count(), 0)
  assert.deepEqual((await savedPractice(page)).practice, { ids: [fresh, learned], position: 0, seen: [fresh], ratings: {} })
  assert.deepEqual(await snapshot(page), before)
})

async function blockPracticeStorage(page: Page, mode: 'read' | 'write' | 'both' | 'none') {
  await page.evaluate(({ key, mode }) => {
    const dataset = document.documentElement.dataset
    if (dataset.practiceStorageFailure === undefined) {
      const { getItem, setItem } = Storage.prototype
      Storage.prototype.getItem = function (name) {
        const mode = dataset.practiceStorageFailure
        if (name === key && (mode === 'read' || mode === 'both')) throw new DOMException('Read blocked', 'SecurityError')
        return getItem.call(this, name)
      }
      Storage.prototype.setItem = function (name, value) {
        const mode = dataset.practiceStorageFailure
        if (name === key && (mode === 'write' || mode === 'both')) throw new DOMException('Write blocked', 'QuotaExceededError')
        setItem.call(this, name, value)
      }
    }
    dataset.practiceStorageFailure = mode
  }, { key: practiceKey(), mode })
}

const storageWarning = (page: Page) => page.getByText('Практика доступна, но сохранение занятия на устройстве не подтверждено.', { exact: false })

test('Blocked practice reads still reconcile a word removed in another tab before rating', async t => {
  const { context, page } = await openFixture([fresh, due, learned], practiceRoute())
  t.after(() => context.close())
  await button(page, 'Начать практику').click()
  await flip(page)
  const before = await snapshot(page)
  await blockPracticeStorage(page, 'read')
  await writeFromSecondTab(page, fresh)
  assert.equal(await wordShown(page), fresh)

  await button(page, 'Не знаю').click()
  await page.getByText('Карточка 1 из 2', { exact: true }).waitFor()
  assert.equal(await wordShown(page), due)
  assert.equal(await button(page, 'Не знаю').count(), 0)
  await storageWarning(page).waitFor()

  await blockPracticeStorage(page, 'none')
  await storageWarning(page).waitFor({ state: 'hidden' })
  assert.deepEqual((await savedPractice(page)).practice, { ids: [due, learned], position: 0, seen: [due], ratings: {} })
  assert.deepEqual(await snapshot(page), before)
})

test('Practice keeps position and ratings during failed writes and reads, then saves automatically and resumes after reload', async t => {
  const { context, page } = await openFixture([fresh, due, learned, priority], practiceRoute())
  t.after(() => context.close())
  await button(page, 'Начать практику').click()
  const before = await snapshot(page)
  const initial = await savedPractice(page)

  await blockPracticeStorage(page, 'write')
  await flip(page)
  await button(page, 'Не знаю').click()
  await storageWarning(page).waitFor()
  assert.equal(await wordShown(page), due)
  assert.deepEqual(await savedPractice(page), initial)

  await blockPracticeStorage(page, 'read')
  await flip(page)
  await button(page, 'Знаю').click()
  assert.equal(await wordShown(page), learned)
  await page.evaluate(() => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')!
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Storage unavailable', 'SecurityError') },
    })
    window.addEventListener('restore-test-storage', () => {
      Object.defineProperty(window, 'localStorage', descriptor)
    }, { once: true })
  })
  await button(page, 'Дальше').click()
  assert.equal(await wordShown(page), priority)
  await page.getByText('Карточка 4 из 4', { exact: true }).waitFor()
  await storageWarning(page).waitFor()

  await page.evaluate(() => window.dispatchEvent(new Event('restore-test-storage')))
  await blockPracticeStorage(page, 'none')
  // Let the pending retry happen without rating, moving or changing focus.
  await storageWarning(page).waitFor({ state: 'hidden' })
  const saved = await savedPractice(page)
  assert.equal(saved.practice.position, 3)
  assert.deepEqual(saved.practice.ratings, { [fresh]: 'unknown', [due]: 'known' })
  assert.deepEqual(saved.practice.seen, [fresh, due, learned, priority])
  await page.reload()
  await page.getByText('Карточка 4 из 4', { exact: true }).waitFor()
  assert.equal(await wordShown(page), priority)
  assert.deepEqual(await savedPractice(page), saved)
  assert.deepEqual(await snapshot(page), before)
})

test('A malformed practice record is distinguished from a missing record and can be replaced by an explicit start', async t => {
  const { context, page } = await openFixture([fresh, due], 'topics')
  t.after(() => context.close())
  await page.getByRole('heading', { name: 'Темы', exact: true }).waitFor()
  const before = await snapshot(page)
  await page.evaluate(path => { location.hash = '#/' + path }, practiceRoute())
  await button(page, 'Начать практику').waitFor()
  assert.equal(await page.locator('.practice-page').getByRole('status').count(), 0)
  async function returnToTopic() {
    await page.getByRole('link', { name: 'К теме', exact: true }).click()
    await page.getByRole('heading', { name: 'Первый урок', exact: true }).waitFor()
  }
  await returnToTopic()
  for (const raw of ['{broken', '{"practice":{"ids":[]}}']) {
    await page.evaluate(({ key, raw, path }) => {
      localStorage.setItem(key, raw)
      location.hash = '#/' + path
    }, { key: practiceKey(), raw, path: practiceRoute() })
    await page.getByText('Сохранённое занятие повреждено.', { exact: false }).waitFor()
    assert.equal(await storageWarning(page).count(), 0)
    assert.equal(await page.evaluate(key => localStorage.getItem(key), practiceKey()), raw)
    await returnToTopic()
  }
  await page.getByRole('link', { name: 'Свободная практика', exact: true }).click()
  await button(page, 'Начать практику').click()
  assert.equal(await wordShown(page), fresh)
  assert.equal(await page.getByText('Сохранённое занятие повреждено.', { exact: false }).count(), 0)
  assert.deepEqual((await savedPractice(page)).practice.ratings, {})
  assert.deepEqual(await snapshot(page), before)
})

test('Recovery preserves a newer practice saved by another tab while this tab could neither read nor write', async t => {
  const { context, page } = await openFixture([fresh, due, learned], practiceRoute())
  t.after(() => context.close())
  await button(page, 'Начать практику').click()
  const before = await snapshot(page)
  await blockPracticeStorage(page, 'both')
  await flip(page)
  await button(page, 'Не знаю').click()
  await storageWarning(page).waitFor()
  assert.equal(await wordShown(page), due)

  const editor = await context.newPage()
  await editor.goto(root + '#/' + practiceRoute())
  await editor.getByText('Карточка 1 из 3', { exact: true }).waitFor()
  for (const rating of ['Знаю', 'Не знаю']) {
    await flip(editor)
    await button(editor, rating).click()
  }
  const external = await savedPractice(editor)
  assert.equal(external.practice.position, 2)
  assert.deepEqual(external.practice.ratings, { [fresh]: 'known', [due]: 'unknown' })
  assert.equal(await wordShown(page), due)

  await blockPracticeStorage(page, 'none')
  await page.getByText('Сохранённое занятие изменилось в другой вкладке.', { exact: false }).waitFor()
  assert.equal(await storageWarning(page).count(), 0)
  assert.equal(await wordShown(page), learned)
  assert.deepEqual(await savedPractice(editor), external)
  assert.deepEqual(await savedPractice(page), external)

  await button(editor, 'Завершить практику').click()
  await page.getByRole('heading', { name: 'Практика завершена' }).waitFor()
  assert.deepEqual(await savedPractice(page), await savedPractice(editor))
  assert.deepEqual(await snapshot(page), before)
})

test('An unavailable first read can later save a new practice, and pending data remains scoped across account and topic switches', async t => {
  const { context, page } = await openFixture([fresh, due, learned], 'topics')
  t.after(() => context.close())
  await page.getByRole('heading', { name: 'Темы', exact: true }).waitFor()
  const before = await snapshot(page)
  await blockPracticeStorage(page, 'both')
  await page.evaluate(path => { location.hash = '#/' + path }, practiceRoute())
  await storageWarning(page).waitFor()
  await button(page, 'Начать практику').click()
  await flip(page)
  await button(page, 'Не знаю').click()
  assert.equal(await wordShown(page), due)

  await page.evaluate(path => { location.hash = '#/' + path }, practiceRoute(secondTopic))
  await button(page, 'Начать практику').click()
  await page.getByText('Карточка 1 из 2', { exact: true }).waitFor()
  assert.equal(await storageWarning(page).count(), 0)
  assert.deepEqual((await savedPractice(page, secondTopic)).practice.ratings, {})

  const account = 'practice-other-account'
  const otherKey = studyScopeKey(account) + 'practice:' + themeKey(firstTopic)
  const other = { practice: { ids: [due, fresh], position: 1, seen: [due, fresh], ratings: { [due]: 'known' } }, includePaused: false }
  await page.evaluate(async ({ root, account, key, otherKey, other }) => {
    const { activateStudyPlan } = await import(root + 'src/composables/studyPlanState.ts')
    const { activateCollections } = await import(root + 'src/composables/studyCollectionState.ts')
    const { activateWordPreferences } = await import(root + 'src/composables/wordPreferenceState.ts')
    const { collectionStorageKey } = await import(root + 'src/lib/studyCollectionStorage.ts')
    localStorage.setItem(collectionStorageKey(account), localStorage.getItem(key)!)
    localStorage.setItem(otherKey, JSON.stringify(other))
    activateWordPreferences(account)
    activateCollections(account)
    activateStudyPlan(account)
  }, { root, account, key: collectionsKey, otherKey, other })
  await page.evaluate(path => { location.hash = '#/' + path }, practiceRoute())
  await page.getByText('Карточка 2 из 2', { exact: true }).waitFor()
  assert.equal(await wordShown(page), fresh)
  assert.equal(await storageWarning(page).count(), 0)

  await page.evaluate(async base => {
    const { activateStudyPlan } = await import(base + 'src/composables/studyPlanState.ts')
    const { activateCollections } = await import(base + 'src/composables/studyCollectionState.ts')
    const { activateWordPreferences } = await import(base + 'src/composables/wordPreferenceState.ts')
    activateWordPreferences(null)
    activateCollections(null)
    activateStudyPlan(null)
  }, root)
  await storageWarning(page).waitFor()
  await page.getByText('Карточка 2 из 3', { exact: true }).waitFor()
  assert.equal(await wordShown(page), due)
  await blockPracticeStorage(page, 'none')
  await storageWarning(page).waitFor({ state: 'hidden' })
  assert.deepEqual((await savedPractice(page)).practice.ratings, { [fresh]: 'unknown' })
  assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), otherKey), other)
  assert.deepEqual(await snapshot(page), before)
})
