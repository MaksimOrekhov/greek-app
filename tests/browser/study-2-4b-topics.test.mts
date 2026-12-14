import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { createServer } from './browserServer.ts'
import type { Browser, Locator, Page } from 'playwright-core'
import { words } from '../../src/data/words.ts'
import { DAY_MS, defaultStudySettings } from '../../src/lib/dailyStudy.ts'
import { collectionStorageKey } from '../../src/lib/studyCollectionStorage.ts'
import { studyScopeKey } from '../../src/lib/studyPlanStorage.ts'
import { wordPreferenceStorageKey } from '../../src/lib/wordPreferenceStorage.ts'

const { chromium } = createRequire(import.meta.url)('playwright-core') as typeof import('playwright-core')
const now = Date.UTC(2026, 10, 30, 12)
const topic = '10000000-0000-4000-8000-000000000001'
const key = collectionStorageKey(null)
const preferencesKey = wordPreferenceStorageKey(null)
const theme = 'collection:' + topic
const progressKey = 'greek-flashcards:spaced-repetition:v1'
const introductionsKey = 'greek-flashcards:word-introductions:v1'
const scope = studyScopeKey(null)
const field = <T,>(value: T) => ({ value, at: now - 60_000, revision: topic })
const noun = words.find(word => word.greek === 'βιβλίο')!
const title = 'Всё с урока'
const entries = {
  [key]: {
    collections: { [topic]: { name: field(title) } }, categories: {},
    words: { [topic]: Object.fromEntries(['περιμένω', 'θάλασσα', noun.greek].map(id => [id, field(true)])) },
  },
  [preferencesKey]: { περιμένω: { frequency: field('often') }, θάλασσα: { frequency: field('paused') } },
  [progressKey]: { περιμένω: { intervalDays: 8, dueAt: now + 3 * DAY_MS, lastReviewedAt: now - 5 * DAY_MS, repetitions: 2, lapses: 0 } },
  [scope + 'settings']: { ...defaultStudySettings('UTC'), newLimit: 5, adaptive: false },
}

let browser: Browser
let server: Awaited<ReturnType<typeof createServer>>
let root: string

before(async () => {
  process.env.VITE_SUPABASE_URL = ''
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = ''
  server = await createServer({ envDir: false, server: { host: '127.0.0.1', port: 0, hmr: false } })
  await server.listen()
  root = server.resolvedUrls!.local[0]
  const executablePath = process.env.STUDY_CHROME_PATH
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
})

after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

async function openTopics(width = 390, height = 844, path = '/topics') {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', timezoneId: 'UTC' })
  await context.route(url => url.origin !== new URL(root).origin, route => route.abort())
  await context.addInitScript(seed => {
    if (sessionStorage.getItem('topic-fixture')) return
    for (const [storageKey, value] of Object.entries(seed)) localStorage.setItem(storageKey, JSON.stringify(value))
    sessionStorage.setItem('topic-fixture', 'ready')
  }, entries)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'warning' && /(?:Vue warn|DialogContent|SelectContent|DropdownMenuContent)/.test(message.text())) errors.push(message.text())
  })
  page.setDefaultTimeout(7500)
  await page.clock.setFixedTime(now)
  await page.goto(root + '#' + path)
  await page.locator('#page-title').waitFor()
  return { context, page, errors }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const search = (page: Page) => page.getByRole('searchbox', { name: 'Поиск по темам и категориям' })
const collectionLink = (page: Page) => page.getByRole('link', { name: new RegExp('^' + title) })
const group = (page: Page, label: string) => page.getByRole('button', { name: new RegExp('^' + label) })
const menuTrigger = (page: Page, name = title) => button(page, 'Действия темы: ' + name)
const themeRoute = '/topics/' + theme

async function snap(page: Page, label: string) {
  const dir = process.env.TOPIC_SCREENSHOTS_DIR
  if (!dir) return
  await mkdir(dir, { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: dir + '/' + label + '.png', scale: 'css', animations: 'disabled' })
}

