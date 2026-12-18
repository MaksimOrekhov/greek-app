import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import type { Browser, Page } from 'playwright-core'
import { createServer } from 'vite'
import { settleTrainerLayout } from './trainerViewport.ts'
import { CLOCK_HISTORY_KEY } from '../../src/lib/trainers/clockTime/history.ts'
import { formatClockTime, getClockAngles } from '../../src/lib/trainers/clockTime/time.ts'
import type { ClockMechanic, ClockMode } from '../../src/lib/trainers/clockTime/types.ts'
import { clockReference, eventReference } from '../fixtures/clockTimeReference.ts'

const { chromium } = createRequire(import.meta.url)('playwright-core') as typeof import('playwright-core')
let server: Awaited<ReturnType<typeof createServer>>
let browser: Browser
let root: string
const widths = [320, 360, 375, 390, 430, 768, 1024, 1440]
const route = '/trainers/clock-time'
const isolation = {
  'greek-flashcards:spaced-repetition:v1': {},
  'greek-app:vocabulary-match:cycle:v1': { version: 1, order: [], completedIds: [], cycle: 0 },
  'greek-app:t7-reading-comprehension:history:v1': { version: 1, recentTextIds: [], recentQuestionIds: [] },
  'greek-app:clock-test-marker': { marker: 'unchanged' },
}
function eventTime(text: string, lead: string, period: string, hours: readonly number[]) {
  return hours.flatMap(hour => clockReference.slice(0, 12).map(slot => hour * 60 + slot.time))
    .find(time => text.includes(lead + clockReference[time % 720 / 5]!.event + ' ' + period + '.'))
}

const screenshots = new Set<string>()

before(async () => {
  process.env.VITE_SUPABASE_URL = ''
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = ''
  server = await createServer({ envDir: false, server: { host: '127.0.0.1', port: 0, hmr: false } })
  await server.listen()
  root = server.resolvedUrls!.local[0]!
  const executablePath = process.env.STUDY_CHROME_PATH
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
})
after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

async function open() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const errors: string[] = []
  const external: string[] = []
  await context.route(url => url.origin !== new URL(root).origin, route => {
    external.push(route.request().url())
    return route.abort()
  })
  await context.addInitScript(seed => {
    let randomSeed = 842
    Math.random = () => (randomSeed = (Math.imul(randomSeed, 1664525) + 1013904223) >>> 0) / 2 ** 32
    if (sessionStorage.getItem('clock-browser-seeded')) return
    for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, JSON.stringify(value))
    sessionStorage.setItem('clock-browser-seeded', 'true')
  }, isolation)
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' || message.type() === 'warning' && /Vue warn/.test(message.text())) errors.push(message.text())
  })
  page.setDefaultTimeout(7500)
  return { context, page, errors, external }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const active = (page: Page) => page.locator('.clock-exercise')
const dial = (page: Page) => page.locator('.clock-face')
const optionLabels = (page: Page) => page.locator('.clock-options .trainer-option-body > span:first-child')
const history = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), CLOCK_HISTORY_KEY)

async function assertFits(page: Page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'overflow at ' + page.viewportSize()?.width)
  const targets = await active(page).locator('button').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect()
    return [box.width, box.height]
  }))
  assert.ok(targets.every(([width, height]) => width! >= 43.5 && height! >= 43.5), JSON.stringify(targets))
}

async function checkWidths(page: Page) {
  for (const scale of ['', '200%']) {
    await page.evaluate(value => { document.documentElement.style.fontSize = value }, scale)
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 360 ? 740 : 844 })
      await settleTrainerLayout(page)
      await assertFits(page)
      if (width === 360) {
        const action = await active(page).locator('.trainer-action').boundingBox()
        const nav = await page.locator('.app-mobile-nav').boundingBox()
        assert.ok(action && nav && action.y >= 0 && action.y + action.height <= nav.y, 'T11 action above navigation')
      }
    }
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  await page.setViewportSize({ width: 390, height: 844 })
}

