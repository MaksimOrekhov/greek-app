import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'
import type { Browser, Page } from 'playwright-core'
import { words } from '../../src/data/words.ts'

const { chromium } = createRequire(import.meta.url)('playwright-core') as typeof import('playwright-core')
const concepts = ['Mediterranean Premium', 'Modern Learning', 'Editorial Premium']
const views = [
  ['study', 'План на сегодня'],
  ['dictionary', 'Словарь'],
  ['theory', 'Определённый артикль'],
  ['trainer', 'Заполни пропуск'],
] as const
const longestGreek = words.reduce((longest, word) => word.greek.length > longest.greek.length ? word : longest)
const longestRussian = words.reduce((longest, word) => word.russian.length > longest.russian.length ? word : longest)
let browser: Browser
let server: Awaited<ReturnType<typeof createServer>>
let url: string

before(async () => {
  server = await createServer({ envDir: false, server: { host: '127.0.0.1', port: 0, hmr: false } })
  await server.listen()
  url = new URL('design-lab.html', server.resolvedUrls!.local[0]).href
  const executablePath = process.env.STUDY_CHROME_PATH
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
})

after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

async function openLab(width: number, height = 844) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' })
  const errors: string[] = []
  const external: string[] = []
  await context.route(request => request.origin !== new URL(url).origin, route => {
    external.push(route.request().url())
    return route.abort()
  })
  await context.addInitScript(() => localStorage.setItem('greek-flashcards:spaced-repetition:v1', 'study-sentinel'))
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' || (message.type() === 'warning' && !message.text().startsWith('[Vue warn]: Runtime directive'))) {
      errors.push(message.text())
    }
  })
  await page.goto(url)
  await page.getByRole('heading', { name: 'План на сегодня', exact: true }).waitFor()
  return { context, page, errors, external }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const face = (page: Page) => page.locator('.study-face:not([inert]) .card-word')
const stage = (page: Page) => page.locator('.lab-stage')

async function pickConcept(page: Page, name: string) {
  await page.getByRole('group', { name: 'Концепция', exact: true }).getByRole('button', { name: new RegExp(name) }).click()
  await page.evaluate(() => document.fonts.ready)
}

async function pickView(page: Page, view: typeof views[number][0]) {
  const [, title] = views.find(([id]) => id === view)!
  await page.getByRole('combobox', { name: 'Экран', exact: true }).selectOption(view)
  await page.getByRole('heading', { name: title, exact: true }).waitFor()
}

async function assertNoOverflow(page: Page) {
  const layout = await page.evaluate(() => {
    const main = document.querySelector<HTMLElement>('.product-content')!
    const shell = document.querySelector<HTMLElement>('.lab-stage')!
    return {
      document: document.documentElement.scrollWidth - innerWidth,
      content: main.scrollWidth - main.clientWidth,
      stage: shell.scrollWidth - shell.clientWidth,
    }
  })
  assert.ok(Object.values(layout).every(value => value <= 1), JSON.stringify(layout))
}

