import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import MarkdownIt from 'markdown-it'
import { createServer } from './browserServer.ts'
import type { Browser, Locator, Page } from 'playwright-core'
import { theoryTopics } from '../../src/data/theory/topics.ts'
import { consonantPairs, doubleConsonants, vowelLetters, vowelPairs } from '../../src/data/readingRules.ts'

const { chromium, devices } = createRequire(import.meta.url)('playwright-core') as typeof import('playwright-core')
const anchor = 'explanation-2-модель-на-ος-ο-φίλος'
const slug = '/theory/noun-masculine'
const widths = [320, 360, 375, 390, 430, 768, 1024, 1440]
let browser: Browser
let server: Awaited<ReturnType<typeof createServer>>
let root: string

before(async () => {
  process.env.VITE_SUPABASE_URL = ''
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = ''
  server = await createServer({ envDir: false, server: { host: '127.0.0.1', port: 0, hmr: false } })
  await server.listen()
  root = server.resolvedUrls!.local[0]
  assert.equal(new URL(root).pathname, '/greek-app/')
  const executablePath = process.env.STUDY_CHROME_PATH
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
})

after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

async function open(width = 390, height = 844, mobile = width < 500) {
  const device = mobile ? devices[width === 390 ? 'iPhone 13' : 'Pixel 7'] : undefined
  const context = await browser.newContext({ ...device, viewport: { width, height }, reducedMotion: 'reduce' })
  await context.route(url => url.origin !== new URL(root).origin, route => route.abort())
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'warning' && /(?:Vue warn|Vue Router warn|DialogContent)/.test(message.text())) errors.push(message.text())
  })
  page.setDefaultTimeout(7500)
  return { context, page, errors }
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
const search = (page: Page) => page.getByRole('searchbox', { name: 'Поиск по теории' })
const back = (page: Page) => page.getByRole('link', { name: 'К каталогу теории', exact: true })
const explanation = (page: Page) => button(page, 'Показать подробное объяснение')
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const main = (page: Page) => page.locator('.theory-page')

async function go(page: Page, path: string, title: string) {
  await page.goto(root + '#' + path)
  await heading(page, title).waitFor()
}

async function fits(page: Page, context = '') {
  const width = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
  assert.ok(width[0] <= width[1] + 1, JSON.stringify({ context, width }))
}

async function checkWidths(check: (page: Page, width: number, percent: number) => Promise<void>) {
  for (const width of widths) {
    for (const percent of [100, 200]) {
      const sample = await open(width, width <= 430 ? 580 : 840)
      try {
        await sample.page.addInitScript(size => {
          function setSize() {
            if (!document.documentElement) return false
            document.documentElement.style.fontSize = size + 'px'
            return true
          }
          if (setSize()) return
          const observer = new MutationObserver(() => { if (setSize()) observer.disconnect() })
          observer.observe(document, { childList: true })
        }, 16 * percent / 100)
        await check(sample.page, width, percent)
        assert.deepEqual(sample.errors, [])
      } finally { await sample.context.close() }
    }
  }
}

async function snap(page: Page, name: string, top = true) {
  const dir = process.env.THEORY_SCREENSHOTS_DIR
  if (!dir) return
  await mkdir(dir, { recursive: true })
  await page.evaluate(async reset => {
    await document.fonts.ready
    if (reset) scrollTo(0, 0)
  }, top)
  await page.screenshot({ path: dir + '/' + name + '.png', scale: 'css', animations: 'disabled' })
}

async function headingFocused(page: Page, id: string) {
  try {
    await page.waitForFunction(target => {
      const element = document.getElementById(target)
      return element === document.activeElement && element.getBoundingClientRect().top >= -1
        && element.getBoundingClientRect().top <= 75
    }, id)
  } catch {
    assert.fail(JSON.stringify(await page.evaluate(target => ({
      url: location.href,
      top: document.getElementById(target)?.getBoundingClientRect().top,
      focused: document.activeElement?.outerHTML.slice(0, 200),
      scroll: scrollY,
    }), id)))
  }
  assert.equal(decodeURIComponent(new URL(page.url()).hash).split('#').at(-1), id)
}

