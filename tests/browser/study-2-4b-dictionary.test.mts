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
const lesson = '10000000-0000-4000-8000-000000000001'
const target = '10000000-0000-4000-8000-000000000002'
const duplicate = '10000000-0000-4000-8000-000000000003'
const longName = 'Слова для практики и повторения после сегодняшнего занятия!!'
const key = collectionStorageKey(null)
const preferencesKey = wordPreferenceStorageKey(null)
const progressKey = 'greek-flashcards:spaced-repetition:v1'
const introductionsKey = 'greek-flashcards:word-introductions:v1'
const scope = studyScopeKey(null)
const field = <T,>(value: T) => ({ value, at: now - 60_000, revision: lesson })
const entries = {
  [key]: {
    collections: { [lesson]: { name: field('Урок с ёлкой') }, [target]: { name: field(longName) }, [duplicate]: { name: field(longName) } },
    categories: {},
    words: { [lesson]: { περιμένω: field(true), θάλασσα: field(true) } },
  },
  [preferencesKey]: { περιμένω: { frequency: field('often') } },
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

async function openDictionary(width = 390, height = 844, path = '/dictionary') {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', timezoneId: 'UTC' })
  await context.route(url => url.origin !== new URL(root).origin, route => route.abort())
  await context.addInitScript(seed => {
    if (sessionStorage.getItem('dictionary-fixture')) return
    for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, JSON.stringify(value))
    sessionStorage.setItem('dictionary-fixture', 'ready')
  }, entries)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'warning' && /(?:Vue warn|DialogContent|ComboboxContent)/.test(message.text())) errors.push(message.text())
  })
  page.setDefaultTimeout(7500)
  await page.clock.setFixedTime(now)
  await page.goto(root + '#' + path)
  await page.locator('.dictionary-result-count').waitFor()
  await page.evaluate(() => document.fonts.ready)
  return { context, page, errors }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const search = (page: Page) => page.getByRole('searchbox', { name: 'Поиск по словарю' })
const row = (page: Page, word: string) => page.locator('.dictionary-word-row').filter({
  has: page.locator('.dictionary-greek').getByText(word, { exact: true }),
})
const selection = (page: Page) => page.getByRole('region', { name: 'Выбранные слова' })
const filter = (page: Page) => page.getByRole('dialog', { name: 'Фильтры словаря' })
const settings = (page: Page) => page.getByRole('dialog', { name: /^Повторение слова/ })

async function openFilters(page: Page) {
  await page.getByRole('button', { name: /^Фильтры(?: · \d+)?$/ }).click()
  await filter(page).waitFor()
}
async function chooseSelect(page: Page, label: string, value: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: value, exact: true }).click()
}
async function chooseTopic(page: Page, field: string, query: string, name: string, index = 0) {
  const input = page.getByRole('combobox', { name: field, exact: true })
  await input.fill(query)
  await page.getByRole('option', { name, exact: true }).nth(index).click()
}
async function selectWord(page: Page, word: string) {
  await page.getByRole('checkbox', { name: 'Выбрать ' + word, exact: true }).click()
}
async function bulk(page: Page, action: string) {
  await button(page, 'Действия').click()
  await button(page, action).click()
}
async function snap(page: Page, label: string) {
  const dir = process.env.DICTIONARY_SCREENSHOTS_DIR
  if (!dir) return
  await mkdir(dir, { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: dir + '/' + label + '.png', scale: 'css', animations: 'disabled' })
}
async function stored(page: Page, name: string) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)!), name)
}
async function studySnapshot(page: Page) {
  return page.evaluate(async ({ fixture, progressKey, introductionsKey, scope }) => {
    const { learningSnapshot } = await import(fixture) as typeof import('./study-2-3-fixture.ts')
    const { priorities, ...study } = learningSnapshot()
    const keys = Object.keys(localStorage).filter(key => key === progressKey || key === introductionsKey ||
      key.startsWith(scope + 'review:') || key.startsWith(scope + 'extra:') || key === scope + 'settings').sort()
    return { ...study, persisted: Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)])) }
  }, { fixture: root + 'tests/browser/study-2-3-fixture.ts', progressKey, introductionsKey, scope })
}
async function assertFits(page: Page, control?: Locator) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page overflow')
  if (control) {
    await page.waitForFunction(el => {
      const box = el.getBoundingClientRect()
      return box.x >= -1 && box.y >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1
    }, await control.elementHandle())
  }
}

