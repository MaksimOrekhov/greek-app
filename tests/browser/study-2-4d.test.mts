import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium, devices, webkit, type Browser, type Page } from 'playwright-core'
import { build, preview } from 'vite'
import { createServer } from './browserServer.ts'
import { theoryTopics } from '../../src/data/theory/topics.ts'
import { trainerTopics } from '../../src/data/trainers/topicRegistry.ts'
import { words } from '../../src/data/words.ts'
import { trainerExercises } from '../../src/lib/trainers/catalog.ts'
import { buildStudyThemes } from '../../src/lib/studyCollections.ts'
import { collectionStorageKey } from '../../src/lib/studyCollectionStorage.ts'
import { studyScopeKey } from '../../src/lib/studyPlanStorage.ts'
import { defaultStudySettings, studyDay } from '../../src/lib/dailyStudy.ts'

const clock = Date.UTC(2026, 11, 1, 12)
const collection = 'a1000000-0000-4000-8000-000000000001'
const theme = 'collection:' + collection
const themeTitle = 'Греческие слова для повторения и самостоятельной практики'
const scope = studyScopeKey(null)
const field = <T,>(value: T) => ({ value, at: clock, revision: collection })
const snapshot = {
  collections: { [collection]: { name: field(themeTitle) } },
  words: { [collection]: { βιβλίο: field(true), περιμένω: field(true), μένω: field(true) } },
  categories: {},
}
const seed = {
  [collectionStorageKey(null)]: snapshot,
  [scope + 'settings']: defaultStudySettings('Europe/Athens'),
  [scope + 'portion']: {
    day: studyDay(clock, 'Europe/Athens'), mode: 'today', ids: ['βιβλίο', 'περιμένω'], position: 0,
  },
}

const widths = [320, 360, 375, 390, 430, 768, 1024, 1440]
const onWebKit = process.env.STUDY_AUDIT_ENGINE === 'webkit'
let server: Awaited<ReturnType<typeof createServer>>
let root: string
let browser: Browser

before(async () => {
  process.env.VITE_SUPABASE_URL = ''
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = ''
  server = await createServer({ envDir: false, server: { host: '127.0.0.1', port: 0, hmr: false } })
  await server.listen()
  root = server.resolvedUrls!.local[0]!
  const executablePath = process.env.STUDY_CHROME_PATH
  browser = onWebKit ? await webkit.launch() : await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
})

after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

async function setup(width = 390, height = 844, timezoneId = 'Europe/Athens') {
  const device = width < 500 ? devices['iPhone 13'] : undefined
  const context = await browser.newContext({ ...device, viewport: { width, height }, timezoneId, reducedMotion: 'reduce' })
  await context.route(url => url.origin !== new URL(root).origin, route => route.abort())
  await context.addInitScript(data => {
    if (sessionStorage.getItem('study-audit-fixture')) return
    for (const [key, value] of Object.entries(data)) localStorage.setItem(key, JSON.stringify(value))
    sessionStorage.setItem('study-audit-fixture', '1')
  }, seed)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'warning' && /Vue warn|Vue Router warn|DialogContent/.test(message.text())) errors.push(message.text())
  })
  await page.clock.setFixedTime(clock)
  page.setDefaultTimeout(7500)
  return { context, page, errors }
}

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
}

async function navigate(page: Page, path: string, ready = 'main h1') {
  await page.goto(root + '#' + path)
  const expected = path === '/' || path === '/неизвестный-адрес' ? '/cards' : path === '/reading' ? '/theory/reading' : path
  await page.waitForFunction(target => decodeURIComponent(history.state?.current ?? '') === decodeURIComponent(target), expected)
  await page.locator(ready).first().waitFor()
}

function button(page: Page, name: string | RegExp) {
  return page.getByRole('button', { name, exact: typeof name === 'string' })
}

function link(page: Page, name: string | RegExp) {
  return page.getByRole('link', { name, exact: typeof name === 'string' })
}

async function snapshotIfRequested(page: Page, name: string, aria = false) {
  const dir = process.env.STUDY_AUDIT_SCREENSHOTS_DIR
  if (!dir) return
  await mkdir(dir, { recursive: true })
  await settle(page)
  await page.screenshot({ path: join(dir, name + '.png'), scale: 'css', animations: 'disabled' })
  if (aria) await writeFile(join(dir, name + '.aria.txt'), await page.locator('#app').ariaSnapshot())
}