async function assertFits(page: Page, control?: Locator) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  if (!control) return
  await page.waitForFunction(el => {
    const box = el.getBoundingClientRect()
    return box.x >= -1 && box.y >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1
  }, await control.elementHandle())
  const bounds = await control.boundingBox()
  assert.ok(bounds && bounds.x >= -1 && bounds.y >= -1
    && bounds.x + bounds.width <= page.viewportSize()!.width + 1
    && bounds.y + bounds.height <= page.viewportSize()!.height + 1, JSON.stringify(bounds))
}

async function learningSnapshot(page: Page) {
  return page.evaluate(async ({ fixture, progressKey, introductionsKey, scope }) => {
    const { learningSnapshot } = await import(fixture) as typeof import('./study-2-3-fixture.ts')
    const keys = Object.keys(localStorage).filter(key => key === progressKey || key === introductionsKey ||
      key.startsWith(scope + 'review:') || key.startsWith(scope + 'extra:') || key === scope + 'settings').sort()
    return { ...learningSnapshot(), persisted: Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)])) }
  }, { fixture: root + 'tests/browser/study-2-3-fixture.ts', progressKey, introductionsKey, scope })
}

test('Catalog searches names and words, preserves groups, filters and scroll when returning', async t => {
  const { context, page, errors } = await openTopics(1440, 900)
  t.after(() => context.close())
  assert.equal(await page.locator('.ui-collapsible-trigger[aria-expanded=false]').count(), 7)
  const desktop = await collectionLink(page).boundingBox()
  assert.ok(desktop && desktop.height >= 44)
  await snap(page, 'catalog-1440')
  await group(page, 'Общение').click()
  await group(page, 'Язык и учёба').click()
  assert.equal(await page.locator('.ui-collapsible-trigger[aria-expanded=true]').count(), 2)
  await group(page, 'Общение').click()
  await snap(page, 'group-1440')
  await group(page, 'Общение').click()

  await search(page).fill('  ВСЕ   С УРОКА  ')
  await page.getByRole('heading', { name: 'Найдено · 1 тема' }).waitFor()
  assert.equal(await collectionLink(page).count(), 1)
  await search(page).fill('пэримэно')
  await page.getByRole('heading', { name: 'Найдено · 2 темы' }).waitFor()
  await page.getByRole('link', { name: /^Глаголы / }).waitFor()
  assert.equal(await collectionLink(page).count(), 1)
  await search(page).fill('ΠΕΡΙΜΕΝΩ')
  await page.getByText('Совпадения · 1 слово', { exact: true }).last().waitFor()
  assert.equal(await collectionLink(page).count(), 1)
  await page.setViewportSize({ width: 390, height: 844 })
  await snap(page, 'search-390')
  await button(page, 'Мои темы').click()
  await collectionLink(page).click()
  await page.getByRole('heading', { name: title, exact: true }).waitFor()
  await page.getByRole('link', { name: 'К темам' }).click()
  assert.equal(await search(page).inputValue(), 'ΠΕΡΙΜΕΝΩ')
  assert.equal(await button(page, 'Мои темы').getAttribute('data-state'), 'on')
  await search(page).fill('несуществующий запрос')
  await page.getByText('Темы не найдены.', { exact: false }).waitFor()
  await button(page, 'Очистить поиск').click()
  assert.equal(await search(page).inputValue(), '')
  await button(page, 'Все темы').click()
  assert.equal(await page.locator('.ui-collapsible-trigger[aria-expanded=true]').count(), 2)
  const target = page.getByRole('link', { name: /^Глаголы / })
  await target.scrollIntoViewIfNeeded()
  const previous = await page.evaluate(() => window.scrollY)
  assert.ok(previous > 0)
  await target.click()
  await page.getByRole('heading', { name: 'Глаголы', exact: true }).waitFor()
  await page.getByRole('link', { name: 'К темам' }).click()
  await page.waitForFunction(scroll => Math.abs(window.scrollY - scroll) < 3, previous)
  assert.deepEqual(errors, [])
})

