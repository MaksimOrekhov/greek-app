import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { createServer } from './browserServer.ts'
import type { Browser, Locator, Page } from 'playwright-core'
import { words } from '../../src/data/words.ts'
import { DAY_MS, defaultStudySettings, studyDay } from '../../src/lib/dailyStudy.ts'
import { collectionStorageKey } from '../../src/lib/studyCollectionStorage.ts'
import { studyScopeKey } from '../../src/lib/studyPlanStorage.ts'

const { chromium, devices } = createRequire(import.meta.url)('playwright-core') as typeof import('playwright-core')
const now = Date.UTC(2026, 10, 30, 12)
const scope = studyScopeKey(null)
const topic = '10000000-0000-4000-8000-000000000033'
const title = 'Разговор в греческом кафе и покупки после вечернего занятия.'
const theme = 'collection:' + topic
const field = <T,>(value: T) => ({ value, at: now - 60_000, revision: topic })
const longestTranslation = words.reduce((a, b) => a.russian.length > b.russian.length ? a : b)
const longestGreek = words.reduce((a, b) => a.greek.length > b.greek.length ? a : b)
const longestExample = words.reduce((a, b) => {
  const length = (word: typeof a) => Math.max(...word.examples.map(example => example.greek.length))
  return length(a) > length(b) ? a : b
})
const sample = [longestTranslation, longestGreek, longestExample]
const ids = sample.map(word => word.greek)
const entries = {
  [collectionStorageKey(null)]: {
    collections: { [topic]: { name: field(title) } }, categories: {},
    words: { [topic]: Object.fromEntries(ids.map(id => [id, field(true)])) },
  },
  [scope + 'settings']: { ...defaultStudySettings('UTC'), reviewLimit: 10 },
  [scope + 'portion']: { day: studyDay(now, 'UTC'), mode: 'today', ids, position: 0 },
  'greek-flashcards:spaced-repetition:v1': Object.fromEntries(ids.map(id => [id, {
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

async function openPractice(width: number, height: number, reducedMotion: 'reduce' | 'no-preference' = 'reduce', cards = false) {
  const device = width < 500 ? devices[width === 390 ? 'iPhone 13' : 'Pixel 7'] : undefined
  const context = await browser.newContext({ ...device, viewport: { width, height }, reducedMotion, timezoneId: 'UTC' })
  await context.route(url => url.origin !== new URL(root).origin, route => route.abort())
  await context.addInitScript(seed => {
    if (sessionStorage.getItem('practice-fixture')) return
    for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, JSON.stringify(value))
    sessionStorage.setItem('practice-fixture', 'ready')
  }, entries)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'warning' && /(?:Vue warn|DialogContent|ProgressRoot)/.test(message.text())) errors.push(message.text())
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text())
  })
  await page.clock.setFixedTime(now)
  await page.goto(root + (cards ? '#/cards' : '#/topics/' + theme + '/practice'))
  await page.locator('#page-title').waitFor()
  await page.evaluate(() => document.fonts.ready)
  return { context, page, errors }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const activeFace = (page: Page) => page.locator('.card-face:not([inert])')
const flip = (page: Page) => page.locator('.card-flip').click()

async function screenshot(page: Page, file: string) {
  const dir = process.env.PRACTICE_SCREENSHOTS_DIR
  if (!dir) return
  await mkdir(dir, { recursive: true })
  await page.evaluate(() => scrollTo(0, 0))
  await page.screenshot({ path: dir + '/' + file + '.png', scale: 'css', animations: 'disabled' })
}

async function assertFits(locator: Locator) {
  const result = await locator.evaluate(element => {
    const rect = element.getBoundingClientRect()
    return { content: element.scrollWidth <= element.clientWidth + 1, onScreen: rect.left >= -1 && rect.right <= innerWidth + 1 }
  })
  assert.deepEqual(result, { content: true, onScreen: true }, await locator.innerText())
}

async function assertTarget(locator: Locator, checkNavigation = false) {
  if (checkNavigation) {
    await locator.scrollIntoViewIfNeeded()
    await locator.evaluate(async element => {
      element.scrollIntoView({ block: 'center' })
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    })
    const aboveNav = await locator.evaluate(element => {
      const nav = document.querySelector('.app-mobile-nav')
      return !nav || getComputedStyle(nav).display === 'none' || element.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top + 1
    })
    assert.ok(aboveNav, await locator.innerText())
  }
  await assertFits(locator)
  const box = await locator.boundingBox()
  assert.ok(box && box.width >= 44 && box.height >= 44, await locator.innerText())
}

async function assertCard(page: Page, expected: string) {
  const face = activeFace(page)
  const text = face.locator('.word-text')
  assert.equal(await text.textContent(), expected)
  await assertFits(face)
  await assertFits(text)
  assert.ok(await face.evaluate(el => {
    const faceRect = el.getBoundingClientRect()
    return [...el.querySelectorAll('.card-topline, .card-center, .card-hint')].every(part => {
      const bounds = part.getBoundingClientRect()
      return bounds.top >= faceRect.top && bounds.bottom <= faceRect.bottom
    })
  }))
  const pronunciation = face.locator('.pronunciation')
  if (await pronunciation.count()) await assertFits(pronunciation)
}

test('Practice fits both card faces, long topics and examples, dialogs and actions at every study width and 200% text', async () => {
  assert.equal(title.length, 60)
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    const { context, page, errors } = await openPractice(width, width <= 430 ? 550 : 900)
    try {
      await assertFits(page.locator('.practice-topic'))
      await button(page, 'Начать практику').click()
      await page.evaluate(() => document.fonts.ready)
      for (const percent of [100, 200]) {
        const safeArea = width <= 430 && percent === 200
        await page.evaluate(async ({ percent, safeArea }) => {
          document.documentElement.style.fontSize = percent + '%'
          if (safeArea) document.documentElement.style.setProperty('--ui-safe-bottom', '24px')
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
        }, { percent, safeArea })
        await assertFits(page.locator('.practice-topic'))
        await assertCard(page, longestTranslation.greek)
        assert.equal(await page.locator('.practice-ratings').count(), 0)
        await assertTarget(button(page, 'Настройки практики'), true)
        const inlineLayout = () => page.locator('.flashcard').evaluate(card => ({
          height: card.getBoundingClientRect().height,
          layout: [...card.querySelectorAll('.card-face, .word-text')].map(el => {
            const style = getComputedStyle(el)
            const box = el.getBoundingClientRect()
            return { class: el.className, height: box.height, width: box.width, visibility: style.visibility, font: style.font }
          }),
        }))
        const before = await inlineLayout()
        await flip(page)
        await assertCard(page, longestTranslation.russian)
        const after = await inlineLayout()
        assert.equal(after.height, before.height, JSON.stringify({ width, percent, before, after }))
        for (const name of ['Не знаю', 'Знаю', 'Назад', 'Дальше', 'Перемешать оставшиеся карточки']) {
          await assertTarget(button(page, name), true)
        }
        assert.equal(await page.locator('.practice-navigation button span').evaluateAll(labels => labels.every(label => {
          const range = document.createRange()
          range.selectNodeContents(label)
          const text = range.getBoundingClientRect()
          const button = label.parentElement!.getBoundingClientRect()
          return range.getClientRects().length === 1 && text.left >= button.left - 1 && text.right <= button.right + 1
        })), true)
        await button(page, 'Настройки практики').click()
        const settings = page.getByRole('dialog', { name: 'Настройки практики' })
        await assertFits(settings)
        if (safeArea) assert.ok(await settings.evaluate(el => parseFloat(getComputedStyle(el).paddingBottom) >= 40))
        await assertTarget(settings.getByRole('button', { name: 'Русский' }))
        await settings.getByRole('button', { name: 'Русский' }).click()
        await page.keyboard.press('Escape')
        await settings.waitFor({ state: 'hidden' })
        await assertCard(page, longestTranslation.russian)
        await flip(page)
        await assertCard(page, longestTranslation.greek)
        await button(page, 'Настройки практики').click()
        await settings.getByRole('button', { name: 'Ελληνικά' }).click()
        await settings.getByRole('button', { name: 'Закрыть', exact: true }).click()
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
      }
      await button(page, 'Дальше').click()
      await assertCard(page, longestGreek.greek)
      await button(page, 'Дальше').click()
      await flip(page)
      await assertCard(page, longestExample.russian)
      const example = page.locator('.example-greek')
      assert.equal(await example.textContent(), longestExample.examples[0].greek)
      await assertFits(example)
      await assertFits(page.locator('.example-transliteration'))
      await assertFits(page.locator('.example-translation'))
      await assertTarget(button(page, 'Завершить практику'), true)
      await button(page, 'Настройки слова').click()
      const frequency = page.getByRole('dialog', { name: /^Повторение слова/ })
      await assertFits(frequency)
      await page.keyboard.press('Escape')
      await button(page, 'Завершить практику').click()
      await page.getByRole('heading', { name: 'Практика завершена' }).waitFor()
      await assertFits(page.locator('.practice-result-counts'))
      await assertTarget(button(page, 'Начать заново'), true)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
      assert.deepEqual(errors, [], width + ' px')
    } finally { await context.close() }
  }
})