async function snap(page: Page, name: string, dialog = false) {
  const directory = process.env.LAB_SCREENSHOTS_DIR
  if (!directory) return
  await mkdir(directory, { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  const options = { path: directory + '/' + name + '.png', animations: 'disabled', scale: 'css' } as const
  if (dialog) await page.screenshot(options)
  else await stage(page).screenshot(options)
}

test('All three concepts reflow the four screens and fit real long cards', async t => {
  const { context, page, errors, external } = await openLab(1440)
  t.after(() => context.close())
  await button(page, '390 px').click()
  assert.equal((await stage(page).boundingBox())!.width, 390)
  await button(page, 'На всю ширину').click()
  assert.equal((await stage(page).boundingBox())!.width, 1440)

  for (const [index, name] of concepts.entries()) {
    await pickConcept(page, name)
    const letter = 'abc'[index]
    for (const width of [320, 360, 390, 430, 768, 1440]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
      for (const [view] of views) {
        await pickView(page, view)
        await assertNoOverflow(page)
        if (width === 390 || width === 1440) await snap(page, `${letter}-${view}-${width}`)
      }

      await pickView(page, 'study')
      const sizes = await page.locator('.product-shell button:visible').evaluateAll(items => items.map(el => {
        const { width, height } = el.getBoundingClientRect()
        return { width, height, name: el.textContent?.trim() || el.getAttribute('aria-label') }
      }))
      assert.ok(sizes.every(item => item.width >= 43.9 && item.height >= 43.9), JSON.stringify(sizes))
      await button(page, 'Длинные карточки').click()
      assert.equal(await face(page).textContent(), longestGreek.greek)
      await assertNoOverflow(page)
      await button(page, 'Дальше').click()
      const card = page.locator('.study-card')
      const height = await card.evaluate(el => (el as HTMLElement).offsetHeight)
      await button(page, 'Показать перевод').click()
      assert.equal(await face(page).textContent(), longestRussian.russian)
      await assertNoOverflow(page)
      assert.equal(await card.evaluate(el => (el as HTMLElement).offsetHeight), height)
      await button(page, 'Обычная порция').click()
    }
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
})

test('Study, filters, selection and feedback work in each concept without changing storage', async t => {
  const { context, page, errors, external } = await openLab(390)
  t.after(() => context.close())
  const snapshot = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)))
  const stored = await snapshot()

  for (const [index, name] of concepts.entries()) {
    const letter = 'abc'[index]
    await button(page, 'Сбросить демонстрационные данные').click()
    await pickConcept(page, name)
    await pickView(page, 'study')
    assert.equal(await face(page).textContent(), 'περιμένω')
    await button(page, 'Показать перевод').click()
    assert.equal(await face(page).textContent(), 'ждать')
    await snap(page, `${letter}-study-back-390`)
    const ratings = page.getByRole('group', { name: 'Оценка карточки' })
    assert.deepEqual((await ratings.getByRole('button').allInnerTexts()).map(label => label.trim().replace(/\s+/g, ' ')), [
      'Не знаю 10 минут', 'Знаю слабо 1 день', 'Знаю 3 дня', 'Знаю отлично 7 дней',
    ])
    await ratings.getByRole('button', { name: /Знаю отлично/ }).click()
    assert.equal(await page.getByRole('progressbar', { name: 'Выполнено повторений' }).getAttribute('aria-valuenow'), '13')

    await button(page, 'Назад').click()
    await button(page, 'Частота повторения').click()
    const frequency = page.getByRole('dialog', { name: 'Частота повторения' })
    await frequency.getByRole('radio', { name: /Чаще/ }).click()
    assert.equal(await frequency.getByRole('radio', { name: /Чаще/ }).getAttribute('aria-checked'), 'true')
    await snap(page, `${letter}-frequency-390`, true)
    await page.keyboard.press('Escape')
    await frequency.waitFor({ state: 'hidden' })

    await button(page, 'Настройки').click()
    const settings = page.getByRole('dialog', { name: 'Настройки обучения' })
    await snap(page, `${letter}-settings-390`, true)
    await settings.getByRole('radio', { name: 'Русский' }).click()
    await settings.getByRole('button', { name: 'Закрыть' }).click()
    assert.equal(await face(page).textContent(), 'ждать')
    await button(page, 'Показать перевод').click()
    assert.equal(await face(page).textContent(), 'περιμένω')

    await button(page, 'Повторить').click()
    const beforeShuffle = await face(page).textContent()
    await button(page, 'Перемешать').click()
    assert.notEqual(await face(page).textContent(), beforeShuffle)
    await button(page, 'Новые').click()
    const beforeRetry = await face(page).textContent()
    await page.getByRole('button', { name: /Закрепить слова/ }).click()
    assert.notEqual(await face(page).textContent(), beforeRetry)
    await button(page, 'Показать перевод').click()
    await page.getByRole('button', { name: /Знаю слабо/ }).click()
    await page.getByRole('progressbar', { name: 'Позиция в закреплении' }).waitFor()
    assert.equal(await page.getByRole('progressbar', { name: 'Выполнено повторений' }).getAttribute('aria-valuenow'), '13')
    await button(page, 'Вернуться к основному плану').click()
    assert.equal(await face(page).textContent(), beforeRetry)
    assert.equal(await button(page, 'Новые').getAttribute('aria-pressed'), 'true')
    await page.getByRole('button', { name: /Закрепить слова/ }).click()
    for (let card = 0; card < 4; card++) {
      await button(page, 'Показать перевод').click()
      await page.getByRole('button', { name: /Знаю отлично/ }).click()
    }
    await page.getByRole('heading', { name: 'Закрепление завершено' }).waitFor()
    await button(page, 'Вернуться к основному плану').click()
    assert.equal(await face(page).textContent(), beforeRetry)

    await page.getByRole('navigation', { name: 'Разделы прототипа' }).getByRole('button', { name: 'Словарь' }).click()
    const search = page.getByRole('searchbox', { name: 'Поиск по словарю' })
    await search.fill('ждать')
    assert.equal(await page.locator('.dictionary-entry').count(), 1)
    assert.match(await page.locator('.dictionary-entry').innerText(), /Чаще/)
    await page.getByRole('checkbox', { name: 'Выбрать περιμένω' }).check()
    await search.fill('')
    await page.getByRole('checkbox', { name: 'Выбрать θάλασσα' }).check()
    assert.equal(await page.getByRole('checkbox', { checked: true }).count(), 2)
    await button(page, 'Снять выбор · 2').click()
    await page.getByRole('combobox', { name: 'Статус' }).click()
    await page.getByRole('option', { name: 'Изучено' }).click()
    const filtered = await page.locator('.dictionary-entry').count()
    assert.ok(filtered > 0 && filtered < 8)
    const category = page.getByRole('combobox', { name: 'Категория' })
    await category.fill('Предметы')
    await page.getByRole('option', { name: 'Предметы', exact: true }).click()
    await assertNoOverflow(page)

    await pickView(page, 'theory')
    await page.getByRole('table').waitFor()
    await page.getByRole('heading', { name: 'Важное правило' }).waitFor()
    await pickView(page, 'trainer')
    await button(page, 'Εσύ').click()
    await button(page, 'Проверить').click()
    await page.getByText('Есть ошибка', { exact: true }).waitFor()
    assert.ok((await page.locator('.trainer-feedback p').innerText()).trim())
    if (index === 0) await snap(page, 'a-trainer-feedback-390')
    await button(page, 'Дальше').click()
    const choice = page.getByRole('group', { name: 'Варианты ответа' }).getByRole('button').first()
    await choice.click()
    await button(page, 'Проверить').click()
    await page.getByText('Верно', { exact: true }).waitFor()
  }
  assert.deepEqual(await snapshot(), stored)
  assert.deepEqual(external, [])
  assert.deepEqual(errors, [])
})

