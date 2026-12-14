import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { createServer } from './browserServer.ts'
import type { Browser, Locator, Page } from 'playwright-core'
import { approximateReading, VERB_PERSONS, VERB_TENSES, verbs } from '../../src/data/verbs.ts'

const { chromium, devices } = createRequire(import.meta.url)('playwright-core') as typeof import('playwright-core')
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
  const executablePath = process.env.STUDY_CHROME_PATH
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
})

after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

const input = (page: Page) => page.getByRole('combobox', { name: 'Глагол', exact: true })
const option = (page: Page, lemma: string) => page.getByRole('option').filter({
  has: page.getByText(lemma, { exact: true }),
})
const cardTitle = (page: Page, lemma: string) => page.locator('.verb-card-heading h2').getByText(lemma, { exact: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const prev = (page: Page) => page.locator('.verb-navigation [aria-label="Предыдущий глагол"]')
const next = (page: Page) => page.locator('.verb-navigation [aria-label="Следующий глагол"]')
const tense = (page: Page, label: string) => page.getByRole('group', { name: 'Время глагола', exact: true }).getByRole('button', { name: label, exact: true })
const future = (page: Page, label: string) => page.getByRole('group', { name: 'Вид будущего времени', exact: true }).getByRole('button', { name: label, exact: true })
const getVerb = (lemma: string) => verbs.find(verb => verb.lemma === lemma)!

async function open(width = 390, height = 844, text = 100) {
  const device = width < 500 ? devices[width === 390 ? 'iPhone 13' : 'Pixel 7'] : undefined
  const context = await browser.newContext({ ...device, viewport: { width, height }, reducedMotion: 'reduce' })
  await context.route(url => url.origin !== new URL(root).origin, route => route.abort())
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'warning' && /(?:Vue warn|Vue Router warn|DialogContent)/.test(message.text())) errors.push(message.text())
  })
  page.setDefaultTimeout(7500)
  await page.addInitScript(size => {
    function setSize() {
      if (!document.documentElement) return false
      document.documentElement.style.fontSize = size + 'px'
      return true
    }
    if (setSize()) return
    const observer = new MutationObserver(() => { if (setSize()) observer.disconnect() })
    observer.observe(document, { childList: true })
  }, 16 * text / 100)
  await page.goto(root + '#/verbs')
  await page.getByRole('heading', { name: 'Греческие глаголы', exact: true }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  return { context, page, errors }
}

async function choose(page: Page, lemma: string, query = lemma) {
  await input(page).fill(query)
  await option(page, lemma).click()
  await cardTitle(page, lemma).waitFor()
  assert.equal(await input(page).inputValue(), lemma)
}

async function snap(page: Page, name: string, top = true) {
  const dir = process.env.VERB_SCREENSHOTS_DIR
  if (!dir) return
  await mkdir(dir, { recursive: true })
  await page.evaluate(async reset => {
    await document.fonts.ready
    if (reset) scrollTo(0, 0)
  }, top)
  await page.screenshot({ path: dir + '/' + name + '.png', scale: 'css', animations: 'disabled' })
}

async function assertForms(page: Page, label: string, forms: readonly string[]) {
  const table = page.getByRole('table', { name: label, exact: true })
  const rendered = await table.locator('tbody > tr').evaluateAll(rows => rows.map(row =>
    Array.from(row.querySelectorAll('.verb-person-greek, .verb-person-russian, .verb-form, .verb-reading'),
      part => [part.textContent, part.getAttribute('lang')]),
  ))
  assert.deepEqual(rendered, forms.map((form, index) => [
    [VERB_PERSONS[index].greek, 'el'], [VERB_PERSONS[index].russian, 'ru'],
    [form, 'el'], [approximateReading(form), 'ru'],
  ]), label)
}

async function pageFits(page: Page, label: string) {
  const geometry = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
  assert.ok(geometry[0] <= geometry[1] + 1, JSON.stringify({ label, geometry }))
}