test('Shared search retains Greek and Russian stress and works within a personal topic', async t => {
  const { context, page, errors } = await openDictionary(1440, 900)
  t.after(() => context.close())
  assert.equal(await page.locator('.dictionary-word-row').count(), words.length)
  await snap(page, 'dictionary-1440')
  await page.setViewportSize({ width: 390, height: 844 })
  await snap(page, 'dictionary-390')
  for (const query of ['περιμενω', 'ΠΕΡΙΜΕΝΩ', 'пэримэно', 'ПЭРИМЭНО', 'пэримэ́но']) {
    await search(page).fill(query)
    await row(page, 'περιμένω').getByText('пэримэ́но', { exact: true }).waitFor()
  }
  await search(page).fill('нет такого запроса')
  await page.getByText('Ничего не найдено. Измените запрос или фильтры.').waitFor()
  await button(page, 'Очистить поиск').click()
  assert.equal(await search(page).inputValue(), '')
  await page.goto(root + '#/topics/collection:' + lesson)
  await search(page).fill('пэримэно')
  assert.equal(await page.locator('.dictionary-word-row').count(), 1)
  await row(page, 'περιμένω').waitFor()
  await page.locator('.dictionary-view').evaluate(node => node.scrollIntoView({ block: 'center' }))
  await snap(page, 'topic-390')
  await search(page).fill('эфхаристо')
  await page.getByText('Ничего не найдено. Измените запрос или фильтры.').waitFor()
  assert.deepEqual(errors, [])
})

test('Dialog filters use Select and Combobox with a draft and independent removable conditions', async t => {
  const { context, page, errors } = await openDictionary(390, 710)
  t.after(() => context.close())
  await openFilters(page)
  await chooseSelect(page, 'Часть речи', 'Глагол')
  await chooseSelect(page, 'Статус', 'Повторить')
  await chooseSelect(page, 'Частота', 'Чаще')
  const themeInput = page.getByRole('combobox', { name: 'Тема или категория', exact: true })
  await themeInput.fill('урок с елкой')
  await assertFits(page, page.getByRole('listbox'))
  await snap(page, 'theme-combobox-390')
  await page.keyboard.press('Escape')
  await page.getByRole('listbox').waitFor({ state: 'hidden' })
  await filter(page).waitFor()
  await chooseTopic(page, 'Тема или категория', 'УРОК С ЕЛКОЙ', 'Урок с ёлкой')
  await button(page, 'Применить').click()
  assert.equal(await page.locator('.dictionary-word-row').count(), 1)
  await row(page, 'περιμένω').waitFor()
  await snap(page, 'active-filters-390')
  await search(page).fill('пэримэно')
  await openFilters(page)
  await chooseSelect(page, 'Частота', 'Реже')
  await button(page, 'Отмена').click()
  assert.equal(await page.locator('.dictionary-word-row').count(), 1)
  await openFilters(page)
  await chooseSelect(page, 'Статус', 'Выучено')
  await page.keyboard.press('Escape')
  await filter(page).waitFor({ state: 'hidden' })
  await button(page, 'Снять фильтр Чаще').click()
  assert.equal(await page.getByRole('button', { name: 'Фильтры · 3' }).count(), 1)
  await button(page, 'Сбросить все').click()
  assert.equal(await search(page).inputValue(), 'пэримэно')
  assert.equal(await page.locator('.dictionary-word-row').count(), 1)
  await button(page, 'Очистить поиск').click()
  assert.equal(await page.locator('.dictionary-word-row').count(), words.length)
  assert.deepEqual(errors, [])
})