test('Menus and dialogs create, rename, reprioritize and delete without touching learning data', async t => {
  const { context, page, errors } = await openTopics()
  t.after(() => context.close())
  const before = await learningSnapshot(page)
  await menuTrigger(page).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('menu').waitFor()
  await snap(page, 'menu-390')
  await assertFits(page, page.getByRole('menu'))
  await page.keyboard.press('Escape')
  await page.waitForFunction(label => document.activeElement?.getAttribute('aria-label') === label, 'Действия темы: ' + title)
  await menuTrigger(page).click()
  await page.getByRole('menuitem', { name: 'Изменить приоритет' }).click()
  await page.getByRole('dialog', { name: 'Изменить приоритет' }).waitFor()
  const select = page.getByRole('combobox', { name: 'Приоритет новых слов' })
  await select.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('listbox').waitFor()
  await assertFits(page, page.getByRole('listbox'))
  await page.keyboard.press('Escape')
  await page.getByRole('listbox').waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'combobox')
  await select.press('ArrowDown')
  await page.getByRole('option', { name: 'Изучать позже', exact: true }).click()
  await button(page, 'Сохранить тему').click()
  await collectionLink(page).getByText('Изучать позже').waitFor()
  await page.waitForFunction(label => document.activeElement?.getAttribute('aria-label') === label, 'Действия темы: ' + title)

  await button(page, 'Создать тему').click()
  const create = page.getByRole('dialog', { name: 'Новая тема' })
  await create.waitFor()
  await snap(page, 'create-390')
  const input = page.getByRole('textbox', { name: 'Название темы' })
  assert.equal(await input.evaluate(el => el === document.activeElement), true)
  await input.fill('    ')
  assert.equal(await button(page, 'Сохранить тему').isDisabled(), true)
  const longName = 'А'.repeat(60)
  await input.fill(longName)
  await button(page, 'Сохранить тему').click()
  await page.getByRole('heading', { name: longName, exact: true }).waitFor()
  await page.getByText('В этой теме пока нет слов.', { exact: false }).waitFor()
  assert.equal(await page.getByRole('link', { name: 'Учить по плану' }).count(), 0)
  assert.equal(await page.getByRole('link', { name: 'Свободная практика' }).count(), 0)
  assert.match((await page.getByRole('link', { name: 'Добавить слова' }).getAttribute('href'))!, /#\/dictionary\?addTo=/)
  await assertFits(page)

  await menuTrigger(page, longName).click()
  await page.getByRole('menuitem', { name: 'Переименовать' }).click()
  await input.fill('Новая подборка')
  await button(page, 'Сохранить тему').click()
  await page.getByRole('heading', { name: 'Новая подборка', exact: true }).waitFor()
  await menuTrigger(page, 'Новая подборка').click()
  await page.getByRole('menuitem', { name: 'Удалить тему' }).click()
  const confirm = page.getByRole('dialog', { name: 'Удалить тему' })
  await confirm.getByText('Слова останутся в словаре, а прогресс изучения сохранится.').waitFor()
  await confirm.getByRole('button', { name: 'Удалить тему' }).click()
  await page.getByRole('heading', { name: 'Темы', exact: true }).waitFor()
  assert.equal(await page.getByRole('link', { name: /^Новая подборка/ }).count(), 0)
  assert.deepEqual(await learningSnapshot(page), before)
  assert.deepEqual(errors, [])
})