async function hitTarget(control: Locator, minWidth = 44) {
  const box = await control.boundingBox()
  assert.ok(box && box.width >= minWidth && box.height >= 44, JSON.stringify(box))
}

async function noClippedText(text: Locator, label: string) {
  const clipped = await text.evaluateAll(nodes => nodes.flatMap(node => {
    const bounds = node.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(node)
    return [...range.getClientRects()].some(rect => rect.left < bounds.left - 1 || rect.right > bounds.right + 1
      || rect.top < bounds.top - 2 || rect.bottom > bounds.bottom + 2) ? [node.textContent] : []
  }))
  assert.deepEqual(clipped, [], label)
}

test('Verb combobox finds real forms, confirms with the keyboard, clears and cancels without changing the paradigm', async t => {
  const { context, page, errors } = await open()
  t.after(() => context.close())
  assert.equal(await input(page).inputValue(), 'μένω')
  assert.equal(await prev(page).isDisabled(), true)
  assert.equal(await page.locator('.verb-position').textContent(), '1 из ' + verbs.length)

  for (const [query, lemma] of [
    ['γραφω', 'γράφω'], ['ΓΡΑΦΩ', 'γράφω'], ['писать', 'γράφω'], ['гра́фо', 'γράφω'],
    ['графо', 'γράφω'], ['εγραψα', 'γράφω'], ['θα γραψω', 'γράφω'], ['пэримэно', 'περιμένω'],
  ]) {
    await input(page).fill(query)
    await option(page, lemma).waitFor()
    assert.equal(await page.getByRole('option').count(), 1)
    assert.equal(await option(page, lemma).locator('small[lang=ru]').textContent(), '≈ ' + approximateReading(lemma))
  }
  await cardTitle(page, 'μένω').waitFor()
  await input(page).press('ArrowDown')
  await input(page).press('Enter')
  await cardTitle(page, 'περιμένω').waitFor()
  assert.equal(await input(page).inputValue(), 'περιμένω')
  assert.equal(await page.getByRole('listbox').count(), 0)

  await input(page).fill('неттакогоглагола')
  await page.getByText('Ничего не найдено', { exact: true }).waitFor()
  await input(page).press('Escape')
  assert.equal(await input(page).inputValue(), 'περιμένω')
  assert.ok(await input(page).evaluate(el => el === document.activeElement))
  await cardTitle(page, 'περιμένω').waitFor()

  await button(page, 'Очистить поиск').click()
  assert.equal(await input(page).inputValue(), '')
  assert.ok(await input(page).evaluate(el => el === document.activeElement))
  assert.equal(await page.getByRole('option').count(), verbs.length)
  assert.equal(await option(page, 'περιμένω').getAttribute('aria-selected'), 'true')
  await cardTitle(page, 'περιμένω').waitFor()
  await snap(page, 'combobox-390')
  await option(page, 'περιμένω').click()
  assert.equal(await input(page).inputValue(), 'περιμένω')

  await tense(page, 'Прошедшее').click()
  await input(page).fill('писать')
  await option(page, 'γράφω').waitFor()
  await next(page).click()
  await cardTitle(page, 'καταλαβαίνω').waitFor()
  assert.equal(await input(page).inputValue(), 'καταλαβαίνω')
  await assertForms(page, 'Прошедшее', getVerb('καταλαβαίνω').forms.past)
  await prev(page).click()
  await assertForms(page, getVerb('περιμένω').pastLabel!, getVerb('περιμένω').forms.past)
  assert.equal(await input(page).inputValue(), 'περιμένω')
  assert.deepEqual(errors, [])
})