test('Selection, frequency, priority and guarded undo preserve review data', async t => {
  const { context, page, errors } = await openDictionary()
  t.after(() => context.close())
  const before = await studySnapshot(page)
  await search(page).fill('пэримэно')
  await button(page, 'Выбрать слова').click()
  await selectWord(page, 'περιμένω')
  await openFilters(page)
  await button(page, 'Отмена').click()
  await selection(page).getByText('Выбрано 1').waitFor()
  await search(page).fill('калимэра')
  await selection(page).getByText('Выбрано 0').waitFor()
  await button(page, 'Все результаты · 1').click()
  await selection(page).getByText('Выбрано 1').waitFor()
  await snap(page, 'selection-390')
  await button(page, 'Действия').click()
  await snap(page, 'bulk-390')
  await button(page, 'Повторять реже').click()
  await button(page, 'Применить').click()
  await row(page, 'καλημέρα').getByText('Реже', { exact: true }).waitFor()
  await button(page, 'Выбрать слова').click()
  await selectWord(page, 'καλημέρα')
  await bulk(page, 'Не повторять')
  await page.getByText('Слов будет исключено из автоматических занятий: 1. Прогресс сохранится.').waitFor()
  await button(page, 'Применить').click()
  await row(page, 'καλημέρα').getByText('Не повторять', { exact: true }).waitFor()
  await button(page, 'Отменить').click()
  await row(page, 'καλημέρα').getByText('Реже', { exact: true }).waitFor()

  await button(page, 'Выбрать слова').click()
  await selectWord(page, 'καλημέρα')
  await bulk(page, 'Изучить следующими')
  await button(page, 'Применить').click()
  await row(page, 'καλημέρα').getByText('В приоритетной очереди').waitFor()
  assert.equal((await stored(page, preferencesKey)).καλημέρα.frequency.value, 'rare')
  await button(page, 'Отменить').click()
  await row(page, 'καλημέρα').getByText('В приоритетной очереди').waitFor({ state: 'hidden' })

  await button(page, 'Выбрать слова').click()
  await selectWord(page, 'καλημέρα')
  await bulk(page, 'Не повторять')
  await button(page, 'Применить').click()
  await page.evaluate(async ({ root, now, field }) => {
    const state = await import(root + 'src/composables/wordPreferenceState.ts')
    state.mergeWordPreferences({ καλημέρα: { frequency: { ...field, value: 'often', at: now + 500 } } })
  }, { root, now, field: field('often') })
  await button(page, 'Отменить').click()
  await row(page, 'καλημέρα').getByText('Чаще', { exact: true }).waitFor()
  assert.deepEqual(await studySnapshot(page), before)
  assert.deepEqual(errors, [])
})

test('Changing the effective schedule restores focus when a filtered individual row disappears', async t => {
  const { context, page, errors } = await openDictionary()
  t.after(() => context.close())
  const before = await studySnapshot(page)
  await page.getByRole('button', { name: /^Пора повторить/ }).click()
  await button(page, 'Настройки слова περιμένω').click()
  await settings(page).getByRole('button', { name: /^Обычно/ }).click()
  await page.getByText('Ничего не найдено. Измените запрос или фильтры.').waitFor()
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Поиск по словарю')
  const after = await studySnapshot(page)
  assert.deepEqual(after, before)
  assert.deepEqual(errors, [])
})

test('Membership actions use stable IDs, support addTo, creation and removal from a personal theme', async t => {
  const { context, page, errors } = await openDictionary()
  t.after(() => context.close())
  const before = await studySnapshot(page)
  await search(page).fill('эфхаристо')
  await button(page, 'Выбрать слова').click()
  await selectWord(page, 'ευχαριστώ')
  await bulk(page, 'Добавить в тему')
  await chooseTopic(page, 'Тема назначения', 'после сегодняшнего', longName, 1)
  await button(page, 'Применить').click()
  let snapshot = await stored(page, key)
  assert.equal(snapshot.words[duplicate].ευχαριστώ.value, true)
  assert.equal(snapshot.words[target]?.ευχαριστώ, undefined)

  await page.goto(root + '#/dictionary?addTo=' + target)
  await page.getByText('Добавление слов в тему:', { exact: false }).waitFor()
  await search(page).fill('эфхаристо')
  await selectWord(page, 'ευχαριστώ')
  await button(page, 'Действия').click()
  assert.equal(await page.getByRole('combobox', { name: 'Тема назначения' }).inputValue(), longName)
  await button(page, 'Применить').click()
  assert.equal((await stored(page, key)).words[target].ευχαριστώ.value, true)
  await page.getByRole('link', { name: 'К теме', exact: true }).click()
  await row(page, 'ευχαριστώ').waitFor()
  await button(page, 'Выбрать слова').click()
  await selectWord(page, 'ευχαριστώ')
  await bulk(page, 'Удалить из текущей темы')
  await button(page, 'Применить').click()
  await page.getByText('В этой теме пока нет слов.', { exact: false }).waitFor()
  assert.equal((await stored(page, key)).words[target].ευχαριστώ.value, false)
  assert.equal((await stored(page, key)).words[duplicate].ευχαριστώ.value, true)

  await page.goto(root + '#/dictionary')
  await search(page).fill('эфхаристо')
  await button(page, 'Выбрать слова').click()
  await selectWord(page, 'ευχαριστώ')
  await bulk(page, 'Создать новую тему')
  await page.getByRole('textbox', { name: 'Название темы' }).fill('Слова благодарности')
  await button(page, 'Применить').click()
  snapshot = await stored(page, key)
  const created = Object.keys(snapshot.collections).find(id => snapshot.collections[id].name.value === 'Слова благодарности')!
  assert.equal(snapshot.words[created].ευχαριστώ.value, true)
  assert.deepEqual(await studySnapshot(page), before)
  assert.deepEqual(errors, [])
})