async function hitTarget(locator: Locator) {
  const target = await locator.evaluate(el => {
    const rect = el.getBoundingClientRect()
    return { width: rect.width, height: rect.height, text: el.textContent }
  })
  assert.ok(target.width >= 44 && target.height >= 44, JSON.stringify(target))
}

test('Theory catalog groups, ranks accentless results and restores filters, groups and scroll', async t => {
  const { context, page, errors } = await open(1440, 900)
  t.after(() => context.close())
  await go(page, '/theory', 'Теория по полочкам')
  await snap(page, 'catalog-1440')
  await page.setViewportSize({ width: 390, height: 844 })
  await snap(page, 'catalog-390')
  await page.setViewportSize({ width: 390, height: 650 })
  const nounGroup = button(page, /^Существительные/)
  await nounGroup.press('Enter')
  assert.equal(await nounGroup.getAttribute('aria-expanded'), 'true')
  await button(page, 'Грамматика').click()
  const noun = main(page).getByRole('link', { name: /^Склонение существительных мужского рода/ })
  await noun.scrollIntoViewIfNeeded()
  const scrollY = await page.evaluate(() => scrollY)
  assert.ok(scrollY > 0)
  await noun.click()
  await heading(page, 'Склонение существительных мужского рода').waitFor()
  await back(page).click()
  await heading(page, 'Теория по полочкам').waitFor()
  await page.waitForFunction(y => Math.abs(scrollY - y) < 3, scrollY)
  assert.equal(await nounGroup.getAttribute('aria-expanded'), 'true')
  assert.equal(await button(page, 'Грамматика').getAttribute('data-state'), 'on')

  await search(page).fill('φιλος')
  await page.getByRole('heading', { name: /^Найдено · [1-9]/ }).waitFor()
  assert.match((await main(page).locator('.theory-links a').first().textContent())!, /^Склонение существительных мужского рода/)
  await search(page).fill('ενεστωτας')
  await heading(page, 'Найдено · 1').waitFor()
  await page.locator('.theory-links a').click()
  await heading(page, 'Глаголы в настоящем времени').waitFor()
  await page.goBack()
  await heading(page, 'Найдено · 1').waitFor()
  assert.equal(await search(page).inputValue(), 'ενεστωτας')
  await page.goForward()
  await heading(page, 'Глаголы в настоящем времени').waitFor()
  await back(page).click()
  await search(page).fill('ανθρωπου')
  await heading(page, 'Найдено · 1').waitFor()
  assert.match((await main(page).locator('.theory-links a').textContent())!, /^Склонение существительных мужского рода/)
  await snap(page, 'search-390')
  await search(page).fill('неттакогоматериала')
  await heading(page, 'Найдено · 0').waitFor()
  await page.getByText('Материалы не найдены.', { exact: false }).waitFor()
  await button(page, 'Очистить поиск').press('Enter')
  assert.equal(await search(page).inputValue(), '')
  assert.ok(await search(page).evaluate(el => el === document.activeElement))
  assert.equal(await nounGroup.getAttribute('aria-expanded'), 'true')
  await button(page, 'Произношение').press('Enter')
  assert.equal(await main(page).locator('.theory-links a').count(), 1)
  await main(page).getByRole('link', { name: /^Как читать по-гречески/ }).waitFor()
  assert.deepEqual(errors, [])
})

