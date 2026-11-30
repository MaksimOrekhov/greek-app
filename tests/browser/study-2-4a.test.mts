import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'
import type { Browser, Locator, Page } from 'playwright-core'
import { words } from '../../src/data/words.ts'
import { DAY_MS, defaultStudySettings, studyDay } from '../../src/lib/dailyStudy.ts'
import { studyScopeKey } from '../../src/lib/studyPlanStorage.ts'

const { chromium, devices } = createRequire(import.meta.url)('playwright-core') as typeof import('playwright-core')
const now = Date.UTC(2026, 10, 30, 12)
const scope = studyScopeKey(null)
const widestGreek = words.reduce((longest, word) => word.greek.length > longest.greek.length ? word : longest)
const widestRussian = words.reduce((longest, word) => word.russian.length > longest.russian.length ? word : longest)
const demoWords = [widestGreek, widestRussian]
const entries = {
  [scope + 'settings']: { ...defaultStudySettings('UTC'), reviewLimit: 10 },
  [scope + 'portion']: { day: studyDay(now, 'UTC'), mode: 'today', ids: demoWords.map(word => word.greek), position: 0 },
  'greek-flashcards:spaced-repetition:v1': Object.fromEntries(demoWords.map(word => [word.greek, {
    intervalDays: 3, dueAt: now - 1000, lastReviewedAt: now - 4 * DAY_MS, repetitions: 2, lapses: 0, introducedAt: now - 8 * DAY_MS,
  }])),
}

let browser: Browser
let server: Awaited<ReturnType<typeof createServer>>
let root: string

before(async () => {
  process.env.VITE_SUPABASE_URL = ''
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = ''
  server = await createServer({ envDir: false, server: { host: '127.0.0.1', port: 0 } })
  await server.listen()
  root = server.resolvedUrls!.local[0]
  const executablePath = process.env.STUDY_CHROME_PATH
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
})

after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

async function openCards(width: number, height = 844, mobile = false, fallback = false) {
  const device = mobile ? devices[width === 390 ? 'iPhone 13' : 'Pixel 7'] : undefined
  const context = await browser.newContext({ ...device, viewport: { width, height }, reducedMotion: 'reduce' })
  await context.route(url => url.origin !== new URL(root).origin || (fallback && url.pathname.endsWith('.woff2')), route => route.abort())
  await context.addInitScript(data => {
    if (!sessionStorage.getItem('study-2-4a-initialized')) {
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, JSON.stringify(value))
      sessionStorage.setItem('study-2-4a-initialized', 'true')
    }
  }, entries)
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'warning' && /\b(?:Vue warn|DialogContent|ProgressRoot)\b/.test(message.text())) errors.push(message.text())
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text())
  })
  await page.clock.setFixedTime(now)
  await page.goto(root + '#/cards')
  await page.locator('.card-front .word-text').waitFor()
  await page.evaluate(() => document.fonts.ready)
  return { context, page, errors }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function assertFits(locator: Locator) {
  await locator.waitFor()
  const result = await locator.evaluate(element => {
    const rect = element.getBoundingClientRect()
    return { content: element.scrollWidth <= element.clientWidth + 1, onScreen: rect.left >= 0 && rect.right <= innerWidth + 1 }
  })
  assert.deepEqual(result, { content: true, onScreen: true }, await locator.innerText())
}

async function assertPageFits(page: Page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.STUDY_SCREENSHOTS_DIR
  if (!dir) return
  await mkdir(dir, { recursive: true })
  await page.screenshot({ path: dir + '/' + name + '-' + page.viewportSize()!.width + '.png', animations: 'disabled' })
}

test('The study layout keeps real long words, examples and ratings within the viewport', async () => {
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    const { context, page, errors } = await openCards(width, width === 320 ? 620 : 844, width === 390 || width === 430)
    try {
      const visibleNav = page.getByRole('navigation', { name: 'Главное меню', exact: true })
      await assertFits(visibleNav)
      const greek = page.locator('.card-face:not([inert]) .word-text')
      assert.equal(await greek.textContent(), widestGreek.greek)
      await assertFits(greek)
      await assertPageFits(page)
      if ([320, 390, 1440].includes(width)) await screenshot(page, 'cards')

      await button(page, 'Дальше').click()
      await page.locator('.card-flip').click()
      const translation = page.locator('.card-face:not([inert]) .word-text')
      assert.equal(await translation.textContent(), widestRussian.russian)
      await assertFits(translation)
      await assertPageFits(page)
      const ratings = page.locator('.review-ratings button')
      assert.equal(await ratings.count(), 4)
      for (const rating of await ratings.all()) {
        await rating.scrollIntoViewIfNeeded()
        await assertFits(rating)
        const box = await rating.boundingBox()
        assert.ok(box && box.width >= 44 && box.height >= 44)
        if (width < 980) {
          const nav = await visibleNav.boundingBox()
          assert.ok(nav && box.y + box.height <= nav.y + 1)
        }
      }
      if ([320, 390, 1440].includes(width)) {
        await translation.scrollIntoViewIfNeeded()
        await screenshot(page, 'card-long-translation')
      }
      assert.deepEqual(errors, [])
    } finally { await context.close() }
  }
})