test('A deleted target, unavailable addTo and changed account cannot redirect or reuse bulk edits', async t => {
  const { context, page, errors } = await openDictionary()
  t.after(() => context.close())
  await search(page).fill('калимэра')
  await button(page, 'Выбрать слова').click()
  await selectWord(page, 'καλημέρα')
  await bulk(page, 'Добавить в тему')
  await chooseTopic(page, 'Тема назначения', 'после сегодняшнего', longName)
  const input = page.getByRole('combobox', { name: 'Тема назначения' })
  await input.fill('Слова для')
  await page.getByRole('listbox').waitFor()
  await page.evaluate(async ({ root, target, now, field }) => {
    const state = await import(root + 'src/composables/studyCollectionState.ts')
    state.reconcileCollections({ collections: { [target]: { name: field, deleted: { ...field, value: true, at: now } } }, words: {}, categories: {} })
  }, { root, target, now, field: field(longName) })
  await page.getByText('Выбранная тема недоступна.', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await input.inputValue(), '')
  assert.equal(await button(page, 'Применить').isDisabled(), true)
  assert.equal((await stored(page, key)).words[duplicate]?.καλημέρα, undefined)
  await button(page, 'Отмена').click()

  await bulk(page, 'Повторять реже')
  const form = await page.getByRole('dialog', { name: 'Выбрано слов: 1' }).locator('form').elementHandle()
  await page.evaluate(async ({ root }) => {
    const plan = await import(root + 'src/composables/studyPlanState.ts')
    plan.activateStudyPlan('another-account')
  }, { root })
  await page.getByRole('dialog', { name: 'Выбрано слов: 1' }).waitFor({ state: 'hidden' })
  await form!.evaluate(node => (node as HTMLFormElement).requestSubmit())
  assert.equal((await stored(page, preferencesKey)).καλημέρα, undefined)
  assert.equal(await selection(page).count(), 0)
  await page.goto(root + '#/dictionary?addTo=missing-collection')
  await page.getByText('Тема для добавления слов недоступна.', { exact: true }).waitFor()
  assert.equal(await selection(page).count(), 0)
  assert.deepEqual(errors, [])
})

test('Unconfirmed topic text blocks filter submission until an option is chosen or typing is cancelled', async t => {
  const { context, page, errors } = await openDictionary()
  t.after(() => context.close())
  await openFilters(page)
  await chooseTopic(page, 'Тема или категория', 'Урок', 'Урок с ёлкой')
  const input = page.getByRole('combobox', { name: 'Тема или категория', exact: true })
  const apply = button(page, 'Применить')
  await input.fill('Глаголы')
  await page.getByRole('option', { name: 'Глаголы', exact: true }).waitFor()
  await filter(page).getByText('Часть речи', { exact: true }).click()
  assert.equal(await input.inputValue(), 'Глаголы')
  assert.equal(await apply.isDisabled(), true)
  await filter(page).locator('form').evaluate(form => (form as HTMLFormElement).requestSubmit())
  await filter(page).waitFor()
  await input.fill('')
  assert.equal(await input.inputValue(), '')
  assert.equal(await apply.isDisabled(), true)
  await input.press('Escape')
  await page.getByRole('listbox').waitFor({ state: 'hidden' })
  assert.equal(await input.inputValue(), 'Урок с ёлкой')
  await apply.click()
  await button(page, 'Снять фильтр Урок с ёлкой').waitFor()
  assert.equal(await page.locator('.dictionary-word-row').count(), 2)
  assert.deepEqual(errors, [])
})