test('All 22 articles keep their Markdown structure, link targets and document width on 320px', async t => {
  const { context, page, errors } = await open(320, 620)
  t.after(() => context.close())
  const parser = new MarkdownIt({ html: false })
  for (const topic of theoryTopics) {
    await go(page, '/theory/' + topic.id, topic.title)
    const summary = page.locator('.theory-summary .theory-markdown')
    await summary.waitFor()
    assert.equal(await page.locator('#explanation-content .theory-markdown').count(), 0, topic.id)
    await explanation(page).click()
    const detail = page.locator('#explanation-content .theory-markdown')
    await detail.waitFor()
    for (const [file, section] of [[topic.summary, summary], [topic.explanation, detail]] as const) {
      const source = await readFile('src/data/theory/' + file, 'utf8')
      const tokens = parser.parse(source, {})
      assert.ok((await section.innerText()).trim().length > 20, file)
      assert.equal(await section.locator('h2, h3').count(), tokens.filter(token => token.type === 'heading_open').length, file)
      assert.equal(await section.locator('th[scope=col], td').count(), tokens.filter(token => /^(th|td)_open$/.test(token.type)).length, file)
      assert.equal(await section.locator('a').count(), tokens.flatMap(token => token.children ?? []).filter(token => token.type === 'link_open').length, file)
    }
    await fits(page, topic.id)
    const links = await page.locator('.theory-related li a').evaluateAll(elements => elements.map(el => el.getAttribute('href')))
    assert.deepEqual(links, topic.related.map(id => '#/theory/' + id), topic.id)
  }
  assert.deepEqual(errors, [])
})

test('Contents focus headings, support deep links and reload, and keep scroll when toggling explanation', async t => {
  const { context, page, errors } = await open(390, 844)
  t.after(() => context.close())
  await go(page, slug, 'Склонение существительных мужского рода')
  await explanation(page).waitFor()
  await snap(page, 'article-390')
  await button(page, 'Содержание').press('Enter')
  const toc = page.getByRole('navigation', { name: 'Содержание статьи' })
  assert.ok(await toc.locator('ul ul a').count() > 0)
  await snap(page, 'contents-390')
  await toc.getByRole('link', { name: '2. Модель на -ος: ο φίλος', exact: true }).press('Enter')
  await headingFocused(page, anchor)
  assert.equal(await button(page, 'Содержание').getAttribute('aria-expanded'), 'false')
  assert.equal(new URL(page.url()).pathname, '/greek-app/')
  assert.equal(decodeURIComponent(page.url()).includes('?explanation=1#'), true)

  await page.reload()
  await headingFocused(page, anchor)
  await page.goBack()
  await explanation(page).waitFor()
  assert.equal(await page.locator('#explanation-content .theory-markdown').count(), 0)
  await page.goForward()
  await headingFocused(page, anchor)

  await go(page, slug + '#' + anchor, 'Склонение существительных мужского рода')
  await headingFocused(page, anchor)
  await go(page, slug + '#несуществующий-якорь', 'Склонение существительных мужского рода')
  await explanation(page).evaluate(el => el.scrollIntoView({ block: 'center' }))
  await explanation(page).focus()
  const before = await page.evaluate(() => scrollY)
  await explanation(page).press('Enter')
  await heading(page, '2. Модель на -ος: ο φίλος').waitFor()
  await page.waitForFunction(y => Math.abs(scrollY - y) <= 2, before)

  await go(page, '/theory/present-tense-verbs?explanation=1', 'Глаголы в настоящем времени')
  await page.locator('.theory-markdown a[href="#/theory/noun-cases"]').click()
  await heading(page, 'Падежи существительных').waitFor()
  await go(page, '/theory/no-such-article#unknown', 'Тема не найдена')
  await back(page).press('Enter')
  await heading(page, 'Теория по полочкам').waitFor()
  assert.deepEqual(errors, [])
})