async function inventory(page: Page) {
  const requests = await page.evaluate(async url => {
    const { default: router } = await import(url)
    return router.getRoutes().map(({ name, path }) => ({ name: String(name ?? ''), path }))
  }, root + 'src/router.ts')
  const dynamic: Record<string, string[]> = {
    'theory-topic': theoryTopics.map(topic => topic.id),
    'topic': buildStudyThemes(words, snapshot).map(topic => topic.key),
    'topic-practice': buildStudyThemes(words, snapshot).map(topic => topic.key),
  }
  for (const [kind, { route }] of Object.entries(trainerExercises)) {
    dynamic[route] = trainerTopics.filter(topic => topic.availableExercises.some(type => type === kind)).map(topic => topic.id)
  }
  return requests.flatMap(({ path, name }) => {
    if (path.includes(':pathMatch')) return ['/неизвестный-адрес']
    if (!path.includes(':')) return [path]
    assert.ok(dynamic[name]?.length, 'Missing route fixture for ' + path)
    return dynamic[name]!.map(parameter => path.replace(/:\w+/, encodeURIComponent(parameter)))
  })
}

test('direct hash entry covers the complete route registry, category plans, redirects and unavailable pages', async t => {
  const { context, page } = await setup(320, 570)
  t.after(() => context.close())
  await navigate(page, '/cards')
  const urls = await inventory(page)
  const scopedPlans = buildStudyThemes(words, snapshot).map(topic => '/cards?theme=' + encodeURIComponent(topic.key))
  assert.equal(new Set(urls).size, urls.length)
  const paths = [...urls, ...scopedPlans, '/topics/collection:absent', '/trainers/verb-eimai/order-items', '/theory/absent']
  // Keep the synthetic navigation rate below WebKit's per-document History API limit.
  for (let offset = 0; offset < paths.length; offset += 24) {
    const batch = await setup(320, 570)
    try {
      for (const path of paths.slice(offset, offset + 24)) {
        await navigate(batch.page, path)
        if (path === '/reading') assert.match(batch.page.url(), /#\/theory\/reading$/)
        if (path === '/' || path === '/неизвестный-адрес') assert.match(batch.page.url(), /#\/cards$/)
        if (path.endsWith(':absent')) await batch.page.getByRole('heading', { name: 'Тема недоступна' }).waitFor()
        if (path.endsWith('/verb-eimai/order-items')) await batch.page.getByRole('heading', { name: 'Упражнение недоступно' }).waitFor()
        assert.ok(await batch.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path)
      }
      assert.deepEqual(batch.errors, [])
    } finally { await batch.context.close() }
  }
  t.diagnostic('Registered addresses and redirect cases: ' + paths.length)
})

test('fixed study timezone survives navigation from the dictionary to a personal plan and back', async t => {
  const { context, page, errors } = await setup(390, 844, 'Pacific/Auckland')
  t.after(() => context.close())
  await navigate(page, '/cards')
  const greek = '.flashcard .card-face:not([inert]) .word-text'
  await page.locator(greek).waitFor()
  assert.equal(await page.locator(greek).textContent(), 'βιβλίο')
  const before = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), scope + 'portion')
  assert.equal(before.day, studyDay(clock, 'Europe/Athens'))
  await link(page, 'Словарь').click()
  await page.getByRole('searchbox', { name: 'Поиск по словарю' }).fill('библио')
  await link(page, 'Темы').click()
  await link(page, new RegExp('^' + themeTitle)).click()
  await link(page, 'Учить по плану').click()
  await link(page, 'Общий план').click()
  await page.locator(greek).waitFor()
  assert.equal(await page.locator(greek).textContent(), 'βιβλίο')
  await page.reload()
  await page.locator(greek).waitFor()
  assert.equal(await page.locator(greek).textContent(), 'βιβλίο')
  assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), scope + 'portion'), before)
  assert.deepEqual(errors, [])
})