test('Unconfirmed destination text cannot apply a previous or prefilled UUID', async t => {
  const { context, page, errors } = await openDictionary()
  t.after(() => context.close())
  await search(page).fill('эфхаристо')
  await button(page, 'Выбрать слова').click()
  await selectWord(page, 'ευχαριστώ')
  await bulk(page, 'Добавить в тему')
  await chooseTopic(page, 'Тема назначения', 'Урок', 'Урок с ёлкой')
  const input = page.getByRole('combobox', { name: 'Тема назначения', exact: true })
  const apply = button(page, 'Применить')
  const form = page.getByRole('dialog', { name: 'Выбрано слов: 1' }).locator('form')
  await input.fill('после сегодняшнего')
  assert.equal(await apply.isDisabled(), true)
  await form.evaluate(node => (node as HTMLFormElement).requestSubmit())
  assert.equal((await stored(page, key)).words[lesson].ευχαριστώ, undefined)
  await button(page, 'Отмена').click()

  await page.goto(root + '#/dictionary?addTo=' + target)
  await search(page).fill('эфхаристо')
  await selectWord(page, 'ευχαριστώ')
  await button(page, 'Действия').click()
  assert.equal(await input.inputValue(), longName)
  await input.fill('Урок')
  assert.equal(await apply.isDisabled(), true)
  await input.fill('')
  assert.equal(await apply.isDisabled(), true)
  await form.evaluate(node => (node as HTMLFormElement).requestSubmit())
  assert.equal((await stored(page, key)).words[target], undefined)
  await input.press('Escape')
  assert.equal(await input.inputValue(), longName)
  await chooseTopic(page, 'Тема назначения', 'Урок', 'Урок с ёлкой')
  await apply.click()
  const data = await stored(page, key)
  assert.equal(data.words[lesson].ευχαριστώ.value, true)
  assert.equal(data.words[target], undefined)
  assert.deepEqual(errors, [])
})