test('All 62 verbs and 243 paradigms preserve the six persons, original labels and notes on mobile', async t => {
  const { context, page, errors } = await open(390)
  t.after(() => context.close())
  let rendered = 0
  for (const [position, verb] of verbs.entries()) {
    await cardTitle(page, verb.lemma).waitFor()
    assert.equal(await page.locator('.verb-position').textContent(), (position + 1) + ' из ' + verbs.length)
    const notes = page.locator('.verb-usage p')
    assert.deepEqual(await notes.allTextContents(), verb.note ? [verb.note] : [], verb.lemma)

    for (const value of ['present', 'past'] as const) {
      await tense(page, VERB_TENSES[value]).press('Enter')
      await assertForms(page, value === 'past' ? verb.pastLabel ?? VERB_TENSES.past : VERB_TENSES.present, verb.forms[value])
      assert.deepEqual(await notes.allTextContents(), verb.note ? [verb.note] : [], verb.lemma)
      rendered++
    }
    await tense(page, 'Будущее').press('Enter')
    assert.equal(await page.getByRole('group', { name: 'Вид будущего времени', exact: true }).count(), verb.future.length > 1 ? 1 : 0)
    for (const item of verb.future) {
      if (verb.future.length > 1) await future(page, item.label).press('Enter')
      await assertForms(page, item.label, item.forms)
      if (item.note) await page.locator('.verb-card').getByText(item.note, { exact: true }).waitFor()
      rendered++
    }
    assert.deepEqual(await notes.allTextContents(), verb.note ? [verb.note] : [], verb.lemma)
    await pageFits(page, verb.lemma)
    if (position + 1 < verbs.length) await next(page).press('Enter')
  }
  assert.equal(rendered, 243)
  assert.equal(await next(page).isDisabled(), true)
  await hitTarget(next(page))
  await hitTarget(prev(page))
  await prev(page).press('Enter')
  assert.equal(await input(page).inputValue(), verbs.at(-2)?.lemma)
  await choose(page, verbs[0].lemma)
  assert.equal(await prev(page).isDisabled(), true)
  assert.deepEqual(errors, [])
})

test('Tense and future controls preserve preferences, coincident paradigms and notes, with an existing theory link', async t => {
  const { context, page, errors } = await open()
  t.after(() => context.close())
  await snap(page, 'verbs-390')
  const present = tense(page, 'Настоящее')
  await present.press('ArrowRight')
  await page.keyboard.press('Space')
  await assertForms(page, VERB_TENSES.past, getVerb('μένω').forms.past)

  await choose(page, 'πηγαίνω')
  await tense(page, 'Будущее').click()
  await future(page, 'Будущее простое').click()
  await assertForms(page, 'Будущее простое', getVerb('πηγαίνω').future[1].forms)
  await page.getByText(getVerb('πηγαίνω').note!, { exact: true }).waitFor()
  await snap(page, 'future-390')

  for (const lemma of ['είμαι', 'έχω', 'ξέρω', 'αρέσω']) {
    await choose(page, lemma)
    const verb = getVerb(lemma)
    await assertForms(page, verb.future[0].label, verb.future[0].forms)
    assert.equal(await page.getByRole('group', { name: 'Вид будущего времени', exact: true }).count(), 0)
    if (lemma === 'είμαι') {
      await page.getByText('Для «вы» также употребляется вариант είσαστε.', { exact: false }).waitFor()
      await snap(page, 'future-single-390')
    }
    if (lemma === 'αρέσω') await page.getByText('μου αρέσει — мне нравится, μου αρέσουν', { exact: false }).waitFor()
  }
  for (const lemma of ['κάνω', 'περιμένω']) {
    await choose(page, lemma)
    const verb = getVerb(lemma)
    const note = verb.future[0].note!
    assert.equal(await future(page, 'Будущее простое').getAttribute('data-state'), 'on')
    await assertForms(page, 'Будущее простое', verb.future[1].forms)
    assert.equal(await page.getByText(note, { exact: true }).count(), 1)
    await future(page, 'Будущее длительное').click()
    await assertForms(page, 'Будущее длительное', verb.future[0].forms)
    assert.equal(await page.getByText(note, { exact: true }).count(), 1)
    await future(page, 'Будущее простое').click()
  }
  await tense(page, 'Прошедшее').click()
  await choose(page, 'ξέρω')
  await assertForms(page, 'Прошедшее (имперфект)', getVerb('ξέρω').forms.past)
  await page.locator('.verb-card-heading').evaluate(el => el.scrollIntoView({ block: 'start' }))
  await snap(page, 'past-note-390', false)
  await choose(page, 'ρωτάω')
  for (const label of Object.values(VERB_TENSES)) {
    await tense(page, label).click()
    await page.getByText('Также употребляется вариант ρωτώ.', { exact: false }).waitFor()
  }
  await tense(page, 'Настоящее').click()
  await page.getByRole('link', { name: 'Глаголы в настоящем времени', exact: true }).click()
  await page.getByRole('heading', { name: 'Глаголы в настоящем времени', exact: true }).waitFor()
  assert.equal(new URL(page.url()).hash, '#/theory/present-tense-verbs')
  assert.deepEqual(errors, [])
})