test('Settings and word dialogs are keyboard-accessible and do not introduce or rate a new word', async t => {
  const { context, page, errors } = await openCards(390, 620, true)
  t.after(() => context.close())
  const snapshot = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)
    .filter(([key]) => /word-introductions|spaced-repetition|:review:/.test(key))))
  await button(page, 'Новые слова').click()
  const front = page.locator('.card-front .word-text')
  const selected = await front.textContent()
  const before = await snapshot()

  const preferences = button(page, 'Настройки слова')
  await preferences.click()
  const dialog = page.getByRole('dialog')
  await assertFits(dialog)
  assert.equal(await page.locator('.card-flip').getAttribute('aria-expanded'), 'false')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Настройки слова')

  const speech = page.getByRole('button', { name: /^Прослушать:/ })
  if (await speech.count()) await speech.click()
  assert.equal(await page.locator('.card-flip').getAttribute('aria-expanded'), 'false')

  await button(page, 'Настройки').click()
  await dialog.waitFor()
  const reviewGoal = page.getByRole('spinbutton', { name: 'Повторений в день' })
  assert.ok(await reviewGoal.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16))
  await reviewGoal.fill('15')
  await page.getByRole('switch', { name: 'Адаптивное обучение' }).press('Space')
  const choices = page.getByRole('group', { name: 'Язык на лицевой стороне карточки' })
  await choices.getByRole('button', { name: 'Ελληνικά' }).focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  await dialog.waitFor()
  await page.setViewportSize({ width: 390, height: 445 })
  await assertFits(dialog)
  await button(page, 'Сохранить').click()
  await dialog.waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Настройки')
  const settings = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), scope + 'settings')
  assert.equal(settings.reviewLimit, 15)
  assert.equal(settings.adaptive, false)
  assert.equal(await front.getAttribute('lang'), 'ru')
  assert.notEqual(await front.textContent(), selected)
  assert.deepEqual(await snapshot(), before)
  assert.deepEqual(errors, [])
})

test('Mobile navigation exposes nested routes and the account handles short viewports, offline and font fallback', async t => {
  const { context, page, errors } = await openCards(320, 560, true, true)
  t.after(() => context.close())
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await assertPageFits(page)
  await assertFits(page.locator('.card-front .word-text'))
  const more = button(page, 'Ещё')
  await more.click()
  const dialog = page.getByRole('dialog')
  await assertFits(dialog)
  assert.ok(await page.getByRole('link', { name: 'Глаголы', exact: true }).isVisible())
  await page.getByRole('link', { name: 'Тренажёры', exact: true }).click()
  await page.waitForURL('**/#/trainers')
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await more.getAttribute('aria-current'), 'location')
  await page.goto(root + '#/trainers/dialogues')
  await page.getByRole('heading', { name: 'Продолжи диалог', exact: true }).waitFor()
  assert.equal(await more.getAttribute('aria-current'), 'location')
  await more.press('Enter')
  await dialog.waitFor()
  await dialog.getByRole('link', { name: 'Правила чтения' }).click()
  await page.waitForURL('**/#/theory/reading')
  await dialog.waitFor({ state: 'hidden' })
  const navigation = page.getByRole('navigation', { name: 'Главное меню', exact: true })
  assert.equal(await navigation.getByRole('link', { name: 'Теория' }).getAttribute('aria-current'), 'location')

  await context.setOffline(true)
  const account = button(page, 'Аккаунт · Офлайн')
  await account.click()
  await dialog.getByText('Нет подключения к интернету').waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Аккаунт · Офлайн')
  await context.setOffline(false)
  await button(page, 'Аккаунт · Гость').waitFor()
  await assertPageFits(page)
  assert.deepEqual(errors, [])
})