test('Checkbox exposes a white computed check, preserves focus, and has a 44px hit area in all states', async t => {
  const { context, page, errors } = await openDictionary()
  t.after(() => context.close())
  await page.evaluate(async url => {
    const { mountCheckboxStates } = await import(url + 'tests/browser/dictionary-scale-fixture.ts')
    mountCheckboxStates()
  }, root)
  const checkbox = page.getByRole('checkbox', { name: 'Проверочный флажок' })
  const disabled = page.getByRole('checkbox', { name: 'Недоступный флажок' })
  const mark = checkbox.locator('.ui-checkbox-mark')
  assert.equal(await checkbox.getAttribute('data-slot'), 'checkbox')
  assert.equal(await checkbox.getAttribute('aria-checked'), 'false')
  assert.equal(await mark.locator('svg').count(), 0)
  await checkbox.focus()
  await page.keyboard.press('Space')
  assert.equal(await checkbox.getAttribute('aria-checked'), 'true')
  const outline = await checkbox.evaluate(el => {
    const style = getComputedStyle(el)
    return { focused: el.matches(':focus-visible'), width: style.outlineWidth, style: style.outlineStyle }
  })
  assert.ok(outline.focused && parseFloat(outline.width) >= 2 && outline.style === 'solid', JSON.stringify(outline))
  assert.equal(await disabled.isDisabled(), true)

  for (const control of [checkbox, disabled]) {
    const bounds = (await control.boundingBox())!
    assert.ok(bounds.width >= 44 && bounds.height >= 44)
    const indicator = control.locator('.ui-checkbox-mark')
    await page.waitForFunction(el => getComputedStyle(el).backgroundColor !== 'rgb(255, 255, 255)', await indicator.elementHandle())
    const colors = await indicator.evaluate(el => ({
      stroke: getComputedStyle(el.querySelector('svg')!).stroke,
      background: getComputedStyle(el).backgroundColor,
    }))
    assert.equal(colors.stroke, 'rgb(255, 255, 255)', JSON.stringify(colors))
    assert.match(colors.background, /^rgb\(\d+, \d+, \d+\)$/)
    const linear = colors.background.match(/\d+/g)!.map(Number).map(value => {
      const channel = value / 255
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
    assert.ok(1.05 / (luminance + 0.05) >= 4.5)
  }
  await page.keyboard.press('Space')
  assert.equal(await checkbox.getAttribute('aria-checked'), 'false')
  const bounds = (await checkbox.boundingBox())!
  assert.ok(bounds.width >= 44 && bounds.height >= 44)
  assert.deepEqual(errors, [])
})

test('Responsive rows and lower selection bar fit long content and doubled text', async t => {
  const { context, page, errors } = await openDictionary(320, 620)
  t.after(() => context.close())
  const longest = words.slice().sort((a, b) => b.russian.length - a.russian.length)[0]
  const longGreek = words.slice().sort((a, b) => b.greek.length - a.greek.length)[0]
  const longReading = words.slice().sort((a, b) => b.transliteration.length - a.transliteration.length)[0]
  await search(page).fill(longest.greek)
  await row(page, longest.greek).getByText(longest.russian, { exact: true }).waitFor()
  await row(page, longest.greek).evaluate(node => node.scrollIntoView({ block: 'center' }))
  await snap(page, 'long-word-320')
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width <= 430 ? 530 : 820 })
    for (const scale of [100, 200]) {
      await page.evaluate(async value => {
        document.documentElement.style.fontSize = value + '%'
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      }, scale)
      await page.waitForFunction(value => parseFloat(getComputedStyle(document.documentElement).fontSize) === 16 * value / 100, scale)
      for (const word of [longest, longGreek, longReading]) {
        await search(page).fill(word.greek)
        await row(page, word.greek).waitFor()
        await assertFits(page)
        const overflowing = await row(page, word.greek).locator('td').evaluateAll(cells => cells.filter(cell => cell.scrollWidth > cell.clientWidth + 1)
          .map(cell => ({ text: cell.textContent, column: cell.className, scroll: cell.scrollWidth, client: cell.clientWidth,
            fontSize: getComputedStyle(cell).fontSize, root: getComputedStyle(document.documentElement).fontSize })))
        assert.deepEqual(overflowing, [], `${width}px, ${scale}%`)
      }
      const searchBox = await search(page).boundingBox()
      assert.ok(searchBox && searchBox.height >= 44)
    }
  }
  await page.setViewportSize({ width: 320, height: 530 })
  await search(page).fill('пэримэно')
  await button(page, 'Выбрать слова').click()
  await selectWord(page, 'περιμένω')
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--ui-safe-bottom', '24px')
    window.scrollTo(0, document.documentElement.scrollHeight)
  })
  await page.waitForFunction(() => {
    const bar = document.querySelector('.dictionary-bulk-actions')!
    const nav = document.querySelector('.app-mobile-nav')!
    const row = document.querySelector('.dictionary-word-row')!
    return row.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top + 1 &&
      bar.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top + 1
  })
  await assertFits(page, selection(page))
  await button(page, 'Действия').click()
  await assertFits(page, page.getByRole('dialog', { name: 'Выбрано слов: 1' }))
  await page.keyboard.press('Escape')
  await openFilters(page)
  await page.getByRole('combobox', { name: 'Тема или категория', exact: true }).fill('урок с елкой')
  const list = page.getByRole('listbox')
  await list.scrollIntoViewIfNeeded()
  await assertFits(page, list)
  await page.keyboard.press('Escape')
  await filter(page).waitFor()
  await button(page, 'Отмена').click()
  assert.deepEqual(errors, [])
})