test('Verb table, notes and floating search fit eight widths at normal text and 200%, with accessible targets', async t => {
  const desktop = await open(1440, 900)
  t.after(() => desktop.context.close())
  await snap(desktop.page, 'verbs-1440')

  for (const width of widths) {
    for (const text of [100, 200]) {
      const { context, page, errors } = await open(width, width < 500 ? 570 : 850, text)
      const label = width + ' px / ' + text + '%'
      try {
        await choose(page, 'μελετάω')
        await noClippedText(page.locator('.verb-meaning'), label)
        await choose(page, 'καταλαβαίνω')
        await tense(page, 'Будущее').click()
        await future(page, 'Будущее длительное').click()
        await assertForms(page, 'Будущее длительное', getVerb('καταλαβαίνω').future[0].forms)
        await noClippedText(page.locator('.verb-form, .verb-reading, .verb-person span, .verb-card-heading h2'), label)
        await pageFits(page, label)
        const inputFont = await input(page).evaluate(el => parseFloat(getComputedStyle(el).fontSize))
        assert.ok(inputFont >= 16 * text / 100, label + ' input ' + inputFont)
        for (const control of [input(page), prev(page), next(page), button(page, 'Очистить поиск'), button(page, 'Показать варианты'),
          ...await page.locator('.verb-tense-options button, .verb-future-options button').all()]) await hitTarget(control)
        const singleLines = await page.locator('.verb-tense-options button, .verb-navigation button span').evaluateAll(controls => controls.every(el => {
          if (getComputedStyle(el).display === 'none') return true
          const range = document.createRange()
          range.selectNodeContents(el)
          const line = range.getBoundingClientRect()
          const button = el.getBoundingClientRect()
          return range.getClientRects().length === 1 && line.left >= button.left && line.right <= button.right
        }))
        assert.ok(singleLines, label)
        if (width === 320 && text === 200) {
          const lastLine = await page.locator('.verb-form').first().evaluate(cell => {
            const text = cell.firstChild!
            const range = document.createRange()
            const finalCharacter = text.textContent!.length - 1
            const tops = [finalCharacter - 1, finalCharacter].map(index => {
              range.setStart(text, index)
              range.setEnd(text, index + 1)
              return range.getBoundingClientRect().top
            })
            return tops[0] === tops[1]
          })
          assert.ok(lastLine, 'The long Greek form must not leave a single letter on its last line')
          if (process.env.VERB_SCREENSHOTS_DIR) {
            await page.locator('#verb-tense-heading').evaluate(el => el.scrollIntoView({ block: 'start' }))
            await snap(page, 'text-200-320', false)
          }
        }

        await choose(page, 'σταματάω')
        await noClippedText(page.locator('.verb-usage p'), label)
        assert.equal(await page.locator('.verb-usage p').textContent(), getVerb('σταματάω').note)
        if (width === 320 && text === 100) {
          await page.locator('.verb-usage').evaluate(el => el.scrollIntoView({ block: 'center' }))
          await snap(page, 'long-note-320', false)
        }

        await button(page, 'Очистить поиск').click()
        const popup = page.locator('.ui-combobox-popover')
        await popup.waitFor()
        await page.waitForFunction(count => document.querySelectorAll('.ui-combobox-popover [role=option]').length === count, verbs.length)
        await page.waitForFunction(() => {
          const box = document.querySelector('.ui-combobox-popover')?.getBoundingClientRect()
          return box && box.left >= -1 && box.right <= innerWidth + 1 && box.top >= -1 && box.bottom <= innerHeight + 1
        })
        const scroll = await popup.evaluate(el => [el, ...el.querySelectorAll('[data-reka-combobox-viewport], [role=listbox]')].map(node => ({
          tag: node.tagName,
          role: node.getAttribute('role'),
          viewport: node.hasAttribute('data-reka-combobox-viewport'),
          height: node.clientHeight,
          content: node.scrollHeight,
          overflowY: getComputedStyle(node).overflowY,
        })))
        assert.ok(scroll.some(node => node.content > node.height && /scroll|auto/.test(node.overflowY)), JSON.stringify({ label, scroll }))
        await noClippedText(popup.locator('.verb-option > *'), label)
        await pageFits(page, label)
        await input(page).press('Escape')
        await page.locator('.verb-usage').evaluate(el => el.scrollIntoView({ block: 'end' }))
        if (await page.locator('.app-mobile-nav').isVisible()) {
          const nav = await page.locator('.app-mobile-nav').boundingBox()
          const note = await page.locator('.verb-usage').boundingBox()
          assert.ok(nav && note && note.y < nav.y && note.y + note.height <= nav.y + 1, JSON.stringify({ label, nav, note }))
        }
        assert.deepEqual(errors, [], label)
      } finally { await context.close() }
    }
  }
})