test('Repeating an explicit theory anchor restores scroll and focus in the same history entry', async t => {
  const { context, page, errors } = await open()
  t.after(() => context.close())

  async function repeat(id: string, follow: () => Promise<void>) {
    const url = page.url()
    const length = await page.evaluate(() => window.history.length)
    await page.evaluate(() => scrollBy(0, 700))
    assert.ok(await page.locator('[id="' + id + '"]').evaluate(el => el.getBoundingClientRect().top < 0))
    await follow()
    await headingFocused(page, id)
    assert.equal(page.url(), url)
    assert.equal(await page.evaluate(() => window.history.length), length)
  }

  await go(page, slug, 'Склонение существительных мужского рода')
  const followContents = async () => {
    await button(page, 'Содержание').press('Enter')
    await page.getByRole('navigation', { name: 'Содержание статьи' })
      .getByRole('link', { name: '2. Модель на -ος: ο φίλος', exact: true }).press('Enter')
  }
  await followContents()
  await headingFocused(page, anchor)
  await repeat(anchor, followContents)
  assert.equal(await button(page, 'Содержание').getAttribute('aria-expanded'), 'false')

  const jumps = page.getByRole('navigation', { name: 'Разделы статьи' })
  await go(page, slug + '#explanation', 'Склонение существительных мужского рода')
  await headingFocused(page, 'explanation')
  await repeat('explanation', () => jumps.getByRole('link', { name: 'Подробное объяснение', exact: true }).click())
  const summary = jumps.getByRole('link', { name: 'Шпаргалка', exact: true })
  await summary.click()
  await headingFocused(page, 'summary-title')
  await repeat('summary-title', () => summary.press('Enter'))

  await go(page, '/theory/reading', 'Читаем по-гречески')
  const vowels = page.getByRole('navigation', { name: 'Разделы правил чтения' })
    .getByRole('link', { name: 'Сочетания гласных', exact: true })
  await vowels.click()
  await headingFocused(page, 'vowel-pairs')
  await repeat('vowel-pairs', () => vowels.press('Enter'))
  assert.deepEqual(errors, [])
})

test('Browser back and forward restore the reading position after opening a deep theory link', async t => {
  const { context, page, errors } = await open()
  t.after(() => context.close())
  await go(page, slug + '#' + anchor, 'Склонение существительных мужского рода')
  await headingFocused(page, anchor)
  const initial = await page.evaluate(() => scrollY)
  const related = page.getByRole('navigation', { name: 'Связанные темы' })
    .getByRole('link', { name: 'Падежи существительных', exact: true })
  await related.scrollIntoViewIfNeeded()
  const firstPosition = await page.evaluate(() => scrollY)
  assert.ok(firstPosition > initial + 200)
  await related.click()
  await heading(page, 'Падежи существительных').waitFor()
  await page.locator('.theory-summary .theory-markdown').waitFor()
  await page.waitForFunction(() => scrollY === 0)
  await page.getByRole('navigation', { name: 'Разделы статьи' })
    .getByRole('link', { name: 'Подробное объяснение', exact: true }).click()
  await headingFocused(page, 'explanation')
  const secondAnchor = await page.evaluate(() => scrollY)
  await page.evaluate(() => scrollBy(0, 500))
  const secondPosition = await page.evaluate(() => scrollY)
  assert.ok(secondPosition > secondAnchor + 200)

  await page.goBack()
  await explanation(page).waitFor()
  await page.goBack()
  await heading(page, 'Склонение существительных мужского рода').waitFor()
  await page.waitForFunction(y => Math.abs(scrollY - y) <= 2, firstPosition)
  assert.equal(decodeURIComponent(new URL(page.url()).hash), '#' + slug + '#' + anchor)
  assert.notEqual(await page.evaluate(() => document.activeElement?.id), anchor)

  await page.goForward()
  await heading(page, 'Падежи существительных').waitFor()
  await explanation(page).waitFor()
  await page.goForward()
  await page.locator('#explanation-content .theory-markdown').waitFor()
  await page.waitForFunction(y => Math.abs(scrollY - y) <= 2, secondPosition)
  assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'explanation')
  assert.deepEqual(errors, [])
})