test('All-result selection covers temporary 1000- and 2000-word dictionaries', async t => {
  const { context, page, errors } = await openDictionary()
  t.after(() => context.close())
  await page.goto(root + '#/topics')
  await page.getByRole('heading', { name: 'Темы', exact: true }).waitFor()
  for (const count of [1000, 2000]) {
    await page.evaluate(async ({ root, count }) => {
      const { mountDictionaryScale } = await import(root + 'tests/browser/dictionary-scale-fixture.ts')
      const runtime = window as Window & { clearScale?: () => void }
      runtime.clearScale?.()
      runtime.clearScale = mountDictionaryScale(count)
    }, { root, count })
    await page.getByText('Найдено слов: ' + count, { exact: true }).waitFor()
    // Both bulk clicks timed out on macOS Actions. The 2000-row update took up to 18.045 s
    // through paint (run 49284992160). Keep the usual 7.5 s for all other cases.
    const bulkClick = count === 2000 && process.env.GITHUB_ACTIONS === 'true' && process.platform === 'darwin'
      ? { timeout: 20_000 } : undefined
    await button(page, 'Выбрать слова').click(bulkClick)
    await button(page, 'Все результаты · ' + count).click(bulkClick)
    await selection(page).getByText('Выбрано ' + count, { exact: true }).waitFor()
    assert.equal(await page.getByRole('checkbox', { checked: true }).count(), count)
    await search(page).fill('пэримэно')
    await selection(page).getByText('Выбрано 0', { exact: true }).waitFor()
    await row(page, 'περιμένω').waitFor()
    await assertFits(page)
  }
  assert.deepEqual(errors, [])
})