test('Verb learning text and option text meet computed contrast and keyboard focus is visible', async t => {
  const { context, page, errors } = await open()
  t.after(() => context.close())
  await choose(page, 'σταματάω')
  async function checkContrast(elements: Locator) {
    const measured = await elements.evaluateAll(nodes => nodes.map(node => {
      const parse = (css: string) => [...css.matchAll(/[\d.]+/g)].map(n => Number(n[0]))
      const luminance = (rgb: number[]) => rgb.slice(0, 3).reduce((sum, channel, index) => {
        const s = channel / 255
        return sum + (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][index]
      }, 0)
      let surface: Element | null = node
      let bg = parse(getComputedStyle(surface).backgroundColor)
      while (surface.parentElement && bg[3] === 0) {
        surface = surface.parentElement
        bg = parse(getComputedStyle(surface).backgroundColor)
      }
      const fg = parse(getComputedStyle(node).color)
      const pair = [luminance(fg), luminance(bg)].sort((a, b) => b - a)
      return { fg, bg, ratio: (pair[0] + 0.05) / (pair[1] + 0.05), size: parseFloat(getComputedStyle(node).fontSize) }
    }))
    assert.ok(measured.length > 0 && measured.every(sample => sample.ratio >= 4.5 && sample.size >= 14), JSON.stringify(measured))
  }
  await checkContrast(page.locator('.verb-lemma-reading, .verb-reading, .verb-person-greek, .verb-person-russian, .verb-form, .verb-usage p, .verbs-hint'))
  await button(page, 'Очистить поиск').press('Enter')
  await checkContrast(page.locator('.verb-option strong, .verb-option small'))
  await input(page).press('Escape')
  await tense(page, 'Настоящее').press('Tab')
  await next(page).press('Tab')
  const focus = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)
  assert.notEqual(focus, 'none')
  assert.deepEqual(errors, [])
})