test('The three flips animate in both directions and reduced motion keeps the card still', async t => {
  const { context, page, errors } = await openLab(320)
  t.after(() => context.close())
  for (const name of concepts) {
    await pickConcept(page, name)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const sides = page.locator('.study-card-sides')
    for (const label of ['Показать перевод', 'Лицевая сторона']) {
      await sides.evaluate(el => getComputedStyle(el).transform)
      await button(page, label).click()
      await sides.evaluate(async el => {
        const transition = el.getAnimations().find(animation => animation instanceof CSSTransition && animation.transitionProperty === 'transform')
        if (!transition) throw new Error('Переворот должен менять transform с переходом')
        await transition.finished
      })
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await button(page, 'Показать перевод').click()
    assert.equal(await sides.evaluate(el => el.getAnimations().length), 0)
    assert.equal(await face(page).textContent(), 'ждать')
    await button(page, 'Лицевая сторона').click()
  }
  assert.deepEqual(errors, [])
})

test('The narrow shell fits enlarged labels and loads local fonts for all three alphabets', async t => {
  const { context, page } = await openLab(320, 560)
  t.after(() => context.close())
  const cdp = await context.newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')

  for (const [index, name] of concepts.entries()) {
    await pickConcept(page, name)
    const family = ['Alegreya', 'Inter', 'Noto Serif'][index]
    await page.evaluate(async () => {
      const word = document.querySelector('.card-word')!
      const sample = document.createElement('span')
      sample.id = 'lab-font-sample'
      sample.style.fontFamily = getComputedStyle(word).fontFamily
      sample.textContent = 'περιμένω άέήίόύώϊΐϋΰ Ждём λέξη GreekApp'
      document.querySelector('.product-content')!.append(sample)
      await document.fonts.ready
    })
    const { root } = await cdp.send('DOM.getDocument')
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#lab-font-sample' })
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    assert.ok(fonts.length > 0 && fonts.every(font => font.isCustomFont && font.familyName.includes(family)), JSON.stringify(fonts))
    await page.locator('#lab-font-sample').evaluate(el => el.remove())

    for (const scale of [100, 200]) {
      await page.evaluate(value => { document.documentElement.style.fontSize = `${value}%` }, scale)
      await assertNoOverflow(page)
      const header = page.locator('.product-header')
      const logo = (await header.locator('.product-logo').boundingBox())!
      const account = (await header.locator('.product-account').boundingBox())!
      assert.ok(logo.x + logo.width <= account.x + 1 || logo.y + logo.height <= account.y + 1, name)
      const labels = await page.locator('.product-menu button span, .study-modes button span').evaluateAll(spans => spans.map(span => {
        const button = span.closest('button')!.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(span)
        const text = range.getBoundingClientRect()
        return { label: span.textContent, fits: text.left >= button.left - 1 && text.right <= button.right + 1, lines: range.getClientRects().length }
      }))
      assert.equal(labels.length, 7)
      assert.ok(labels.every(label => label.fits && label.lines === 1), `${name}, ${scale}% ${JSON.stringify(labels)}`)
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  }
})