test('The article waits for lazy Markdown and ignores a late response from a previous route', async t => {
  const { context, page, errors } = await open()
  t.after(() => context.close())
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  t.after(release)
  await context.route(url => url.pathname.endsWith('/noun-masculine/explanation.md'), async route => {
    await gate
    await route.continue()
  })
  await go(page, slug + '#' + anchor, 'Склонение существительных мужского рода')
  await page.getByText('Загружаем статью…').waitFor()
  await go(page, '/theory/noun-feminine?explanation=1', 'Склонение существительных женского рода')
  await page.locator('#explanation-content .theory-markdown').waitFor()
  release()
  await heading(page, 'Склонение существительных женского рода').waitFor()
  assert.equal(await page.locator('[id="' + anchor + '"]').count(), 0)

  await context.route(url => url.pathname.endsWith('/definite-article/summary.md'), route => route.abort())
  await go(page, '/theory/definite-article', 'Определённый артикль')
  await page.getByRole('alert').getByText('Не удалось загрузить статью.', { exact: false }).waitFor()

  const source = await readFile('src/data/theory/content/numbers-200-plus/explanation.md', 'utf8')
  await context.route(url => url.pathname.endsWith('/numbers-200-plus/explanation.md'), route =>
    route.fulfill({ contentType: 'application/javascript', body: 'export default ' + JSON.stringify(source + '\n\n' + source) }),
  )
  await go(page, '/theory/numbers-200-plus#explanation-сотни-2', 'Числительные от 200 и выше')
  await headingFocused(page, 'explanation-сотни-2')
  await button(page, 'Содержание').click()
  const repeatedLinks = await page.getByRole('navigation', { name: 'Содержание статьи' })
    .getByRole('link', { name: 'Сотни', exact: true })
    .evaluateAll(links => links.map(link => decodeURIComponent((link as HTMLAnchorElement).hash).split('#').at(-1)))
  assert.deepEqual(repeatedLinks, ['explanation-сотни', 'explanation-сотни-2'])
  assert.deepEqual(errors, [])
})

test('Long articles, contents and compact or wide tables fit at standard and doubled text across study widths', async t => {
  const { context, page, errors } = await open(320, 620)
  t.after(() => context.close())
  await go(page, '/theory/indefinite-article', 'Неопределённый артикль')
  const compact = page.locator('.theory-summary .table-wrap')
  await compact.waitFor()
  assert.equal(await compact.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true)
  assert.equal(await compact.getAttribute('tabindex'), null)

  await go(page, '/theory/noun-neuter?explanation=1', 'Склонение существительных среднего рода')
  const wide = page.locator('.table-wrap:has(table[data-columns="5"])')
  await wide.waitFor()
  assert.equal(await wide.getAttribute('tabindex'), '0')
  assert.equal(await wide.locator('..').getByText('Таблицу можно прокрутить по горизонтали').isVisible(), true)
  await wide.evaluate(el => el.parentElement!.scrollIntoView({ block: 'start' }))
  await snap(page, 'wide-table-320', false)
  await wide.press('ArrowRight')
  await page.waitForFunction(() => document.querySelector('.table-wrap:has(table[data-columns="5"])')!.scrollLeft > 0)
  assert.ok(await wide.evaluate(el => el === document.activeElement))
  assert.ok(await wide.evaluate(el => getComputedStyle(el).outlineStyle !== 'none'))

  await page.setViewportSize({ width: 1440, height: 900 })
  await go(page, slug, 'Склонение существительных мужского рода')
  await page.getByRole('navigation', { name: 'Содержание статьи' }).waitFor()
  await snap(page, 'article-1440')

  assert.deepEqual(errors, [])
  await checkWidths(async (sample, width, percent) => {
    await go(sample, slug + '?explanation=1', 'Склонение существительных мужского рода')
    await sample.locator('#explanation-content .theory-markdown').waitFor()
    await fits(sample, width + ' px article ' + percent + '%')
    await hitTarget(button(sample, 'Содержание'))
    const font = await sample.locator('.theory-summary .theory-markdown').evaluate(el => parseFloat(getComputedStyle(el).fontSize))
    assert.ok(font >= 16 * (percent / 100), JSON.stringify({ width, percent, font }))
    assert.equal(await main(sample).evaluate(el => el.scrollWidth <= el.clientWidth + 1), true)
  })
})