async function capture(page: Page, name: string) {
  const dir = process.env.CLOCK_SCREENSHOTS_DIR
  if (!dir || screenshots.has(name)) return
  screenshots.add(name)
  await mkdir(dir, { recursive: true })
  for (const width of [390, 1440]) {
    const scroll = await page.evaluate(() => scrollY)
    await page.setViewportSize({ width, height: width === 390 ? 844 : 950 })
    await page.evaluate(async () => {
      await document.fonts.ready
      window.scrollTo({ top: 0, behavior: 'instant' })
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    })
    const showFeedback = name === 'correct' || name === 'incorrect'
    await page.screenshot({ path: dir + '/' + name + '-' + width + '.png', fullPage: showFeedback, animations: 'disabled', scale: 'css' })
    await page.evaluate(value => scrollTo(0, value), scroll)
  }
  await page.setViewportSize({ width: 390, height: 844 })
}

async function displayedClockTime(page: Page) {
  const [hours, minutes] = await dial(page).locator('.clock-hour, .clock-minute').evaluateAll(lines =>
    lines.map(line => Number(line.getAttribute('transform')!.match(/^rotate\((\d+(?:\.\d+)?)/u)![1])))
  const minute = minutes! / 6
  const hour = (hours! - minute / 2) / 30
  assert.ok(Number.isInteger(hour))
  return hour * 60 + minute
}

async function solve(page: Page, correct: boolean, resume = false): Promise<ClockMechanic> {
  const instruction = (await active(page).locator('h2').textContent())!
  if (instruction.startsWith('Установи')) {
    const content = (await page.locator('.clock-phrase').textContent())!
    const goal = clockReference.find(item => content === 'Είναι ' + item.greek + '.')!.time
    const initial = await displayedClockTime(page)
    assert.notEqual(initial, goal)
    if (correct) {
      const hourSteps = (Math.floor(goal / 60) - Math.floor(initial / 60) + 12) % 12
      const nextHour = hourSteps <= 6 ? 'Увеличить часы' : 'Уменьшить часы'
      for (let step = 0; step < Math.min(hourSteps, 12 - hourSteps); step++) await button(page, nextHour).press('Enter')
      const minuteSteps = ((goal % 60 - initial % 60 + 60) % 60) / 5
      const nextMinute = minuteSteps <= 6 ? 'Увеличить минуты' : 'Уменьшить минуты'
      for (let step = 0; step < Math.min(minuteSteps, 12 - minuteSteps); step++) await button(page, nextMinute).press('Space')
      if (resume) {
        await page.reload()
        await active(page).waitFor()
      }
      assert.equal(await displayedClockTime(page), goal)
      assert.equal(await active(page).locator('output').textContent(), formatClockTime(goal))
      assert.equal(await dial(page).locator('.clock-hour').getAttribute('transform'), 'rotate(' + getClockAngles(goal).hour + ' 96 96)')
    }
    await button(page, 'Проверить').press('Enter')
    assert.ok(await button(page, 'Увеличить минуты').isDisabled())
    assert.ok(await button(page, 'Уменьшить часы').isDisabled())
    return 'set'
  }
  const isRead = instruction.startsWith('Как сказать')
  let answer: string
  let otherAnswer: string | undefined
  if (isRead) {
    answer = 'Είναι ' + clockReference[(await displayedClockTime(page)) / 5]!.greek + '.'
  } else {
    const text = (await page.locator('.clock-phrase').textContent())!
    const template = Object.values(eventReference).find(item => item.prompt === instruction)!
    const time = eventTime(text, template.lead, template.periods[0], template.hours[0])
    assert.notEqual(time, undefined, text)
    answer = formatClockTime(time!, true)
    const other = eventTime(text, template.other, template.periods[1], template.hours[1])
    if (other !== undefined) otherAnswer = formatClockTime(other, true)
  }
  const options = await optionLabels(page).allTextContents()
  if (otherAnswer) assert.ok(options.includes(otherAnswer), otherAnswer)
  assert.ok(options.includes(answer), answer)
  const sameNamedHour = isRead ? options.find(label =>
    label !== answer && label.split(' ')[1] === answer.split(' ')[1]) : undefined
  if (isRead) assert.ok(sameNamedHour, options.join(' / '))
  const wrong = sameNamedHour ?? otherAnswer ?? options.find(label => label !== answer)!
  const select = (label: string) => optionLabels(page).getByText(label, { exact: true }).locator('../..')
  assert.ok(await button(page, 'Проверить').isDisabled())
  assert.equal(await active(page).locator('.trainer-feedback').count(), 0)
  await select(wrong).press('Space')
  if (correct) await select(answer).press('Enter')
  if (resume) {
    await page.reload()
    await active(page).waitFor()
    assert.deepEqual(await optionLabels(page).allTextContents(), options)
  }
  assert.equal(await select(correct ? answer : wrong).getAttribute('aria-pressed'), 'true')
  await button(page, 'Проверить').press('Enter')
  assert.ok(await select(answer).isDisabled())
  if (!isRead) await page.locator('.clock-event-explanation').filter({ hasText: /«.+».*[0-9]:[0-9]{2}/u }).waitFor()
  return isRead ? 'read' : 'event'
}

const modeLabels = { mixed: 'Смешанная тренировка', read: 'Прочитай часы', set: 'Установи время', event: 'Время события' }
const levelLabels = { full: 'Полный уровень', basic: 'Базовый уровень' }
const selector = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true })