test('practice remains in place after leaving for the dictionary and reloading', async t => {
  const { context, page, errors } = await setup()
  t.after(() => context.close())
  await navigate(page, '/topics/' + theme)
  await link(page, 'Свободная практика').click()
  await button(page, 'Начать практику').click()
  const word = page.locator('.card-face:not([inert]) .word-text')
  const firstWord = await word.textContent()
  const keys = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
    .filter(key => key.includes('introduction') || key.includes('spaced-repetition') || key.includes(':review:'))
    .map(key => [key, localStorage.getItem(key)])))
  const learning = await keys()
  await button(page, /Показать ответ/).click()
  await button(page, 'Знаю').click()
  await page.waitForFunction(text => document.querySelector('.card-face:not([inert]) .word-text')?.textContent !== text, firstWord)
  const remembered = await word.textContent()
  await link(page, 'К теме').click()
  await link(page, 'Словарь').click()
  await page.getByRole('searchbox', { name: 'Поиск по словарю' }).waitFor()
  await navigate(page, '/topics/' + theme + '/practice')
  await page.reload()
  await word.waitFor()
  assert.equal(await word.textContent(), remembered)
  assert.deepEqual(await keys(), learning)
  assert.deepEqual(errors, [])
})

test('theory, verbs and browser history keep the original article and reading position', async t => {
  const { context, page, errors } = await setup(1024, 600)
  t.after(() => context.close())
  await navigate(page, '/theory/present-tense-verbs?explanation=1', '#topic-title')
  const verbsLink = page.locator('.theory-markdown a[href="#/verbs"]')
  await verbsLink.evaluate(el => {
    el.scrollIntoView({ block: 'center' })
    el.addEventListener('click', () => sessionStorage.setItem('study-audit-article-top', String(scrollY)), { capture: true, once: true })
  })
  await settle(page)
  await verbsLink.click()
  await page.locator('.verb-table').waitFor()
  await page.goBack()
  await verbsLink.waitFor()
  const previous = await page.evaluate(() => Number(sessionStorage.getItem('study-audit-article-top')))
  assert.ok(previous > 0)
  await page.waitForFunction(top => Math.abs(scrollY - top) <= 3, previous)
  await page.goForward()
  await page.locator('.verb-table').waitFor()
  assert.deepEqual(errors, [])
})

test('skip link and changing viewport preserve usable keyboard focus', async t => {
  const { context, page, errors } = await setup(390, 600)
  t.after(() => context.close())
  await navigate(page, '/cards')
  if (onWebKit) await link(page, 'К основному содержимому').focus()
  else await page.keyboard.press('Tab')
  await page.waitForFunction(() => document.activeElement?.textContent === 'К основному содержимому')
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'app-content')
  assert.match(page.url(), /#\/cards$/)
  if (!onWebKit) {
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Настройки')
  }
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 550 })
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
      document.documentElement.style.setProperty('--ui-safe-bottom', '24px')
    })
    await settle(page)
    const account = button(page, 'Аккаунт · Гость')
    await account.press('Enter')
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    await page.setViewportSize({ width: 844, height: 320 })
    await page.waitForFunction(el => {
      const { x, y, right, bottom } = el.getBoundingClientRect()
      return x >= -1 && y >= -1 && right <= innerWidth + 1 && bottom <= innerHeight + 1
    }, await dialog.elementHandle())
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await page.waitForFunction(() => document.activeElement?.classList.contains('account-trigger'))
  }

  await page.setViewportSize({ width: 390, height: 570 })
  const more = button(page, 'Ещё')
  await more.press('Enter')
  await page.getByRole('dialog', { name: 'Ещё разделы' }).waitFor()
  await page.setViewportSize({ width: 1024, height: 540 })
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.activeElement?.closest('.app-desktop-nav')?.querySelector('[aria-current]') === document.activeElement)
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ui-nav-height').trim()), '0px')
  assert.deepEqual(errors, [])
})