for (const stage of [
  { label: 'P81/W35', from: 587, to: 628, word: 'ηλιοθεραπεία', queries: ['ηλιοθεραπεία', 'ηλιοθεραπεια', 'солнечные ванны', 'илиосэрапиа'] },
  { label: 'P84/W39', from: 628, to: words.length, word: 'διεύθυνση', queries: ['διεύθυνση', 'διευθυνση', 'адрес', 'зиэфсинси'] },
]) {
  test(stage.label + ' cards are searchable, fit mobile Study and enter the saved T5 rotation', async t => {
    const { context, page, errors } = await openDictionary(390, 844)
    t.after(() => context.close())
    const added = words.slice(stage.from, stage.to)
    const longestWord = added.reduce((a, b) => a.greek.length >= b.greek.length ? a : b)
    const longestMeaning = added.reduce((a, b) => a.russian.length >= b.russian.length ? a : b)
    const longestExample = added.reduce((a, b) => {
      const length = (word: typeof a) => Math.max(...word.examples.map(({ greek }) => greek.length))
      return length(a) >= length(b) ? a : b
    })
    const searchedCard = added.find(card => card.greek === stage.word)!
    for (const query of stage.queries) {
      await search(page).fill(query)
      await row(page, searchedCard.greek).getByText(searchedCard.transliteration, { exact: true }).waitFor()
      await assertFits(page)
    }

    for (const category of new Set(added.map(word => word.category))) {
      await page.goto(root + '#/topics/' + encodeURIComponent('category:' + category))
      await page.getByRole('heading', { name: category, exact: true }).waitFor()
      for (const card of added.filter(word => word.category === category)) await row(page, card.greek).waitFor()
      await assertFits(page)
    }

    const sample = [...new Set([longestWord, longestMeaning, longestExample])]
    const ids = sample.map(({ greek }) => greek)
    const fixture = {
      ...entries,
      [key]: {
        ...entries[key],
        words: { ...entries[key].words, [lesson]: Object.fromEntries(ids.map(id => [id, field(true)])) },
      },
      [scope + 'settings']: { ...entries[scope + 'settings'], newLimit: ids.length },
    }
    await page.evaluate(data => {
      for (const [storageKey, value] of Object.entries(data)) localStorage.setItem(storageKey, JSON.stringify(value))
    }, fixture)
    await page.addInitScript(() => {
      const speech = window.speechSynthesis
      const utterances: { text: string; lang: string }[] = []
      Object.assign(window, { checkedUtterances: utterances })
      speech.getVoices = () => []
      speech.speak = utterance => {
        utterances.push({ text: utterance.text, lang: utterance.lang })
        utterance.dispatchEvent(new Event('start'))
      }
    })
    await page.goto(root + '#/cards?theme=' + encodeURIComponent('collection:' + lesson))
    await page.reload()
    await page.getByRole('heading', { name: 'План на сегодня' }).waitFor()
    await button(page, 'Начать занятие').click()
    const face = page.locator('.flashcard .card-face:not([inert])')
    const seen = new Set<string>()
    for (const _card of sample) {
      await face.locator('.word-text').waitFor()
      const greek = (await face.locator('.word-text').textContent())!
      const card = sample.find(entry => entry.greek === greek)!
      assert.ok(card, greek)
      seen.add(greek)
      await assertFits(page)
      assert.ok(await face.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
      await page.setViewportSize({ width: 320, height: 700 })
      await assertFits(page)
      assert.ok(await face.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
      await button(page, 'Прослушать: ' + greek).click()
      await page.locator('.card-flip').click()
      assert.equal(await face.locator('.word-text').textContent(), card.russian)
      assert.ok(await face.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
      for (const example of card.examples) {
        const phrase = page.locator('.example-item').filter({ has: page.getByText(example.greek, { exact: true }) })
        await phrase.getByText(example.transliteration, { exact: true }).waitFor()
        await phrase.getByText(example.russian, { exact: true }).waitFor()
        assert.ok(await phrase.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
        await button(page, 'Прослушать пример: ' + example.greek).click()
      }
      await assertFits(page)
      await page.setViewportSize({ width: 390, height: 844 })
      await assertFits(page)
      await page.locator('.rating-good').click()
    }
    assert.deepEqual(seen, new Set(ids))
    await page.getByText('Дневной лимит новых слов использован.', { exact: true }).waitFor()
    const introduced = await stored(page, introductionsKey)
    assert.deepEqual(Object.keys(introduced).sort(), [...ids].sort())
    const spoken = await page.evaluate(() => (window as unknown as { checkedUtterances: { text: string; lang: string }[] }).checkedUtterances)
    const expectedUtterances = sample.flatMap(card => [card.greek, ...card.examples.map(({ greek }) => greek)]).sort()
    assert.deepEqual(spoken.map(({ text }) => text).sort(), expectedUtterances)
    assert.ok(spoken.every(({ lang }) => lang === 'el-GR'))

    const t5Key = 'greek-app:vocabulary-match:cycle:v1'
    const original = words.slice(0, stage.from).map(({ greek }) => 'dictionary:' + greek)
    await page.evaluate(({ t5Key, original }) => localStorage.setItem(t5Key, JSON.stringify({
      version: 1, cycle: 0, order: original, completedIds: original,
    })), { t5Key, original })
    await page.goto(root + '#/trainers/vocabulary/match-pairs')
    const options = page.locator('.match-column').last().locator('.match-option')
    await options.first().waitFor()
    const newWords = new Set(words.slice(stage.from).map(({ greek }) => greek))
    const answers = await options.allTextContents()
    assert.equal(answers.length, 4)
    assert.ok(answers.every(answer => newWords.has(answer.trim())), answers.join(', '))
    assert.deepEqual(await stored(page, introductionsKey), introduced)
    assert.deepEqual(errors, [])
  })
}

test('P81 review keeps Greek variants out of Russian glosses and indexes both grammar tags', async t => {
  const { context, page, errors } = await openDictionary()
  t.after(() => context.close())

  for (const [word, meaning] of [['απαντάω', 'отвечать'], ['τηλεφωνάω', 'звонить по телефону']]) {
    await search(page).fill(meaning)
    await row(page, word).getByText(meaning, { exact: true }).waitFor()
  }

  const dualTagged = ['μόνος', 'όλος']
  for (const grammaticalTag of ['Прилагательное', 'Местоимение']) {
    await search(page).fill(grammaticalTag)
    for (const word of dualTagged) await row(page, word).waitFor()
    await search(page).fill('')
    await openFilters(page)
    await chooseSelect(page, 'Часть речи', grammaticalTag)
    await button(page, 'Применить').click()
    for (const word of dualTagged) {
      await search(page).fill(word)
      await row(page, word).waitFor()
    }
    await search(page).fill('απαντάω')
    await page.getByText('Ничего не найдено. Измените запрос или фильтры.').waitFor()
    await button(page, 'Снять фильтр ' + grammaticalTag).click()
  }
  assert.deepEqual(errors, [])
})
