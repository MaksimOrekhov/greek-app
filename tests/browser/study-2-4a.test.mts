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
const progressKey = 'greek-flashcards:spaced-repetition:v1'
const entries = {
  [scope + 'settings']: { ...defaultStudySettings('UTC'), reviewLimit: 10 },
  [scope + 'portion']: { day: studyDay(now, 'UTC'), mode: 'today', ids: demoWords.map(word => word.greek), position: 0 },
  [progressKey]: Object.fromEntries(demoWords.map(word => [word.greek, {
    intervalDays: 3, dueAt: now - 1000, lastReviewedAt: now - 4 * DAY_MS, repetitions: 2, lapses: 0, introducedAt: now - 8 * DAY_MS,
  }])),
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
  // innerWidth includes a classic scrollbar or its reserved gutter. The body spans the usable width.
  const [content, available, viewport] = await page.evaluate(() =>
    [document.documentElement.scrollWidth, document.body.clientWidth, document.documentElement.clientWidth])
  assert.equal(content, available)
  assert.ok(available <= viewport)
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.STUDY_SCREENSHOTS_DIR
  if (!dir) return
  await mkdir(dir, { recursive: true })
  await page.screenshot({
    path: dir + '/' + name + '-' + page.viewportSize()!.width + '.png',
    animations: 'disabled',
    scale: 'css',
  })
}

async function setTextSize(page: Page, percent: number) {
  await page.evaluate(async value => {
    document.documentElement.style.fontSize = value + '%'
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  }, percent)
}

async function assertModeSegments(page: Page, rows: number) {
  const modes = page.getByRole('group', { name: 'Режим занятий' })
  await assertFits(modes)
  assert.deepEqual(await modes.getByRole('button').allTextContents().then(texts => texts.map(text => text.trim())), [
    'Сегодня', 'Повторить', 'Новые',
  ])
  const segments = await modes.getByRole('button').evaluateAll(buttons => buttons.map(button => {
    const label = button.querySelector('span')!
    const range = document.createRange()
    range.selectNodeContents(label)
    const text = range.getBoundingClientRect()
    const bounds = button.getBoundingClientRect()
    return {
      lines: range.getClientRects().length,
      fontSize: parseFloat(getComputedStyle(label).fontSize),
      contained: text.left >= bounds.left - 1 && text.right <= bounds.right + 1
        && text.top >= bounds.top - 1 && text.bottom <= bounds.bottom + 1,
      height: bounds.height,
      width: bounds.width,
      top: bounds.top,
    }
  }))
  assert.equal(new Set(segments.map(segment => segment.top)).size, rows, await modes.evaluate(el => {
    const button = getComputedStyle(el.querySelector('button')!)
    return `${innerWidth}px, root ${getComputedStyle(document.documentElement).fontSize}, button ${button.fontSize}, basis ${button.flexBasis}`
  }))
  assert.ok(Math.max(...segments.map(s => s.height)) - Math.min(...segments.map(s => s.height)) <= 1)
  for (const segment of segments) {
    assert.equal(segment.lines, 1)
    assert.ok(segment.contained && segment.width >= 44 && segment.height >= 44)
  }
  return segments[0].fontSize
}

async function assertRatingsFit(page: Page) {
  const ratings = page.locator('.review-ratings button')
  assert.equal(await ratings.count(), 4)
  const nav = page.locator('.app-mobile-nav')
  for (const rating of await ratings.all()) {
    await rating.scrollIntoViewIfNeeded()
    await assertFits(rating)
    const box = await rating.boundingBox()
    assert.ok(box && box.width >= 44 && box.height >= 44)
    if (await nav.isVisible()) {
      const navBox = await nav.boundingBox()
      assert.ok(navBox && box.y + box.height <= navBox.y + 1)
    }
  }
}