async function verifyLayout(page: Page) {
  await page.waitForFunction(() => {
    const navigation = document.querySelector<HTMLElement>('.app-mobile-nav')!
    const reserved = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-nav-height'))
    return Math.abs(navigation.offsetHeight - reserved) <= 1
  })
  const issues = await page.evaluate(() => {
    const problems: string[] = []
    const width = document.documentElement.clientWidth
    if (document.documentElement.scrollWidth > width + 1) problems.push('horizontal page scroll')
    const visible = (el: Element) => getComputedStyle(el).visibility === 'visible' && el.getClientRects().length > 0
    const brand = document.querySelector('.app-brand')!.getBoundingClientRect()
    const account = document.querySelector('.account-trigger')!.getBoundingClientRect()
    if (brand.right > account.left && brand.bottom > account.top && brand.left < account.right) problems.push('overlapping header controls')
    const tracked = document.querySelectorAll('main h1, .word-text, .verb-form, .match-option-label, .study-card-actions > button > span, .app-mobile-nav > :is(a, button) span')
    for (const element of tracked) {
      if (!visible(element) || element.closest('[inert], .table-wrap')) continue
      const range = document.createRange()
      range.selectNodeContents(element)
      const bounds = (element.closest('button') ?? element).getBoundingClientRect()
      const left = Math.max(bounds.left, 0)
      const right = Math.min(bounds.right, width)
      const fragments = [...range.getClientRects()]
      if (fragments.some(rect => rect.left < left - 2 || rect.right > right + 2)) problems.push('text outside bounds: ' + element.textContent?.trim().slice(0, 100))
      if (element.closest('.app-mobile-nav, .study-card-actions') && fragments.length !== 1) problems.push('navigation label wrapped: ' + element.textContent)
    }
    return problems
  })
  assert.deepEqual(issues, [], page.url() + ' at ' + JSON.stringify(page.viewportSize()))
}

const corePages = [
  ['cards', '/cards', '.flashcard'],
  ['dictionary', '/dictionary', '.dictionary-table'],
  ['topics', '/topics', '#page-title'],
  ['personal-topic', '/topics/' + theme, '#page-title'],
  ['practice', '/topics/' + theme + '/practice', '#page-title'],
  ['theory', '/theory', '#theory-title'],
  ['article', '/theory/noun-cases?explanation=1', '.theory-markdown .table-wrap'],
  ['reading', '/theory/reading', 'main h1'],
  ['verbs', '/verbs', '.verb-table'],
  ['trainers', '/trainers', '.trainer-topic-card'],
  ['matching', '/trainers/directions-and-movement', '.match-board'],
] as const

test('representative routes preserve text bounds and safe areas at all study widths', async t => {
  const { context, page, errors } = await setup()
  t.after(() => context.close())
  for (const [, path, ready] of corePages) {
    await navigate(page, path, ready)
    if (path.endsWith('/practice')) await button(page, 'Начать практику').click()
    if (path === '/dictionary') {
      const ratio = await page.locator('.dictionary-intro .eyebrow').evaluate(el => {
        const luminance = (color: string) => color.match(/\d+/g)!.slice(0, 3).map(Number)
          .map(channel => channel / 255)
          .map(s => s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4)
          .reduce((sum, channel, index) => sum + channel * [.2126, .7152, .0722][index]!, 0)
        const background = luminance(getComputedStyle(document.documentElement).backgroundColor)
        const text = luminance(getComputedStyle(el).color)
        return (Math.max(background, text) + .05) / (Math.min(background, text) + .05)
      })
      assert.ok(ratio >= 4.5, 'Dictionary section label contrast: ' + ratio)
    }
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 500 ? 550 : 780 })
      for (const text of [100, 200]) {
        await page.evaluate(percent => {
          document.documentElement.style.fontSize = percent + '%'
          document.documentElement.style.setProperty('--ui-safe-bottom', '24px')
        }, text)
        await settle(page)
        await verifyLayout(page)
      }
    }
  }
  assert.deepEqual(errors, [])
})