test('Topic totals follow frequencies and cloud state while scheduled and free practice keep existing routes', async t => {
  const { context, page, errors } = await openTopics(390, 844, themeRoute)
  t.after(() => context.close())
  const before = await learningSnapshot(page)
  await page.locator('.dictionary-transliteration').getByText('пэримэ́но', { exact: true }).waitFor()
  const stat = (name: string) => page.locator('.topic-detail-stats > div').filter({ has: page.getByText(name, { exact: true }) }).locator('dd')
  assert.equal(await stat('Всего слов').textContent(), '3')
  assert.equal(await stat('К повтору').textContent(), '1')
  assert.equal(await stat('Новых').textContent(), '1')
  assert.equal(await stat('Исключено').textContent(), '1')
  await snap(page, 'topic-390')
  const priority = page.getByRole('combobox', { name: 'Приоритет новых слов' })
  await priority.click()
  await page.getByRole('option', { name: 'Изучать сейчас', exact: true }).click()
  assert.match((await priority.textContent())!, /Изучать сейчас/)
  assert.equal(await stat('Новых').textContent(), '1')
  assert.deepEqual(await learningSnapshot(page), before)

  await page.evaluate(async ({ url, key, now, field }) => {
    const prefs = await import(url + 'src/composables/wordPreferenceState.ts')
    prefs.mergeWordPreferences({ περιμένω: { frequency: { ...field, value: 'rare', at: now } } })
    const collections = await import(url + 'src/composables/studyCollectionState.ts')
    const data = JSON.parse(localStorage.getItem(key)!)
    const topic = Object.keys(data.collections)[0]
    data.words[topic].θάλασσα = { ...field, value: false, at: now }
    collections.reconcileCollections(data)
  }, { url: root, key, now, field: field(true) })
  assert.equal(await stat('К повтору').textContent(), '0')
  assert.equal(await stat('Всего слов').textContent(), '2')
  await page.evaluate(async ({ url, id, now, field }) => {
    const prefs = await import(url + 'src/composables/wordPreferenceState.ts')
    prefs.mergeWordPreferences({ [id]: { frequency: { ...field, value: 'paused', at: now } } })
  }, { url: root, id: noun.greek, now, field: field(true) })
  assert.equal(await button(page, 'Учить по плану').isDisabled(), true)
  assert.equal(await page.getByRole('link', { name: 'Свободная практика', exact: true }).count(), 1)
  await page.getByText('Сейчас в этой теме нет слов для занятия по плану.', { exact: true }).waitFor()
  await page.evaluate(async ({ url, id, now, field }) => {
    const prefs = await import(url + 'src/composables/wordPreferenceState.ts')
    prefs.mergeWordPreferences({ [id]: { frequency: { ...field, value: 'normal', at: now + 1 } } })
  }, { url: root, id: noun.greek, now, field: field(true) })
  await page.getByRole('link', { name: 'Учить по плану', exact: true }).click()
  await page.getByRole('heading', { name: 'План на сегодня', exact: true }).waitFor()
  assert.match(decodeURIComponent(page.url()), /#\/cards\?theme=collection:/)
  await page.goBack()
  await page.getByRole('link', { name: 'Свободная практика', exact: true }).click()
  await page.waitForURL(url => /^#\/topics\/collection:.*\/practice$/.test(decodeURIComponent(url.hash)))
  assert.deepEqual(await learningSnapshot(page), before)
  assert.deepEqual(errors, [])
})

test('Stale dialogs close on scope changes or removed topics and cannot save against the replacement', async t => {
  const { context, page, errors } = await openTopics()
  t.after(() => context.close())
  await search(page).fill('урока')
  await menuTrigger(page).click()
  await page.getByRole('menuitem', { name: 'Переименовать' }).click()
  const dialog = page.getByRole('dialog', { name: 'Переименовать тему' })
  const form = await dialog.locator('form').elementHandle()
  await page.getByRole('textbox', { name: 'Название темы' }).fill('Старое действие')
  await page.evaluate(async ({ url, replacement, incomingKey, entries }) => {
    localStorage.setItem(incomingKey, JSON.stringify(entries))
    const plan = await import(url + 'src/composables/studyPlanState.ts')
    const collections = await import(url + 'src/composables/studyCollectionState.ts')
    plan.activateStudyPlan(replacement)
    collections.activateCollections(replacement)
  }, { url: root, replacement: 'another-account', incomingKey: collectionStorageKey('another-account'), entries: entries[key] })
  await dialog.waitFor({ state: 'hidden' })
  await form!.evaluate(node => (node as HTMLFormElement).requestSubmit())
  assert.equal(await search(page).inputValue(), '')
  assert.equal(await collectionLink(page).count(), 1)
  assert.equal(await page.getByText('Старое действие').count(), 0)
  await menuTrigger(page).click()
  await page.getByRole('menuitem', { name: 'Переименовать' }).click()
  await dialog.waitFor()
  await page.evaluate(async ({ url, topic, now, revision }) => {
    const collections = await import(url + 'src/composables/studyCollectionState.ts')
    collections.reconcileCollections({ collections: { [topic]: {
      name: { value: 'Всё с урока', at: now - 60_000, revision },
      deleted: { value: true, at: now, revision },
    } }, words: {}, categories: {} })
  }, { url: root, topic, now, revision: topic })
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await collectionLink(page).count(), 0)
  assert.deepEqual(errors, [])
})

test('Mobile widths, doubled text and short viewports keep words, labels, and menus intact', async t => {
  const { context, page, errors } = await openTopics()
  t.after(() => context.close())
  await snap(page, 'catalog-390')
  await group(page, 'Повседневная жизнь').click()
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width <= 430 ? 560 : 800 })
    await assertFits(page)
    const minimum = await page.locator('.topics-page [data-slot=button]:visible, .topic-card-link:visible, .ui-collapsible-trigger:visible')
      .evaluateAll(items => items.every(item => { const { width, height } = item.getBoundingClientRect(); return width >= 44 && height >= 44 }))
    assert.ok(minimum, `44 px targets at ${width}`)
  }
  await collectionLink(page).click()
  const typeLabel = page.getByRole('cell', { name: 'Существительное', exact: true }).first()
  await typeLabel.waitFor()
  for (const [width, scale] of [[320, 100], [768, 100], [320, 200], [390, 200], [1024, 200]]) {
    await page.setViewportSize({ width, height: 490 })
    await page.evaluate(percent => { document.documentElement.style.fontSize = percent + '%' }, scale)
    await assertFits(page)
    const typeOverflows = await typeLabel.evaluate(node => {
      const range = document.createRange()
      range.selectNodeContents(node)
      const bounds = node.getBoundingClientRect()
      const text = range.getBoundingClientRect()
      return range.getClientRects().length !== 1 || text.left < bounds.left - 1 || text.right > bounds.right + 1
    })
    assert.equal(typeOverflows, false, `word type label at ${width}px, ${scale}%`)
  }
  await page.setViewportSize({ width: 320, height: 490 })
  await menuTrigger(page).click()
  await assertFits(page, page.getByRole('menu'))
  await page.keyboard.press('Escape')
  const nav = page.locator('.app-mobile-nav')
  const originalHeight = (await nav.boundingBox())!.height
  await page.evaluate(() => document.documentElement.style.setProperty('--ui-safe-bottom', '24px'))
  await page.waitForFunction(height => {
    const bar = document.querySelector<HTMLElement>('.app-mobile-nav')!
    const shell = document.querySelector('.page-shell')!
    return bar.offsetHeight >= height + 23 && parseFloat(getComputedStyle(shell).paddingBottom) === bar.offsetHeight
  }, originalHeight)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const lastWord = await page.locator('.dictionary-word-row').last().boundingBox()
  const navBounds = await nav.boundingBox()
  assert.ok(lastWord && navBounds && lastWord.y + lastWord.height <= navBounds.y)
  assert.deepEqual(errors, [])
})