test('Practice and daily study share the card appearance and stable animated and reduced-motion flips', async t => {
  const practice = await openPractice(1440, 900, 'no-preference')
  const daily = await openPractice(1440, 900, 'no-preference', true)
  t.after(() => Promise.all([practice.context.close(), daily.context.close()]))
  await button(practice.page, 'Начать практику').click()
  function appearance(page: Page) {
    return activeFace(page).evaluate(face => {
      const style = getComputedStyle(face)
      const word = getComputedStyle(face.querySelector('.word-text')!)
      const { width, height } = face.getBoundingClientRect()
      return {
        background: style.background, border: style.border, radius: style.borderRadius, padding: style.padding,
        font: word.font, duration: style.transitionDuration, transform: style.transform, width, height,
      }
    })
  }
  assert.deepEqual(await appearance(practice.page), await appearance(daily.page))
  await screenshot(practice.page, 'card-front-1440')
  for (const page of [practice.page, daily.page]) {
    const initialHeight = (await page.locator('.flashcard').boundingBox())!.height
    await flip(page)
    await page.waitForFunction(() => document.querySelector('.card-back')?.getAnimations().some(animation => animation.playState === 'running'))
    await page.locator('.card-back').evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)))
    assert.equal((await page.locator('.flashcard').boundingBox())!.height, initialHeight)
  }
  assert.deepEqual(await appearance(practice.page), await appearance(daily.page))
  await practice.page.emulateMedia({ reducedMotion: 'reduce' })
  await flip(practice.page)
  const reduced = await appearance(practice.page)
  assert.ok(parseFloat(reduced.duration) <= 0.001)
  assert.equal(reduced.transform, 'none')
  assert.equal(await practice.page.locator('.card-back').evaluate(el => getComputedStyle(el).visibility), 'hidden')
  assert.deepEqual(practice.errors, [])
  assert.deepEqual(daily.errors, [])
})

test('Capture start, answer, settings and results at 390 px and a long answer at 320 px', async t => {
  const { context, page, errors } = await openPractice(390, 844)
  t.after(() => context.close())
  await button(page, 'Начать практику').waitFor()
  await screenshot(page, 'start-390')
  await button(page, 'Начать практику').click()
  await flip(page)
  await screenshot(page, 'card-back-390')
  await button(page, 'Настройки практики').click()
  await page.getByRole('dialog', { name: 'Настройки практики' }).waitFor()
  await screenshot(page, 'settings-390')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 320, height: 844 })
  await assertCard(page, longestTranslation.russian)
  await screenshot(page, 'long-card-320')
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Не знаю').click()
  await button(page, 'Завершить практику').click()
  await page.getByRole('heading', { name: 'Практика завершена' }).waitFor()
  await screenshot(page, 'results-390')
  assert.deepEqual(errors, [])
})