async function checkRetryLayout(page: Page, takeScreenshot: boolean) {
  const retryWords = words.filter(word => !demoWords.includes(word)).slice(0, 3)
  await page.evaluate(({ key, dueWords, now, old }) => {
    const reviewed = JSON.parse(localStorage.getItem(key)!)
    dueWords.forEach((word, index) => {
      reviewed[word] = {
        intervalDays: 0, dueAt: now - 3000 + index, lastReviewedAt: now - 1_200_000,
        repetitions: 0, lapses: 1, introducedAt: old,
      }
    })
    localStorage.setItem(key, JSON.stringify(reviewed))
  }, { key: progressKey, dueWords: retryWords.map(word => word.greek), now, old: now - DAY_MS })
  await page.reload()
  const front = page.locator('.card-front .word-text')
  assert.equal(await front.textContent(), widestRussian.greek)
  await button(page, 'Закрепить слова · 3').click()
  const panel = page.getByRole('region', { name: 'Закрепление слов' })
  await panel.getByText('1 из 3', { exact: true }).waitFor()
  await button(page, 'Дальше').click()
  await panel.getByText('2 из 3', { exact: true }).waitFor()
  const progress = panel.getByRole('progressbar', { name: 'Позиция в порции закрепления' })
  assert.equal(await progress.getAttribute('aria-valuenow'), '2')
  assert.equal(await progress.getAttribute('aria-valuemax'), '3')
  await panel.getByText('Не расходует дневной лимит повторений', { exact: true }).waitFor()
  assert.equal(await page.getByRole('group', { name: 'Режим занятий' }).count(), 0)
  if (takeScreenshot) {
    const viewport = page.viewportSize()!
    if (viewport.width === 320) await page.setViewportSize({ width: viewport.width, height: 844 })
    await page.evaluate(() => window.scrollTo(0, 0))
    await screenshot(page, 'retry-active')
    if (viewport.width === 320) await page.setViewportSize(viewport)
  }

  await setTextSize(page, 200)
  await assertFits(panel)
  await assertFits(progress)
  await assertPageFits(page)
  await button(page, 'Дальше').click()
  await panel.getByText('3 из 3', { exact: true }).waitFor()
  await button(page, 'Дальше').click()
  await page.getByRole('heading', { name: 'В этой порции больше нет карточек' }).waitFor()
  await panel.waitFor({ state: 'hidden' })
  await assertPageFits(page)
  const returnToPlan = button(page, 'Вернуться к основному плану')
  await assertFits(returnToPlan)
  await returnToPlan.click()
  assert.equal(await front.textContent(), widestRussian.greek)
  assert.equal(await button(page, 'Сегодня').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('.card-flip').getAttribute('aria-expanded'), 'false')
}

test('Study mode labels, long cards, ratings and retries stay usable at standard and doubled text size', async () => {
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    const { context, page, errors } = await openCards(width, width === 320 ? 620 : 844, width === 390 || width === 430)
    try {
      const takeScreenshot = [320, 390, 1440].includes(width)
      const visibleNav = page.getByRole('navigation', { name: 'Главное меню', exact: true })
      await assertFits(visibleNav)
      const greek = page.locator('.card-face:not([inert]) .word-text')
      assert.equal(await greek.textContent(), widestGreek.greek)
      await assertFits(greek)
      await assertPageFits(page)
      const normalModeFont = await assertModeSegments(page, 1)
      if (takeScreenshot) await screenshot(page, 'cards')

      await setTextSize(page, 200)
      await page.waitForFunction(fontSize => {
        const label = document.querySelector('.study-card-modes button span')
        return label && parseFloat(getComputedStyle(label).fontSize) === fontSize * 2
      }, normalModeFont)
      const enlargedRows = width <= 390 ? 3 : width === 430 ? 2 : 1
      assert.equal(await assertModeSegments(page, enlargedRows), normalModeFont * 2)
      await assertFits(greek)
      await assertPageFits(page)
      if (width === 320) {
        await page.getByRole('group', { name: 'Режим занятий' }).evaluate(el => el.scrollIntoView({ block: 'start' }))
        await screenshot(page, 'cards-text-200')
      }
      await setTextSize(page, 100)

      await button(page, 'Дальше').click()
      await page.locator('.card-flip').click()
      const translation = page.locator('.card-face:not([inert]) .word-text')
      assert.equal(await translation.textContent(), widestRussian.russian)
      await assertFits(translation)
      await assertPageFits(page)
      await assertRatingsFit(page)
      if (takeScreenshot) {
        await translation.scrollIntoViewIfNeeded()
        await screenshot(page, 'card-long-translation')
      }
      await setTextSize(page, 200)
      await assertFits(translation)
      await assertRatingsFit(page)
      await assertPageFits(page)
      await checkRetryLayout(page, takeScreenshot)
      assert.deepEqual(errors, [])
    } finally { await context.close() }
  }
})

test('Settings and word dialogs are keyboard-accessible and do not introduce or rate a new word', async t => {
  const { context, page, errors } = await openCards(390, 620, true)
  t.after(() => context.close())
  const snapshot = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)
    .filter(([key]) => /word-introductions|spaced-repetition|:review:/.test(key))))
  await button(page, 'Новые').click()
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