test('Reading redirect, all rules, local anchors, text zoom, navigation and computed contrast', async t => {
  const { context, page, errors } = await open(390, 844)
  t.after(() => context.close())
  await go(page, '/reading', 'Читаем по-гречески')
  assert.equal(new URL(page.url()).hash, '#/theory/reading')
  const cards = page.locator('.rule-card')
  const rules = [...vowelLetters, ...vowelPairs, ...consonantPairs]
  assert.equal(await cards.count(), rules.length)
  for (const [index, rule] of rules.entries()) {
    const card = cards.nth(index)
    assert.equal(await card.locator('.rule-letters').textContent(), rule.letters)
    assert.equal(await card.locator('.rule-example-word').textContent(), rule.example)
    assert.equal(await card.locator('.rule-transcription').textContent(), rule.pronunciation)
    if (rule.note) assert.equal(await card.locator('.rule-note').textContent(), rule.note)
  }
  assert.ok((await page.locator('.guide-footnote').last().textContent())!.includes(doubleConsonants))
  await page.getByText('В кипрской речи', { exact: false }).waitFor()
  await page.getByText('Транскрипция приблизительная.', { exact: false }).waitFor()
  await snap(page, 'reading-390')
  await page.getByRole('navigation', { name: 'Разделы правил чтения' }).getByRole('link', { name: 'Сочетания гласных' }).press('Enter')
  await headingFocused(page, 'vowel-pairs')

  await checkWidths(async (sample, width, percent) => {
    await go(sample, '/theory/reading', 'Читаем по-гречески')
    const rules = sample.locator('.rule-card')
    await fits(sample, width + ' px reading ' + percent + '%')
    const font = await rules.first().locator('.rule-transcription').evaluate(el => parseFloat(getComputedStyle(el).fontSize))
    assert.ok(font >= 14 * (percent / 100), JSON.stringify({ width, percent, font }))
    assert.ok(await rules.evaluateAll(elements => elements.every(el => el.scrollWidth <= el.clientWidth + 1)))
    await hitTarget(sample.getByRole('navigation', { name: 'Разделы правил чтения' }).getByRole('link', { name: 'Сочетания согласных' }))
  })
  async function checkContrast(elements: Locator) {
    const result = await elements.evaluateAll(nodes => nodes.map(node => {
      const parse = (css: string) => [...css.matchAll(/[\d.]+/g)].map(n => Number(n[0]))
      const luminance = (rgb: number[]) => rgb.slice(0, 3).reduce((sum, channel, index) => {
        const s = channel / 255
        return sum + (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][index]
      }, 0)
      const style = getComputedStyle(node)
      let surface: Element | null = node
      let bg = parse(style.backgroundColor)
      while (surface?.parentElement && bg[3] === 0) {
        surface = surface.parentElement
        bg = parse(getComputedStyle(surface).backgroundColor)
      }
      const fg = parse(style.color)
      const pair = [luminance(fg), luminance(bg)].sort((a, b) => b - a)
      return { fg, bg, ratio: (pair[0] + 0.05) / (pair[1] + 0.05), size: parseFloat(style.fontSize) }
    }))
    assert.ok(result.length > 0 && result.every(sample => sample.ratio >= 4.5 && sample.size >= 14), JSON.stringify(result))
  }
  await checkContrast(page.locator('.rule-transcription, .rule-note, .guide-footnote, .guide-tip p'))
  await go(page, '/theory/noun-feminine?explanation=1', 'Склонение существительных женского рода')
  await page.locator('#explanation-content .theory-markdown').waitFor()
  await checkContrast(page.locator('.theory-markdown p, .theory-markdown th, .theory-markdown td, .theory-markdown a'))
  assert.deepEqual(errors, [])
})