test('capture the final guest audit views and accessibility trees when requested', async t => {
  if (!process.env.STUDY_AUDIT_SCREENSHOTS_DIR) return t.skip('screenshots are opt-in')
  for (const width of [390, 1440, 320]) {
    const { context, page, errors } = await setup(width, width === 1440 ? 980 : 844)
    try {
      if (width === 320) {
        await navigate(page, '/cards', '.flashcard')
        await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
        await button(page, /Показать ответ/).click()
        const ratings = page.getByRole('region', { name: 'Оценка знания слова' })
        const labelFontSize = await ratings.locator('strong').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))
        assert.ok(labelFontSize >= 24, 'Rating labels must scale with text size')
        await ratings.scrollIntoViewIfNeeded()
        await ratings.evaluate(el => el.scrollIntoView({ block: 'center' }))
        await page.waitForFunction(el => el.getBoundingClientRect().bottom
          <= document.querySelector('.app-mobile-nav')!.getBoundingClientRect().top + 1, await ratings.elementHandle())
        await snapshotIfRequested(page, 'cards-answer-320-text-200', true)
        await navigate(page, '/theory/noun-cases?explanation=1', '.theory-markdown .table-wrap')
        await page.locator('.theory-markdown .table-wrap').first().scrollIntoViewIfNeeded()
        await snapshotIfRequested(page, 'article-320-text-200')
        continue
      }
      for (const [label, path, ready] of corePages) {
        await navigate(page, path, ready)
        if (label === 'practice') await button(page, 'Начать практику').click()
        if (label === 'article') await page.locator('.theory-markdown .table-wrap').first().scrollIntoViewIfNeeded()
        if (label === 'matching') await page.locator('.match-board').scrollIntoViewIfNeeded()
        await snapshotIfRequested(page, label + '-' + width, width === 390 && ['cards', 'dictionary', 'practice', 'article', 'matching'].includes(label))
      }
      await navigate(page, '/trainers/noun-articles', '#article-gender-word')
      for (let i = 0; i < 20; i += 1) {
        await page.getByRole('group', { name: 'Варианты артикля' }).getByRole('button').first().click()
        if (i === 0) await snapshotIfRequested(page, 'article-trainer-' + width)
        await button(page, /^(Следующее слово|Следующий раунд|Посмотреть результат)$/).click()
      }
      await page.getByRole('heading', { name: 'Тренировка завершена', exact: true }).waitFor()
      await snapshotIfRequested(page, 'trainer-results-' + width)
      await navigate(page, '/cards')
      await button(page, 'Аккаунт · Гость').click()
      await page.getByRole('dialog').waitFor()
      await snapshotIfRequested(page, 'account-' + width, width === 390)
      assert.deepEqual(errors, [])
    } finally { await context.close() }
  }
})

test('production keeps other sections lazy and recovers a failed route without losing the saved plan', async t => {
  const outDir = await mkdtemp(join(tmpdir(), 'study-audit-production-'))
  t.after(() => rm(outDir, { recursive: true, force: true }))
  await build({ logLevel: 'silent', build: { outDir } })
  const production = await preview({
    configFile: false, base: '/greek-app/', build: { outDir }, preview: { host: '127.0.0.1', port: 0 },
  })
  t.after(() => production.close())
  const url = production.resolvedUrls.local[0]!
  const context = await browser.newContext()
  t.after(() => context.close())
  let broken = false
  await context.route(request => request.origin !== new URL(url).origin, route => route.abort())
  await context.route('**/assets/VerbsPage-*.js', route => broken ? route.abort() : route.continue())
  const page = await context.newPage()
  const resources: string[] = []
  page.on('request', request => resources.push(new URL(request.url()).pathname))
  await page.goto(url + '#/cards')
  await page.locator('.study-card-session').waitFor()
  await page.evaluate(() => document.fonts.ready)
  const initialResources = [...resources]
  assert.ok(initialResources.some(path => path.includes('CardsPage')))
  assert.ok(initialResources.some(path => path.endsWith('.woff2')))
  assert.ok(initialResources.every(path => !/VerbsPage|Trainer|ReadingPage|TheoryPage|TheoryTopic|DictionaryPage|virtual_theory|topicRegistry/i.test(path)))
  const plan = await page.evaluate(key => localStorage.getItem(key), scope + 'settings')
  broken = true
  await link(page, 'Глаголы').click()
  const alert = page.getByRole('alert').filter({ hasText: 'Не удалось открыть раздел' })
  await alert.waitFor()
  await page.locator('.study-card-session').waitFor()
  broken = false
  await button(page, 'Повторить загрузку').click()
  await page.locator('.verb-table').waitFor()
  assert.match(page.url(), /#\/verbs$/)
  assert.equal(await alert.count(), 0)
  assert.equal(await page.evaluate(key => localStorage.getItem(key), scope + 'settings'), plan)

  broken = true
  const direct = await context.newPage()
  await direct.goto(url + '#/verbs')
  await direct.getByRole('alert').filter({ hasText: 'Не удалось открыть раздел' }).waitFor()
  await direct.getByRole('link', { name: 'Карточки', exact: true }).filter({ visible: true }).click()
  await direct.locator('.study-card-session').waitFor()
})