async function choose(page: Page, label: string, option: string) {
  const trigger = selector(page, label)
  await trigger.click()
  await page.getByRole('option', { name: option, exact: true }).click()
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
  assert.match((await trigger.textContent())!, new RegExp(option, 'u'))
}

async function start(page: Page, mode: ClockMode, level: 'basic' | 'full' = 'full') {
  await choose(page, 'Режим', modeLabels[mode])
  await choose(page, 'Сложность', levelLabels[level])
  await button(page, 'Начать тренировку').press('Enter')
}

test('T11 catalog, theory and deep link open one accessible mixed session, restore history and show results', async t => {
  const { page, context, errors, external } = await open()
  t.after(() => context.close())
  await page.goto(root + '#/trainers')
  await page.getByRole('link', { name: 'Начать: Который час?' }).click()
  await page.waitForURL(url => url.hash === '#' + route)
  await page.getByRole('link', { name: 'Как сказать, который час' }).click()
  await page.getByRole('link', { name: 'Потренировать время' }).click()
  await page.waitForURL(url => url.hash === '#' + route)
  await page.reload()
  assert.match((await selector(page, 'Режим').textContent())!, /Смешанная тренировка/u)
  const difficulty = selector(page, 'Сложность')
  assert.match((await difficulty.textContent())!, /Полный уровень/u)
  assert.equal(await difficulty.getAttribute('data-slot'), 'select-trigger')
  assert.equal(await page.locator('form select:visible').count(), 0)
  await difficulty.press('Enter')
  await page.getByRole('option', { name: 'Базовый уровень' }).waitFor()
  await capture(page, 'settings-select')
  await page.keyboard.press('Escape')
  assert.equal(await difficulty.getAttribute('aria-expanded'), 'false')
  await capture(page, 'settings')
  await start(page, 'mixed')
  assert.equal(await history(page), null)
  const counts = { read: 0, set: 0, event: 0 }
  for (let index = 0; index < 10; index++) {
    await page.getByRole('progressbar', { name: 'Задание ' + (index + 1) + ' из 10' }).waitFor()
    const heading = page.locator('#clock-instruction')
    assert.ok(await heading.evaluate(node => document.activeElement === node))
    const instruction = (await heading.textContent())!
    const kind = instruction.startsWith('Как сказать') ? 'read' : instruction.startsWith('Установи') ? 'set' : 'event'
    if (counts[kind] === 0) {
      await checkWidths(page)
      await capture(page, kind)
    }
    const correct = counts[kind] > 0
    assert.equal(await solve(page, correct), kind)
    await active(page).getByRole('heading', { name: correct ? 'Верно!' : 'Пока неверно' }).waitFor()
    assert.equal((await history(page)).recent.length, index + 1)
    if (kind === 'event') {
      if (counts[kind] === 0) await checkWidths(page)
      await capture(page, correct ? 'correct' : 'incorrect')
    }
    counts[kind]++
    await button(page, index === 9 ? 'Показать результат' : index % 2 ? 'Следующий раунд' : 'Следующее задание').press('Enter')
  }
  await page.getByRole('heading', { name: 'Тренировка завершена' }).waitFor()
  assert.deepEqual(counts, { read: 4, set: 3, event: 3 })
  assert.deepEqual(await page.locator('.trainer-result-metrics dd').allTextContents(), ['7 из 10', '3 из 4', '2 из 3', '2 из 3'])
  await capture(page, 'results')
  const saved = await history(page)
  await button(page, 'Разобрать ошибки · 3').click()
  for (let i = 0; i < 3; i++) {
    await active(page).locator('.trainer-feedback').waitFor()
    await button(page, i === 2 ? 'Повторить задания' : 'Дальше').click()
  }
  const retried = new Set<ClockMechanic>()
  for (let i = 0; i < 3; i++) {
    await page.getByRole('progressbar', { name: 'Задание ' + (i + 1) + ' из 3' }).waitFor()
    retried.add(await solve(page, true))
    await button(page, i === 2 ? 'Показать результат' : i === 1 ? 'Следующий раунд' : 'Следующее задание').click()
  }
  await page.getByRole('heading', { name: 'Все ошибки исправлены!' }).waitFor()
  assert.equal(retried.size, 3)
  assert.deepEqual(await history(page), saved)
  assert.deepEqual(await page.locator('.trainer-result-metrics dd').allTextContents(), ['3 из 3', '7 из 10'])
  await button(page, 'Новая тренировка').click()
  await page.getByRole('progressbar', { name: 'Задание 1 из 10' }).waitFor()
  assert.deepEqual(await history(page), saved)
  await page.getByRole('link', { name: 'К тренажёрам', exact: true }).click()
  await page.getByRole('heading', { name: 'Тренажёры', exact: true }).waitFor()
  await page.getByRole('link', { name: /Продолжить · 1 из 10.*Который час/ }).click()
  await active(page).waitFor()
  await page.getByRole('link', { name: 'К тренажёрам', exact: true }).click()
  await page.getByRole('button', { name: /Начать заново.*Который час/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Начать заново' }).click()
  await start(page, 'read', 'basic')
  assert.deepEqual(await history(page), saved)
  await solve(page, true)
  assert.equal((await history(page)).recent.length, 11)
  const unchanged = await page.evaluate(keys => Object.fromEntries(keys.map(key => [key, JSON.parse(localStorage.getItem(key)!)])), Object.keys(isolation))
  assert.deepEqual(unchanged, isolation)
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
})

for (const mode of ['mixed', 'read', 'set', 'event'] as const) {
  test('T11 ' + mode + ' completes ten questions and preserves settings', async t => {
    const { page, context, errors } = await open()
    t.after(() => context.close())
    await page.goto(root + '#' + route)
    await start(page, mode, mode === 'mixed' ? 'basic' : 'full')
    const counts = { read: 0, set: 0, event: 0 }
    for (let index = 0; index < 10; index++) {
      const kind = await solve(page, index !== 0, index === 1 && mode !== 'mixed')
      if (index === 1 && mode !== 'mixed') {
        const saved = await history(page)
        await page.reload()
        await active(page).locator('.trainer-feedback').waitFor()
        assert.deepEqual(await history(page), saved)
      }
      if (mode !== 'mixed') assert.equal(kind, mode)
      counts[kind]++
      await active(page).getByRole('heading', { name: index === 0 ? 'Пока неверно' : 'Верно!' }).waitFor()
      assert.equal((await history(page)).recent.length, index + 1)
      await button(page, index === 9 ? 'Показать результат' : index % 2 ? 'Следующий раунд' : 'Следующее задание').click()
    }
    const metrics = await page.locator('.trainer-result-metrics dd').allTextContents()
    assert.equal(metrics[0], '9 из 10')
    await button(page, 'Разобрать ошибки · 1').waitFor()
    if (mode === 'mixed') assert.deepEqual(counts, { read: 4, set: 3, event: 3 })
    else assert.deepEqual(metrics, ['9 из 10'])
    await button(page, 'Изменить настройки').click()
    assert.match((await selector(page, 'Режим').textContent())!, new RegExp(modeLabels[mode], 'u'))
    assert.deepEqual(errors, [])
  })
}