test('The mobile shell keeps the brand separate and wraps whole navigation items at 200% text size', async t => {
  const { context, page, errors } = await openCards(320, 560, true)
  t.after(() => context.close())
  const brand = page.getByRole('link', { name: 'Λέξη — карточки' })
  const account = button(page, 'Аккаунт · Гость')
  const nav = page.getByRole('navigation', { name: 'Главное меню', exact: true })
  const labels = ['Карточки', 'Словарь', 'Темы', 'Теория', 'Ещё']
  for (const scale of [100, 200, 100]) {
    await setTextSize(page, scale)
    await page.waitForFunction(percent => {
      const nav = document.querySelector<HTMLElement>('.app-mobile-nav')!
      return parseFloat(getComputedStyle(nav.querySelector('a')!).fontSize) === .11 * percent
        && parseFloat(getComputedStyle(document.querySelector('.page-shell')!).paddingBottom) === nav.offsetHeight
    }, scale)
    await assertFits(brand)
    await assertFits(account)
    const logoBox = await brand.boundingBox()
    const accountBox = await account.boundingBox()
    assert.ok(logoBox && accountBox)
    assert.ok(logoBox.x + logoBox.width <= accountBox.x || logoBox.y + logoBox.height <= accountBox.y)
    const navItems = await nav.locator(':scope > a, :scope > button').evaluateAll(elements =>
      elements.map(item => {
        const label = item.querySelector('span')!
        const range = document.createRange()
        range.selectNodeContents(label)
        const text = range.getBoundingClientRect()
        const bounds = item.getBoundingClientRect()
        return {
          label: label.textContent,
          lines: range.getClientRects().length,
          inside: text.left >= bounds.left - 1 && text.right <= bounds.right + 1,
          width: bounds.width,
          height: bounds.height,
          center: bounds.y + bounds.height / 2,
        }
      }),
    )
    assert.deepEqual(navItems.map(item => item.label), labels)
    assert.equal(navItems.every(item => item.lines === 1 && item.inside && item.width >= 44 && item.height >= 44), true)
    const rows = new Set(navItems.map(item => Math.round(item.center))).size
    assert.ok(scale === 100 ? rows === 1 : rows > 1, `${rows} navigation rows at ${scale}%`)
    await assertPageFits(page)
    if (scale === 200) await screenshot(page, 'shell-text-200')
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--ui-nav-height').trim() === '0px')
  assert.deepEqual(errors, [])
})

test('The scheduled flashcard rotates both ways, reserves its full text height, and skips motion on request', async t => {
  const { context, page, errors } = await openCards(320, 560)
  t.after(() => context.close())
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await setTextSize(page, 200)
  await button(page, 'Дальше').click()

  const card = page.locator('.study-cards .flashcard')
  const face = card.locator('.card-face:not([inert]) .word-text')
  assert.equal(await face.textContent(), widestRussian.greek)

  async function assertFaceText(text: string) {
    assert.equal(await face.textContent(), text)
    await assertFits(face)
    assert.ok(await face.evaluate(el => {
      const word = el.getBoundingClientRect()
      const frame = el.closest('.flashcard')!.getBoundingClientRect()
      return word.top >= frame.top - 1 && word.bottom <= frame.bottom + 1
    }))
  }

  async function flipAndMeasure() {
    return card.evaluate(async el => {
      const faces = [...el.querySelectorAll('.card-face')]
      const transforms = () => faces.map(face => getComputedStyle(face).transform)
      const before = { height: el.clientHeight, transforms: transforms() }
      el.querySelector<HTMLButtonElement>('.card-flip')!.click()
      await Promise.resolve()
      const animations = faces.flatMap(face => face.getAnimations()).filter(
        animation => animation instanceof CSSTransition && animation.transitionProperty === 'transform',
      )
      animations.forEach(animation => animation.pause())
      const positionAnimations = (fraction: number) => {
        for (const animation of animations) animation.currentTime = animation.effect!.getComputedTiming().activeDuration * fraction
      }
      const overflow = [.05, .1, .33, .8, .95].some(fraction => {
        positionAnimations(fraction)
        return document.documentElement.scrollWidth > innerWidth
      })
      positionAnimations(1 / 3)
      const during = {
        height: el.clientHeight,
        transforms: transforms(),
        overflow,
      }
      animations.forEach(animation => animation.play())
      await Promise.all(animations.map(animation => animation.finished))
      return {
        motion: animations.length,
        before,
        during,
        after: { height: el.clientHeight, transforms: transforms() },
      }
    })
  }

  for (const width of [320, 708]) {
    await page.setViewportSize({ width, height: 560 })
    for (const text of [widestRussian.russian, widestRussian.greek]) {
      const flip = await flipAndMeasure()
      assert.equal(flip.motion, 2)
      assert.notDeepEqual(flip.during.transforms, flip.before.transforms)
      assert.notDeepEqual(flip.during.transforms, flip.after.transforms)
      assert.equal(flip.during.height, flip.before.height)
      assert.equal(flip.after.height, flip.before.height)
      assert.equal(flip.during.overflow, false, `Card animation overflows at ${width}px`)
      await assertFaceText(text)
    }
  }

  await page.setViewportSize({ width: 320, height: 560 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reduced = await flipAndMeasure()
  assert.equal(reduced.motion, 0)
  assert.deepEqual(reduced.after.transforms, ['none', 'none'])
  assert.deepEqual(reduced.during.transforms, reduced.after.transforms)
  assert.equal(reduced.after.height, reduced.before.height)
  await assertFaceText(widestRussian.russian)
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