test('Catalog filters and search match without horizontal overflow and keep full labels at 200% text', async t => {
  const { context, page, errors } = await open(320, 550)
  t.after(() => context.close())
  await go(page, '/theory', 'Теория по полочкам')
  await checkWidths(async (sample, width, percent) => {
    await go(sample, '/theory', 'Теория по полочкам')
    await fits(sample, width + ' px catalog ' + percent + '%')
    const font = await search(sample).evaluate(el => parseFloat(getComputedStyle(el).fontSize))
    assert.ok(font >= 16 * (percent / 100), JSON.stringify({ width, percent, font }))
    for (const label of ['Все материалы', 'Грамматика', 'Числительные', 'Произношение']) await hitTarget(button(sample, label))
    assert.ok(await sample.locator('.theory-filter button').evaluateAll(elements => elements.every(el => {
      const text = document.createRange()
      text.selectNodeContents(el)
      const box = text.getBoundingClientRect()
      const control = el.getBoundingClientRect()
      return text.getClientRects().length === 1 && box.left >= control.left && box.right <= control.right
    })))
  })
  for (const group of await main(page).locator('.theory-group button').all()) await group.click()
  const links = await main(page).locator('.theory-links a').evaluateAll(elements => elements.map(el => el.getAttribute('href')))
  assert.equal(links.length, 23)
  assert.equal(new Set(links).size, 23)
  assert.deepEqual(errors, [])
})

test('P81/W35 finds the two articles by Russian titles, Greek titles and accentless content', async t => {
  const { context, page, errors } = await open(390, 844)
  t.after(() => context.close())
  for (const [id, title, queries] of [
    ['basic-prepositions', 'Предлоги με, από, για, σε', ['Предлоги με', 'οι προθεσεις', 'απο ποιον']],
    ['time-frequency-and-reason', 'Когда, почему и как часто', ['как часто', 'επιρρηματα συχνοτητας', 'αργω ποτε']],
  ] as const) {
    for (const query of queries) {
      await go(page, '/theory', 'Теория по полочкам')
      await search(page).fill(query)
      const link = page.locator('a[href="#/theory/' + id + '"]').first()
      await link.waitFor()
      if (query !== queries.at(-1)) continue
      await link.click()
      await heading(page, title).waitFor()
      await page.locator('.theory-summary table').waitFor()
      await explanation(page).click()
      const detail = page.locator('#explanation-content .theory-markdown')
      await detail.waitFor()
      if (id === 'time-frequency-and-reason') {
        await detail.getByText('Πηγαίνεις ποτέ εκεί με τα πόδια;', { exact: true }).first().waitFor()
        await detail.getByText('Πότε πηγαίνεις εκεί με τα πόδια;', { exact: true }).waitFor()
      } else {
        const finalNu = detail.getByRole('link', { name: /§ 2\.2/u })
        assert.match((await finalNu.getAttribute('href'))!, /index_B_02\.html$/u)
      }
      await button(page, 'Содержание').press('Enter')
      const contents = page.getByRole('navigation', { name: 'Содержание статьи' })
      assert.ok(await contents.getByRole('link').count() >= 4)
      await contents.getByRole('link').last().click()
      const sources = page.locator('#explanation-content a[href^="https://"]')
      assert.ok(await sources.count() >= 4)
      assert.ok((await sources.first().getAttribute('href'))?.includes('ebooks.edu.gr'))
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 670 })
        await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
        await fits(page, id)
      }
      await page.evaluate(() => { document.documentElement.style.fontSize = '' })
    }
  }
  await go(page, '/theory/noun-cases?explanation=1', 'Падежи существительных')
  const detail = page.locator('#explanation-content .theory-markdown')
  await detail.getByText('Ποια φίλη περιμένετε;', { exact: true }).waitFor()
  await detail.getByText('ποια(ν)', { exact: true }).waitFor()
  const questions = detail.getByRole('link', { name: /§ 5\.7/u })
  assert.match((await questions.getAttribute('href'))!, /index_C_05\.html$/u)
  assert.deepEqual(errors, [])
})
