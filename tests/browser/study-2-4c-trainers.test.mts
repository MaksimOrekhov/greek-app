import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import type { Browser, Locator, Page } from 'playwright-core'
import { createServer } from 'vite'
import { assertTrainerViewport, settleTrainerLayout } from './trainerViewport.ts'
import { trainerTopics } from '../../src/data/trainers/topicRegistry.ts'
import { trainerPairSets } from '../../src/data/trainers/pairSets.ts'
import { trainerMultiSelectQuestions } from '../../src/data/trainers/multiSelectQuestions.ts'
import { completeFillGapSentence, trainerFillGapQuestions } from '../../src/data/trainers/fillGapQuestions.ts'
import { dialogueQuestions } from '../../src/data/trainers/dialogueQuestions.ts'
import { readingTexts } from '../../src/data/trainers/readingTexts.ts'
import { articleGenderNouns } from '../../src/data/trainers/verifiedArticleNouns.ts'
import { words } from '../../src/data/words.ts'
import { createMultiSelectSession } from '../../src/lib/trainers/multiSelectSession.ts'
import { generateMultiSelectQuestions } from '../../src/lib/trainers/generation/multiSelectGenerator.ts'
import { VERIFIED_COUNTING_NUMBERS } from '../../src/data/trainers/generation/verifiedContent.ts'
import { VERIFIED_ORDER_PRICES } from '../../src/data/trainers/orderItemsContent.ts'
import { orderItemsQuestions } from '../../src/data/trainers/orderItemsQuestions.ts'
import { buildOrderItemsExplanation, type OrderItemsItem, type OrderItemsQuestion } from '../../src/lib/trainers/orderItems/orderItems.ts'
import { adaptWordsToTrainerPairs } from '../../src/lib/trainers/vocabularyMatch.ts'
import { createTrainerSession } from '../../src/lib/trainers/session.ts'
import { createFillGapSession } from '../../src/lib/trainers/fillGap/fillGapSession.ts'
import { VOCABULARY_MATCH_HISTORY_KEY } from '../../src/lib/trainers/vocabularyMatchHistory.ts'
import { ORDER_ITEMS_HISTORY_STORAGE_KEY } from '../../src/lib/trainers/orderItems/orderItemsHistory.ts'
import { DIALOGUE_HISTORY_KEY, emptyDialogueQuestionHistory, rememberDialogueQuestions } from '../../src/lib/trainers/dialogue/dialogueHistory.ts'
import { READING_HISTORY_KEY } from '../../src/lib/trainers/readingComprehension/readingHistory.ts'
import { ARTICLE_GENDER_HISTORY_KEY, createArticleGenderHistory } from '../../src/lib/trainers/articleGender/articleGenderHistory.ts'

const { chromium, devices } = createRequire(import.meta.url)('playwright-core') as typeof import('playwright-core')
const seed = 261
const widths = [320, 360, 375, 390, 430, 768, 1024, 1440]

const routes = {
  t1: '/trainers/directions-and-movement',
  t2: '/trainers/numbers/multi-select',
  t3: '/trainers/object-pronouns/fill-gaps',
  t4: '/trainers/numbers/order-items',
  t5: '/trainers/vocabulary/match-pairs',
  t6: '/trainers/dialogues',
  t7: '/trainers/reading-comprehension',
  t10: '/trainers/noun-articles',
}

const trainerHistories = {
  t2: 'greek-app:multi-select-question-history',
  t3: 'greek-app:fill-gap-question-history',
  t4: ORDER_ITEMS_HISTORY_STORAGE_KEY,
  t5: VOCABULARY_MATCH_HISTORY_KEY,
  t6: DIALOGUE_HISTORY_KEY,
  t7: READING_HISTORY_KEY,
  t10: ARTICLE_GENDER_HISTORY_KEY,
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

function randomSource(initial: number) {
  let state = initial
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

async function setup(path = '/trainers', width = 390, height = 844, pickedSeed = seed) {
  const device = width < 500 ? devices['iPhone 13'] : undefined
  const context = await browser.newContext({ ...device, viewport: { width, height }, reducedMotion: 'reduce' })
  const externalRequests: string[] = []
  await context.route(url => url.origin !== new URL(root).origin, route => {
    externalRequests.push(route.request().url())
    return route.abort()
  })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'warning' && /(?:Vue warn|Vue Router warn)/.test(message.text())) errors.push(message.text())
  })
  page.setDefaultTimeout(7500)
  await page.addInitScript(randomSeed => {
    let state = randomSeed
    Math.random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state / 2 ** 32
    }
    const prefix = 'greek-flashcards:study-plan:v1:guest:'
    if (localStorage.getItem('greek-flashcards:spaced-repetition:v1') === null) {
      localStorage.setItem('greek-flashcards:spaced-repetition:v1', '{}')
      localStorage.setItem('greek-flashcards:word-introductions:v1', '{}')
      localStorage.setItem(prefix + 'extra:2026-12-01', '3')
      localStorage.setItem(prefix + 'collections', '{"collections":{},"words":{},"categories":{}}')
      localStorage.setItem(prefix + 'settings', '{"dailyReviewGoal":34,"dailyNewGoal":7,"adaptiveNew":true}')
      localStorage.setItem(prefix + 'portion', '{"day":"2026-12-01","mode":"new","ids":["μένω"],"position":0}')
    }
  }, pickedSeed)
  await page.goto(root + '#/trainers')
  await page.getByRole('heading', { name: 'Тренажёры', exact: true }).waitFor()
  const before = await storageSnapshot(page)
  if (path !== '/trainers') {
    await page.evaluate(randomSeed => {
      let state = randomSeed
      Math.random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        return state / 2 ** 32
      }
    }, pickedSeed)
    await open(page, path)
  }
  await page.evaluate(() => document.fonts.ready)
  return { context, page, before, errors, externalRequests }
}

async function open(page: Page, path: string, exercise = true) {
  await page.goto(root + '#' + path)
  await page.locator(exercise ? '.trainer-session .trainer-panel' : '.trainer-catalog').waitFor()
}

function button(scope: Page | Locator, name: string | RegExp) {
  return scope.getByRole('button', { name, exact: typeof name === 'string' })
}

function byText(scope: Locator, text: string) {
  return scope.filter({ hasText: new RegExp('^' + text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'u') })
}

async function snapshot(page: Page, name: string, target?: Locator) {
  const dir = process.env.TRAINER_SCREENSHOTS_DIR
  if (!dir) return
  await mkdir(dir, { recursive: true })
  if (target) await target.evaluate(el => el.scrollIntoView({ block: 'start' }))
  else await page.evaluate(() => window.scrollTo(0, 0))
  await settleTrainerLayout(page)
  if (target) await target.evaluate(el => el.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: dir + '/' + name + '.png', scale: 'css', animations: 'disabled' })
}

async function storageSnapshot(page: Page) {
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])))
}

async function assertBankRevision(page: Page, format: string, ...sources: string[]) {
  const snapshot = await storageSnapshot(page)
  const key = Object.keys(snapshot).find(key => key.includes('trainer-draft:v1:' + format + ':'))!
  const hash = createHash('sha256')
  for (const file of sources) hash.update(await readFile(new URL('../../src/data/trainers/' + file + '.ts', import.meta.url)))
  assert.equal(JSON.parse(snapshot[key]!).revision, hash.digest('hex').slice(0, 20))
}

async function reloadDraft(page: Page) {
  const panel = page.locator('.trainer-session .trainer-panel')
  const before = await storageSnapshot(page)
  const visibleState = () => panel.locator('.trainer-option, .trainer-feedback, .trainer-action, .order-answer-card')
    .evaluateAll(nodes => nodes.map(node => [node.textContent, node.getAttribute('aria-pressed'), node.matches(':disabled')]))
  const content = await visibleState()
  await page.reload()
  await panel.waitFor()
  assert.deepEqual(await visibleState(), content)
  assert.deepEqual(await storageSnapshot(page), before)
}

async function assertIsolation(page: Page, before: Record<string, string | null>, ownKey?: string) {
  const after = await storageSnapshot(page)
  const independent = (entries: Record<string, string | null>) => Object.fromEntries(
    Object.entries(entries).filter(([key]) => key !== ownKey),
  )
  assert.deepEqual(independent(after), independent(before))
}

async function assertFocused(target: Locator) {
  await target.evaluate(async el => {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    if (document.activeElement !== el) throw Error('Expected focus on ' + el.textContent?.trim() + '; got ' + document.activeElement?.textContent?.trim().slice(0, 120))
  })
}

async function results(page: Page, expected: Record<string, string | number>, mistakes = 1) {
  const title = page.getByRole('heading', { name: 'Тренировка завершена', exact: true })
  await title.waitFor()
  await assertFocused(title)
  const measured = await page.locator('.trainer-result-metrics > div').evaluateAll(nodes =>
    Object.fromEntries(nodes.map(el => [el.querySelector('dt')!.textContent, el.querySelector('dd')!.textContent])),
  )
  assert.deepEqual(measured, Object.fromEntries(Object.entries(expected).map(([key, value]) => [key, String(value)])))
  const primary = page.locator('.trainer-results button[data-variant=primary]')
  assert.equal((await primary.innerText()).trim(), mistakes ? 'Разобрать ошибки · ' + mistakes : 'Новая тренировка')
  if (!mistakes) {
    assert.equal(await button(page, /Разобрать ошибки/).count(), 0)
    await page.locator('.trainer-perfect').waitFor()
  }
}

async function verifyProgress(page: Page, name: string, value: number, max: number) {
  const progress = page.getByRole('progressbar', { name, exact: true })
  assert.equal(await progress.getAttribute('aria-valuenow'), String(value))
  assert.equal(await progress.getAttribute('aria-valuemax'), String(max))
}

async function assertNoAnswerLeak(page: Page) {
  assert.equal(await page.locator('.trainer-option:is(.is-correct,.is-missed,.is-incorrect,.is-wrong), .trainer-feedback').count(), 0)
  assert.equal(await page.locator('.trainer-panel input:not([type=hidden]), .trainer-panel textarea').count(), 0)
}

async function finishAndRestart(page: Page, prompt: Locator) {
  await button(page, 'Новая тренировка').press('Enter')
  await prompt.waitFor()
  await assertFocused(prompt)
  const progress = page.getByRole('progressbar')
  assert.match(await progress.getAttribute('aria-valuenow') ?? '', /^[01]$/)
  const back = page.getByRole('link', { name: 'К тренажёрам', exact: true })
  await back.click()
  await page.waitForURL('**/#/trainers')
  await page.locator('.trainer-catalog').waitFor()
}

function selectedCopy(page: Page | Locator, selector: string, text: string) {
  return byText(page.locator(selector), text).locator('..').locator('..')
}

test('trainer catalog preserves query, multiple sections, scroll, and only links registered exercises', async t => {
  const { context, page, errors } = await setup()
  t.after(() => context.close())
  await snapshot(page, 'catalog-390')
  if (process.env.TRAINER_SCREENSHOTS_DIR) {
    const desktop = await setup('/trainers', 1440, 960)
    t.after(() => desktop.context.close())
    await snapshot(desktop.page, 'catalog-1440')
  }
  await page.setViewportSize({ width: 390, height: 670 })
  const search = page.getByRole('textbox', { name: 'Поиск по темам', exact: true })
  assert.equal(await page.locator('.trainer-standalone-card').count(), 5)
  assert.equal(await page.locator('.trainer-topic-card').count(), 15)
  await search.fill('  ЕИМАI  ')
  await page.getByText('По запросу ничего не найдено.').waitFor()
  await search.fill('ΕΙΜΑΙ')
  assert.equal(await page.locator('.trainer-topic-card').count(), 1)
  await button(page, /Глагол είμαι/).press('Space')
  assert.equal(await page.locator('.trainer-topic-links a').count(), 3)
  await button(page, 'Очистить поиск').click()
  await assertFocused(search)
  await search.fill('найди все правильные')
  assert.equal(await page.locator('.trainer-topic-card').count(), 4)
  const numbers = button(page, /Числа 0–200/)
  await numbers.click()
  const eimai = button(page, /Глагол είμαι/)
  assert.equal(await eimai.getAttribute('aria-expanded'), 'true')
  assert.equal(await numbers.getAttribute('aria-expanded'), 'true')
  const launch = page.getByRole('link', { name: 'Расставь по порядку' })
  await launch.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const top = await page.evaluate(() => scrollY)
  assert.ok(top > 400)
  await launch.click()
  await page.getByRole('heading', { name: 'Расставь по порядку', exact: true }).waitFor()
  await page.getByRole('link', { name: 'К тренажёрам', exact: true }).click()
  await page.waitForFunction(scroll => Math.abs(scrollY - scroll) <= 3, top)
  assert.equal(await search.inputValue(), 'найди все правильные')
  assert.equal(await numbers.getAttribute('aria-expanded'), 'true')
  assert.equal(await eimai.getAttribute('aria-expanded'), 'true')
  await button(page, 'Очистить поиск').click()
  await page.setViewportSize({ width: 320, height: 570 })
  for (const topic of trainerTopics) {
    const card = page.locator('.trainer-topic-card').filter({ has: page.getByRole('heading', { name: topic.title, exact: true }) })
    const trigger = card.locator('.ui-collapsible-trigger')
    if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.press('Enter')
    const expected = topic.availableExercises.map(kind => '#/trainers/' + topic.id + (kind === 'match-pairs' ? '' : '/' + kind))
    const links = await card.getByRole('link').evaluateAll(nodes => nodes.map(node => new URL((node as HTMLAnchorElement).href).hash))
    assert.deepEqual(links, expected)
    for (const href of links) {
      await open(page, href.slice(1))
      await page.getByRole('progressbar').waitFor()
      await assertGeometry(page)
    }
    await open(page, '/trainers', false)
  }
  for (const [path, title] of [
    ['/trainers/unknown-topic', 'Тема не найдена'],
    ['/trainers/verb-eimai/order-items', 'Упражнение недоступно'],
    ['/trainers/object-pronouns/multi-select', 'Упражнение недоступно'],
    ['/trainers/unknown-topic/fill-gaps', 'Тема не найдена'],
  ]) {
    await open(page, path)
    await page.getByRole('heading', { name: title, exact: true }).waitFor()
    assert.equal(await page.getByRole('progressbar').count(), 0)
  }
  assert.deepEqual(errors, [])
})

const pairsForTheme = trainerPairSets['directions-and-movement'].pairs
const pairsForDictionary = adaptWordsToTrainerPairs(words)

// Document coordinates separate layout shifts from scrolling a focused option into view.
async function documentGeometry(page: Page, selector: string) {
  return page.locator(selector).evaluateAll(nodes =>
    nodes.map(el => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return [x + scrollX, y + scrollY, width, height]
    }))
}

const matchGeometry = (page: Page) => documentGeometry(page, '.match-column, .match-option, .match-option-label')

async function matchPair(page: Page, dictionary: boolean, tryWrong: boolean, fromRight = false, themePairs = pairsForTheme, measure = tryWrong) {
  const available = page.locator('.match-column').first().locator('.match-option:not(:disabled) .match-option-label')
  const prompt = (await available.first().textContent())!
  const right = page.locator('.match-column').last().locator('.match-option:not(:disabled) .match-option-label')
  const choices = await right.allTextContents()
  const matching = (dictionary ? pairsForDictionary : themePairs).filter(pair => pair.prompt === prompt && choices.includes(pair.answer))
  assert.equal(matching.length, 1, prompt + ' / ' + choices.join(', '))
  const answer = matching[0]!.answer
  const promptButton = available.first().locator('..')
  const answerButton = byText(right, answer).locator('..')
  const geometry = measure ? await matchGeometry(page) : null
  if (tryWrong) {
    await promptButton.press('Space')
    assert.deepEqual(await matchGeometry(page), geometry, 'selecting the left half moved the board')
    assert.equal(await promptButton.getAttribute('aria-pressed'), 'true')
    await assertNoAnswerLeak(page)
    await byText(right, choices.find(choice => choice !== answer)!).locator('..').click()
    await page.getByText('Эти элементы не образуют пару. Попробуйте ещё раз.').waitFor()
    const errors = page.locator('.match-option.is-error')
    assert.equal(await errors.count(), 2)
    assert.deepEqual(await matchGeometry(page), geometry, 'error markers moved the board')
    await errors.first().waitFor({ state: 'detached' })
    assert.deepEqual(await matchGeometry(page), geometry, 'clearing error markers moved the board')
  }
  if (fromRight) {
    await answerButton.click()
    if (measure) assert.deepEqual(await matchGeometry(page), geometry, 'selecting the right half moved the board')
    await promptButton.click()
  } else {
    await promptButton.click()
    await answerButton.click()
  }
  if (measure) {
    await assertMatchLine(page)
    assert.deepEqual(await matchGeometry(page), geometry, 'connecting a pair moved the board')
  }
}

async function assertMatchLine(page: Page) {
  await page.waitForFunction(() => {
    const line = document.querySelector<SVGLineElement>('.match-connector')
    const left = document.querySelector('.match-column:first-of-type .is-matched')?.getBoundingClientRect()
    const right = [...document.querySelectorAll('.match-column')].at(-1)?.querySelector('.is-matched')?.getBoundingClientRect()
    const matrix = line?.getScreenCTM()
    if (!line || !matrix || !left || !right) return false
    const start = new DOMPoint(line.x1.baseVal.value, line.y1.baseVal.value).matrixTransform(matrix)
    const end = new DOMPoint(line.x2.baseVal.value, line.y2.baseVal.value).matrixTransform(matrix)
    return Math.abs(start.x - left.right) < 1 && Math.abs(start.y - left.top - left.height / 2) < 1
      && Math.abs(end.x - right.left) < 1 && Math.abs(end.y - right.top - right.height / 2) < 1
  })
}

for (const kind of ['t1', 't5'] as const) {
  test(kind.toUpperCase() + ' completes five matching rounds with errors, connections, focus and isolated history', async t => {
    const { context, page, before, errors, externalRequests } = await setup(routes[kind])
    t.after(() => context.close())
    const dictionary = kind === 't5'
    if (!dictionary) await assertBankRevision(page, 't1', 'pairSets', 'topicRegistry')
    if (dictionary) assert.deepEqual(JSON.parse((await storageSnapshot(page))[VOCABULARY_MATCH_HISTORY_KEY]!).completedIds, [])
    let totalPairs = 0
    const initialPrompt = page.locator('.match-column').first().locator('.match-option:not(:disabled)').first()
    for (let round = 1; round <= 5; round += 1) {
      const pairs = await page.locator('.match-column').first().locator('.match-option').count()
      assert.equal(await page.locator('.match-board .trainer-option:not(button)').count(), 0)
      totalPairs += pairs
      await verifyProgress(page, 'Найдено пар: 0 из ' + pairs, 0, pairs)
      for (let index = 0; index < pairs; index += 1) {
        await matchPair(page, dictionary, round === 1 && index === 0, index % 2 === 1)
        if (round === 1 && index === 0) {
          await assertFocused(initialPrompt)
          await page.setViewportSize({ width: 320, height: 610 })
          await settleTrainerLayout(page)
          await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
          await page.waitForFunction(() => getComputedStyle(document.querySelector('.match-option-label')!).fontSize === '32px')
          await assertTrainerViewport(page, false, kind + ' narrow columns at 200%')
          await assertMatchLine(page)
          const narrow = await matchGeometry(page)
          const next = page.locator('.match-column').last().locator('.match-option:not(:disabled)').first()
          await next.press('Space')
          assert.deepEqual(await matchGeometry(page), narrow, 'selecting at 200% moved the board')
          const badLabels = await page.locator('.match-option').evaluateAll(options => options.filter(option => {
            const label = option.querySelector('.match-option-label')!
            const text = label.getBoundingClientRect()
            const icon = option.querySelector('svg')?.getBoundingClientRect()
            return getComputedStyle(label).fontSize !== '32px'
              || text.width < option.getBoundingClientRect().width - 10
              || label.scrollWidth > label.clientWidth
              || (icon && icon.top < text.bottom)
          }).map(option => option.textContent))
          assert.deepEqual(badLabels, [], 'narrow labels must keep both 4px insets and clear the icons')
          if (dictionary) await snapshot(page, 't5-pairs-320-200', page.locator('.match-board'))
          await page.evaluate(() => { document.documentElement.style.fontSize = '' })
          await settleTrainerLayout(page)
          await page.setViewportSize({ width: 390, height: 844 })
          const selected = await next.innerText()
          await reloadDraft(page)
          assert.equal(await page.locator('.match-option[aria-pressed=true]').innerText(), selected)
          await assertMatchLine(page)
        }
        await verifyProgress(page, 'Найдено пар: ' + (index + 1) + ' из ' + pairs, index + 1, pairs)
        if (dictionary) assert.deepEqual(JSON.parse((await storageSnapshot(page))[VOCABULARY_MATCH_HISTORY_KEY]!).completedIds, [])
        if (round === 1 && index === 1 && !dictionary) await snapshot(page, 't1-pairs-390', page.locator('.match-exercise'))
      }
      const next = button(page, round === 5 ? 'Показать результат' : 'Следующий раунд')
      await assertFocused(next)
      await next.press('Enter')
    }
    await results(page, { 'Пары без ошибок': (totalPairs - 2) + ' из ' + totalPairs, 'Ошибочные попытки': 1, 'Завершённые раунды': '5 из 5' })
    await page.getByText('Одна ошибочная попытка затрагивает обе пары, из которых были выбраны элементы.', { exact: true }).waitFor()
    await snapshot(page, dictionary ? 't5-results-390' : 'results-390')
    if (dictionary) assert.equal(JSON.parse((await storageSnapshot(page))[VOCABULARY_MATCH_HISTORY_KEY]!).completedIds.length, totalPairs)
    assert.ok(!Object.keys(await storageSnapshot(page)).some(key => key.includes('trainer-draft:')))
    await assertIsolation(page, before, dictionary ? VOCABULARY_MATCH_HISTORY_KEY : undefined)
    const completed = await storageSnapshot(page)
    await button(page, 'Разобрать ошибки · 1').click()
    await page.locator('.review-pairs').waitFor()
    assert.equal(await page.locator('.review-pairs li').count(), 2)
    assert.equal(await page.locator('.match-board').count(), 0)
    await button(page, 'Повторить задания').click()
    await initialPrompt.waitFor()
    if (dictionary) await reloadDraft(page)
    assert.equal(await page.locator('.match-option.is-matched').count(), 0)
    const size = await page.locator('.match-column').first().locator('.match-option').count()
    await page.setViewportSize({ width: 1440, height: 900 })
    await settleTrainerLayout(page)
    await matchPair(page, dictionary, false, true, pairsForTheme, true)
    for (let i = 1; i < size; i++) await matchPair(page, dictionary, false)
    await button(page, 'Показать результат').click()
    await page.getByRole('heading', { name: 'Все ошибки исправлены!' }).waitFor()
    assert.deepEqual(await storageSnapshot(page), completed)
    await finishAndRestart(page, initialPrompt)
    assert.deepEqual(errors, [])
    assert.deepEqual(externalRequests, [])
  })
}

const checkLabel = 'Проверить'
const nextQuestion = /^(Следующее задание|Следующий раунд|Показать результат)$/
const allAnswerStatuses = '.trainer-option:is(.is-correct,.is-missed,.is-incorrect,.is-wrong)'

function multiQuestions(initial = seed) {
  const random = randomSource(initial)
  const generated = generateMultiSelectQuestions('numbers', random)
  return createMultiSelectSession('numbers', trainerMultiSelectQuestions, random, undefined, generated)
    .rounds.flatMap(round => round.questions.map(item => item.question))
}

test('T2 completes a session, distinguishes missed and incorrectly selected choices, and retains result metrics', async t => {
  const { context, page, before, errors } = await setup(routes.t2)
  t.after(() => context.close())
  const questions = multiQuestions()
  const heading = page.locator('#multi-select-prompt')
  const check = button(page, checkLabel)
  let missedCount = 0
  for (const [index, question] of questions.entries()) {
    assert.equal(await heading.textContent(), question.prompt)
    const correct = question.options.filter(item => item.correct)
    const wrong = question.options.find(item => !item.correct)!
    assert.ok(await check.isDisabled())
    if (index === 0) {
      const correctButton = selectedCopy(page, '.option-text', correct[0]!.text)
      await correctButton.press('Space')
      assert.equal(await correctButton.getAttribute('aria-pressed'), 'true')
      assert.ok(await correctButton.evaluate(el => {
        const style = getComputedStyle(el)
        return el.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2
      }))
      await correctButton.press('Space')
      assert.equal(await correctButton.getAttribute('aria-pressed'), 'false')
      await correctButton.press('Space')
      const wrongButton = selectedCopy(page, '.option-text', wrong.text)
      await wrongButton.press('Enter')
      assert.equal(await wrongButton.getAttribute('aria-pressed'), 'true')
      missedCount = correct.length - 1
      await assertGeometry(page)
    } else {
      for (const option of correct) await selectedCopy(page, '.option-text', option.text).click()
    }
    await assertNoAnswerLeak(page)
    await verifyProgress(page, 'Задание ' + (index + 1) + ' из 10', index + 1, 10)
    const options = '.option-list, .option-button, .option-text'
    const selected = await documentGeometry(page, options)
    await check.evaluate(el => { (el as HTMLElement).click(); (el as HTMLElement).click() })
    await assertFocused(page.locator('.trainer-feedback h3'))
    assert.deepEqual(await documentGeometry(page, options), selected, 'checking T2 moved choices or labels')
    assert.equal(await page.locator('.option-button:disabled').count(), question.options.length)
    assert.equal(await page.locator('.option-button.is-missed').count(), index === 0 ? missedCount : 0)
    assert.equal(await page.locator('.option-button.is-incorrect').count(), index === 0 ? 1 : 0)
    assert.equal(await page.locator('.option-button.is-correct').count(), index === 0 ? 1 : correct.length)
    await page.locator('.trainer-feedback').getByText(question.explanation, { exact: true }).waitFor()
    if (index === 0) {
      await snapshot(page, 't2-feedback-390', page.locator('.option-list'))
      await page.keyboard.press('Tab')
      await assertFocused(button(page, nextQuestion))
      await page.keyboard.press('Shift+Tab')
      const focusedNext = await button(page, nextQuestion).evaluate(el => el === document.activeElement)
      assert.equal(focusedNext, false)
    }
    if (index === 0) {
      await button(page, nextQuestion).evaluate(el => { (el as HTMLElement).click(); (el as HTMLElement).click() })
      await verifyProgress(page, 'Задание 2 из 10', 2, 10)
    } else await button(page, nextQuestion).press('Enter')
    if (index < questions.length - 1) await assertFocused(heading)
  }
  await results(page, { 'Правильных заданий': '9 из 10',
    'Пропущено правильных вариантов': missedCount, 'Выбрано неправильных вариантов': 1, 'Завершено раундов': '5 из 5' })
  await assertIsolation(page, before, trainerHistories.t2)
  assert.ok((await storageSnapshot(page))[trainerHistories.t2])
  await finishAndRestart(page, heading)
  assert.deepEqual(errors, [])
})

async function gapQuestion(page: Page, topic = 'object-pronouns') {
  const hint = await page.locator('.fill-gap-hint').textContent()
  const pieces = await page.locator('.sentence-line > span:not(.sentence-gap)').allTextContents()
  const question = trainerFillGapQuestions.find(item =>
    item.topicId === topic && item.hint === hint
    && item.sentenceBefore === pieces[0] && item.sentenceAfter === pieces[1])
  assert.ok(question, hint + ' / ' + pieces.join('…'))
  return question
}

test('T3 completes a session, preserves sentence boundaries and the Russian hint, and shows the original correction', async t => {
  const { context, page, before, errors } = await setup(routes.t3)
  t.after(() => context.close())
  const sentence = page.locator('.sentence-line')
  const prompt = page.locator('#fill-gap-instruction')
  for (let index = 0; index < 10; index += 1) {
    const question = await gapQuestion(page)
    const correct = question.options.find(option => option.id === question.correctOptionId)!
    const wrong = question.options.find(option => option.id !== question.correctOptionId)!
    if (index === 0) {
      await selectedCopy(page, '.gap-option [lang=el]', correct.text).click()
      assert.equal(await sentence.textContent(), completeFillGapSentence(question))
      await reloadDraft(page)
      assert.equal(await page.locator('.gap-option[aria-pressed=true]').count(), 1)
    }
    const option = index === 0 ? wrong : correct
    await selectedCopy(page, '.gap-option [lang=el]', option.text).click()
    assert.equal(await sentence.textContent(), question.sentenceBefore + option.text + question.sentenceAfter)
    await assertNoAnswerLeak(page)
    if (index === 0) await snapshot(page, 't3-selected-390', prompt)
    await button(page, checkLabel).click()
    await assertFocused(page.locator('.trainer-feedback h3'))
    assert.equal(await page.locator('.gap-option.is-correct [lang=el]').textContent(), correct.text)
    await page.getByText(question.hint, { exact: true }).waitFor()
    if (index === 0) {
      assert.equal(await page.locator('.correct-sentence strong').textContent(), completeFillGapSentence(question))
      await snapshot(page, 't3-feedback-390', page.locator('.trainer-feedback'))
    }
    await button(page, nextQuestion).click()
  }
  await results(page, { 'Правильных ответов': '9 из 10', 'Завершено раундов': '5 из 5' })
  await assertIsolation(page, before, trainerHistories.t3)
  const completed = await storageSnapshot(page)
  await captureMistakes(page, 'result')
  await button(page, 'Разобрать ошибки · 1').press('Enter')
  const review = page.getByRole('heading', { name: 'Разбор ошибок', exact: true })
  await review.waitFor()
  await assertFocused(review)
  const original = await gapQuestion(page)
  assert.equal(await page.locator('.correct-sentence strong').textContent(), completeFillGapSentence(original))
  const previous = await page.locator('.gap-option.is-incorrect [lang=el]').textContent()
  const wrong = original.options.find(o => o.id !== original.correctOptionId)!
  assert.equal(previous, wrong.text)
  await captureMistakes(page, 'review')
  await reloadDraft(page)
  await button(page, 'Повторить задания').press('Enter')
  await verifyProgress(page, 'Задание 1 из 1', 1, 1)
  await assertFocused(prompt)
  await assertNoAnswerLeak(page)
  assert.equal((await gapQuestion(page)).id, original.id)
  await selectedCopy(page, '.gap-option [lang=el]', wrong.text).click()
  await reloadDraft(page)
  await button(page, checkLabel).click()
  await button(page, 'Показать результат').click()
  await page.getByRole('heading', { name: 'Работа над ошибками', exact: true }).waitFor()
  assert.deepEqual(await page.locator('.trainer-result-metrics dd').allTextContents(), ['0 из 1', '9 из 10', '1'])
  await button(page, 'Повторить оставшиеся').press('Enter')
  await verifyProgress(page, 'Задание 1 из 1', 1, 1)
  await assertNoAnswerLeak(page)
  assert.equal(await page.locator('.gap-option[aria-pressed=true]').count(), 0)
  const answer = original.options.find(o => o.id === original.correctOptionId)!
  await selectedCopy(page, '.gap-option [lang=el]', answer.text).click()
  await button(page, checkLabel).click()
  await reloadDraft(page)
  await button(page, 'Показать результат').click()
  const success = page.getByRole('heading', { name: 'Все ошибки исправлены!' })
  await success.waitFor()
  await assertFocused(success)
  assert.deepEqual(await page.locator('.trainer-result-metrics dd').allTextContents(), ['1 из 1', '9 из 10'])
  assert.equal(await button(page, /Повторить оставшиеся/).count(), 0)
  await captureMistakes(page, 'corrected')
  assert.deepEqual(await storageSnapshot(page), completed)
  await finishAndRestart(page, prompt)
  assert.deepEqual(errors, [])
})

async function orderQuestion(page: Page): Promise<OrderItemsQuestion> {
  const instruction = (await page.locator('#order-items-instruction').textContent())!
  const labels = await page.locator('.order-option-text').allTextContents()
  const original = orderItemsQuestions.find(item => item.instruction === instruction
    && item.items.every(card => labels.includes(card.greek)))
  if (original) return original
  const prices = instruction.includes('цены') || instruction.includes('дешёв')
  const templateId = prices ? 'prices' : instruction.includes('от большего') ? 'descending' : 'ascending'
  const source = prices ? VERIFIED_ORDER_PRICES : VERIFIED_COUNTING_NUMBERS
  const items = labels.map((greek, index): OrderItemsItem => {
    const entry = source.find(item => item.greek === greek)
    assert.ok(entry, instruction + ' ' + greek)
    return { id: String(index), greek, value: entry.value, kind: prices ? 'price' : 'number' }
  })
  const question: OrderItemsQuestion = { id: '', instruction, templateId,
    direction: templateId === 'descending' ? 'descending' : 'ascending', items, explanation: '' }
  return { ...question, explanation: buildOrderItemsExplanation(question) }
}

function expectedOrder(question: OrderItemsQuestion) {
  return [...question.items].sort((a, b) => question.direction === 'ascending' ? a.value - b.value : b.value - a.value)
}

const orderOption = (page: Page, text: string) => byText(page.locator('.order-option-text'), text).locator('..')

test('T4 completes a session with 44 px controls, removal focus, reset, no numeric hint, and the original correction', async t => {
  const { context, page, before, errors } = await setup(routes.t4, 320)
  t.after(() => context.close())
  const check = button(page, checkLabel)
  const reset = button(page, 'Сбросить')
  await assertBankRevision(page, 't4', 'orderItemsQuestions', 'orderItemsContent', 'generation/verifiedContent')
  const heading = page.locator('#order-items-instruction')
  const choices = () => documentGeometry(page, '.order-available-area, .order-available-cards, .order-choice-card')
  for (let index = 0; index < 10; index += 1) {
    const question = await orderQuestion(page)
    const correctOrder = expectedOrder(question)
    assert.equal(await heading.textContent(), question.instruction)
    assert.ok(await check.isDisabled())
    const initial = await choices()
    assert.equal(initial.length, 6)
    if (index === 0) {
      await orderOption(page, correctOrder[0]!.greek).press('Space')
      assert.deepEqual(await choices(), initial, 'selecting moved the available choices')
      const removed = page.locator('.order-answer-card')
      await removed.press('Enter')
      await assertFocused(orderOption(page, correctOrder[0]!.greek))
      assert.deepEqual(await choices(), initial, 'removing moved the available choices')
      assert.equal(await removed.count(), 0)
      await orderOption(page, correctOrder[0]!.greek).click()
      await hitTarget(reset)
      await reset.press('Enter')
      assert.deepEqual(await choices(), initial, 'resetting moved the available choices')
      assert.equal(await removed.count(), 0)
    }
    const chosenOrder = index === 0 ? [...correctOrder].reverse() : correctOrder
    for (const item of chosenOrder) {
      await orderOption(page, item.greek).click()
      assert.deepEqual(await choices(), initial, 'placing ' + item.greek + ' moved the available choices')
    }
    if (index === 0) await reloadDraft(page)
    assert.deepEqual(await page.locator('.order-answer-card .order-card-greek').allTextContents(), chosenOrder.map(item => item.greek))
    assert.equal(await page.locator('.order-card-value').count(), 0)
    assert.doesNotMatch((await page.locator('.order-answer-slots').ariaSnapshot()), /евро|центов|\d{2,}/)
    if (index === 0) {
      await page.setViewportSize({ width: 390, height: 844 })
      await snapshot(page, 't4-sequence-390', page.locator('.order-answer-area'))
    }
    await check.click()
    await assertFocused(page.locator('.trainer-feedback h3'))
    assert.equal(await page.locator('.order-answer-card:disabled').count(), 4)
    if (index === 0) {
      assert.deepEqual(await page.locator('.order-correct-answer [lang=el]').allTextContents(), correctOrder.map(item => item.greek))
    }
    await page.locator('.trainer-feedback').getByText(question.explanation, { exact: true }).waitFor()
    await button(page, nextQuestion).click()
  }
  await results(page, { 'Правильных ответов': '9 из 10', 'Завершено раундов': '5 из 5' })
  await assertIsolation(page, before, trainerHistories.t4)
  assert.ok((await storageSnapshot(page))[trainerHistories.t4])
  await finishAndRestart(page, heading)
  assert.deepEqual(errors, [])
})

async function dialogueFixture(page: Page) {
  await page.locator('.dialogue-transcript .dialogue-greek').first().waitFor()
  const spoken = await page.locator('.dialogue-transcript .dialogue-greek').allTextContents()
  const item = dialogueQuestions.find(q => q.context.map(line => line.greek).join('\n') === spoken.join('\n'))
  assert.ok(item, spoken.join(' '))
  return item
}

test('T6 completes a session, uses the reply speaker, and reveals all translations only after checking', async t => {
  const { context, page, before, errors } = await setup(routes.t6)
  t.after(() => context.close())
  const heading = page.locator('.dialogue-prompt-title')
  for (let index = 0; index < 10; index += 1) {
    const item = await dialogueFixture(page)
    assert.equal((await heading.textContent())?.trim(), 'Продолжи разговор: ' + item.replySpeaker)
    assert.equal(await page.locator('.dialogue-russian, .dialogue-translations').count(), 0)
    const selected = item.options.find(option => (option.id === item.correctOptionId) === (index !== 0))!
    const option = selectedCopy(page, '.dialogue-option-greek', selected.greek)
    await option.click()
    assert.equal(await option.getAttribute('aria-pressed'), 'true')
    await assertNoAnswerLeak(page)
    const during = (await storageSnapshot(page))[DIALOGUE_HISTORY_KEY]
    assert.equal(during ? JSON.parse(during).exactQuestionSignatures.length : 0, index)
    await button(page, checkLabel).evaluate(el => { (el as HTMLElement).click(); (el as HTMLElement).click() })
    await assertFocused(page.locator('.trainer-feedback h3'))
    for (const line of item.context) await page.locator('.dialogue-transcript').getByText(line.translation, { exact: true }).first().waitFor()
    const correct = item.options.find(o => o.id === item.correctOptionId)!
    assert.equal(await page.locator('.dialogue-answer-line .dialogue-greek').textContent(), correct.greek)
    await page.locator('.ui-collapsible-trigger').press('Enter')
    if (index === 0) await reloadDraft(page)
    const breakdown = page.locator('.dialogue-translations li')
    assert.equal(await breakdown.count(), item.options.length)
    for (const option of item.options) {
      const shown = breakdown.filter({ hasText: option.translation })
      assert.ok((await shown.textContent())?.includes(option.explanation))
    }
    const saved = JSON.parse((await storageSnapshot(page))[DIALOGUE_HISTORY_KEY]!)
    assert.equal(saved.exactQuestionSignatures.length, index + 1)
    if (index === 0) await snapshot(page, 't6-feedback-390', page.locator('.dialogue-feedback'))
    await page.locator('.trainer-action').and(button(page, nextQuestion)).press('Enter')
  }
  await results(page, { 'Правильные ответы': '9 из 10', 'Завершено раундов': '5 из 5' })
  await assertIsolation(page, before, DIALOGUE_HISTORY_KEY)
  await finishAndRestart(page, heading)
  assert.deepEqual(errors, [])
})

async function readingFixture(page: Page) {
  await page.locator('.reading-source p').first().waitFor()
  const paragraphs = await page.locator('.reading-source p').allTextContents()
  const text = readingTexts.find(item => item.greek.split(/\n\s*\n/).join('\n') === paragraphs.join('\n'))
  assert.ok(text, paragraphs.join(' '))
  return text
}

test('T7 checks both questions together and records an entire text only after checking', async t => {
  const { context, page, before, errors } = await setup(routes.t7)
  t.after(() => context.close())
  const check = button(page, 'Проверить ответы')
  const heading = page.locator('.reading-title')
  for (let index = 0; index < 5; index += 1) {
    const text = await readingFixture(page)
    const fields = await page.locator('fieldset.reading-question').all()
    const selectedQuestions = []
    assert.equal(fields.length, 2)
    assert.ok(await check.isDisabled())
    assert.equal(await page.locator('.reading-translation, .reading-evidence, .reading-option-feedback').count(), 0)
    await verifyProgress(page, 'Текст ' + (index + 1) + ' из 5', index + 1, 5)
    if (index === 0) await snapshot(page, 't7-text-390', page.locator('.reading-heading'))
    for (const [questionIndex, field] of fields.entries()) {
      const prompt = await field.locator('legend').textContent()
      const question = text.questions.find(item => item.promptRu === prompt)
      assert.ok(question)
      selectedQuestions.push(question)
      const option = question.options.find(o => (o.id === question.correctOptionId) === (index !== 0 || questionIndex !== 0))!
      await selectedCopy(field, '.reading-option-copy', option.textRu).click()
      if (index === 0 && questionIndex === 0) await reloadDraft(page)
      if (questionIndex === 0) assert.ok(await check.isDisabled())
      await assertNoAnswerLeak(page)
      assert.equal(await page.locator('.reading-translation, .reading-evidence, .reading-option-feedback').count(), 0)
    }
    assert.ok(await check.isEnabled())
    const beforeCheck = (await storageSnapshot(page))[READING_HISTORY_KEY]
    assert.equal(beforeCheck ? JSON.parse(beforeCheck).recentTextIds.length : 0, index)
    await check.evaluate(el => { (el as HTMLElement).click(); (el as HTMLElement).click() })
    await assertFocused(page.locator('.reading-feedback h3'))
    await page.locator('.ui-collapsible-trigger').press('Enter')
    if (index === 0) await reloadDraft(page)
    assert.deepEqual(await page.locator('.reading-translation p').allTextContents(), text.translationRu.split(/\n\s*\n/))
    assert.deepEqual(await page.locator('.reading-evidence q').allTextContents(), selectedQuestions.flatMap(q => q.evidenceEl))
    assert.equal(await page.locator('.reading-option-feedback').count(), selectedQuestions.reduce((total, q) => total + q.options.length, 0))
    const history = JSON.parse((await storageSnapshot(page))[READING_HISTORY_KEY]!)
    assert.equal(history.recentTextIds.length, index + 1)
    assert.equal(history.recentQuestionIds.length, (index + 1) * 2)
    if (index === 0) await snapshot(page, 't7-feedback-390', page.locator('.reading-feedback'))
    await page.locator('.trainer-action').and(button(page, index === 4 ? 'Показать результаты' : 'Следующий текст')).press('Enter')
  }
  await results(page, { 'Правильные ответы': '9 из 10', 'Прочитано текстов': 5 })
  await assertIsolation(page, before, READING_HISTORY_KEY)
  const completed = await storageSnapshot(page)
  await button(page, 'Разобрать ошибки · 1').click()
  await page.locator('.reading-feedback').waitFor()
  const passage = await readingFixture(page)
  assert.equal(await page.locator('.reading-question').count(), 1)
  await button(page, 'Повторить задания').click()
  await page.locator('.trainer-back').click()
  await page.getByRole('link', { name: /Продолжить работу над ошибками · 1 из 1.*Прочитай и пойми/ }).click()
  await verifyProgress(page, 'Текст 1 из 1', 1, 1)
  assert.equal((await readingFixture(page)).id, passage.id)
  const prompt = await page.locator('.reading-question legend').textContent()
  const question = passage.questions.find(q => q.promptRu === prompt)!
  const answer = question.options.find(o => o.id === question.correctOptionId)!
  await assertNoAnswerLeak(page)
  await selectedCopy(page, '.reading-option-copy', answer.textRu).click()
  await button(page, 'Проверить ответ').click()
  await button(page, 'Показать результаты').click()
  await page.getByRole('heading', { name: 'Все ошибки исправлены!' }).waitFor()
  assert.deepEqual(await storageSnapshot(page), completed)
  await finishAndRestart(page, heading)
  assert.deepEqual(errors, [])
})

const nextWord = /^(Следующее слово|Следующий раунд|Посмотреть результат)$/

test('T10 checks immediately, preserves the correct phrase and completes with a list of mistakes', async t => {
  const { context, page, before, errors } = await setup(routes.t10)
  t.after(() => context.close())
  const heading = page.locator('#article-gender-word')
  assert.equal((await storageSnapshot(page))[ARTICLE_GENDER_HISTORY_KEY], undefined)
  let missed: (typeof articleGenderNouns)[number] | undefined
  for (let index = 0; index < 20; index += 1) {
    const greek = await heading.textContent()
    const entry = articleGenderNouns.find(entry => entry.greek === greek)!
    assert.ok(entry)
    assert.equal(await page.locator('.article-gender-translation').textContent(), entry.russian)
    await assertNoAnswerLeak(page)
    assert.equal(await button(page, checkLabel).count(), 0)
    const articles = page.locator('.article-gender-option')
    assert.equal(await articles.count(), 3)
    await verifyProgress(page, 'Слово ' + (index + 1) + ' из 20', index + 1, 20)
    const article = index === 0 ? (entry.article === 'ο' ? 'η' : 'ο') : entry.article
    if (index === 0) missed = entry
    await button(page, 'Артикль ' + article).press('Space')
    assert.equal(await page.locator('.article-gender-answer strong').textContent(), entry.article + ' ' + entry.greek)
    assert.equal(await page.locator('.article-gender-option:disabled').count(), 3)
    assert.equal(await page.locator('.article-gender-option.is-wrong').count(), index === 0 ? 1 : 0)
    assert.ok((await storageSnapshot(page))[ARTICLE_GENDER_HISTORY_KEY])
    const advance = button(page, nextWord)
    await assertFocused(advance)
    if (index === 0) {
      await snapshot(page, 't10-feedback-390', page.locator('.article-gender-prompt'))
      await reloadDraft(page)
    }
    assert.equal(JSON.parse((await storageSnapshot(page))[ARTICLE_GENDER_HISTORY_KEY]!).sessionCount, 1)
    await advance.press('Enter')
  }
  await results(page, { 'Правильные ответы': '19 из 20' })
  assert.equal(await page.locator('.article-gender-mistakes li').count(), 1)
  assert.equal(await page.locator('.article-gender-mistake-word').textContent(), missed!.article + ' ' + missed!.greek)
  await snapshot(page, 't10-results-390', page.locator('.trainer-results'))
  await assertIsolation(page, before, ARTICLE_GENDER_HISTORY_KEY)
  const completed = await storageSnapshot(page)
  await button(page, 'Разобрать ошибки · 1').click()
  await button(page, 'Повторить задания').click()
  await verifyProgress(page, 'Слово 1 из 1', 1, 1)
  await assertNoAnswerLeak(page)
  await button(page, 'Артикль ' + missed!.article).press('Space')
  await button(page, 'Посмотреть результат').click()
  await page.getByRole('heading', { name: 'Все ошибки исправлены!' }).waitFor()
  assert.deepEqual(await storageSnapshot(page), completed)
  await finishAndRestart(page, heading)
  assert.deepEqual(errors, [])
})

async function captureMistakes(page: Page, name: string) {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 })
    await settleTrainerLayout(page)
    await assertGeometry(page)
    await snapshot(page, 'ux3-' + name + '-' + width)
  }
  await page.setViewportSize({ width: 390, height: 844 })
}

async function hitTarget(control: Locator) {
  const bounds = await control.boundingBox()
  assert.ok(bounds && bounds.width >= 44 && bounds.height >= 44, JSON.stringify(bounds))
}

async function assertGeometry(page: Page) {
  const failures = await page.locator('.trainer-page').evaluate(area => {
    const issues: string[] = []
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('page scrolls horizontally')
    const visible = (el: Element) => getComputedStyle(el).visibility === 'visible'
      && !el.closest('.visually-hidden, [aria-hidden=true]') && el.getClientRects().length > 0
    const controls = area.querySelectorAll('button, a[data-slot=button], input')
    for (const el of controls) {
      if (!visible(el)) continue
      const box = el.getBoundingClientRect()
      if (box.width < 43.9 || box.height < 43.9) issues.push('small target ' + el.textContent?.trim().slice(0, 60))
      if (box.left < -1 || box.right > innerWidth + 1) issues.push('offscreen control ' + el.textContent?.slice(0, 60))
    }
    const nodes = document.createTreeWalker(area, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    while (nodes.nextNode()) {
      const node = nodes.currentNode
      const el = node.parentElement!
      if (!node.textContent?.trim() || el.matches('style, script') || !visible(el)) continue
      range.selectNodeContents(node)
      const boundary = el.closest('button, a, p, h1, h2, h3, h4, li, legend, dd, dt') ?? area
      const box = boundary.getBoundingClientRect()
      for (const rect of range.getClientRects()) {
        if (rect.left < Math.max(-1, box.left - 2) || rect.right > Math.min(innerWidth + 1, box.right + 2)) {
          issues.push('text outside its container: ' + node.textContent.slice(0, 85))
          break
        }
      }
    }
    return issues
  })
  assert.deepEqual(failures, [], new URL(page.url()).hash + ' ' + JSON.stringify(page.viewportSize()))
}

async function assertContrast(page: Page) {
  const failures = await page.locator('.trainer-page').evaluate(area => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const pixel = (color: string) => {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      return [...ctx.getImageData(0, 0, 1, 1).data]
    }
    const luminance = (rgb: number[]) => rgb.slice(0, 3).reduce((sum, channel, index) => {
      const s = channel / 255
      return sum + (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][index]!
    }, 0)
    const failures: string[] = []
    const nodes = document.createTreeWalker(area, NodeFilter.SHOW_TEXT)
    while (nodes.nextNode()) {
      const el = nodes.currentNode.parentElement!
      if (!nodes.currentNode.textContent?.trim() || !el.getClientRects().length || el.closest('.visually-hidden, [aria-hidden=true], style, script')) continue
      if (el.closest('button:disabled:not(.trainer-option)')) continue
      const style = getComputedStyle(el)
      if (style.visibility !== 'visible') continue
      const text = luminance(pixel(style.color))
      const layers = []
      for (let layer: Element | null = el; layer; layer = layer.parentElement) {
        const color = pixel(getComputedStyle(layer).backgroundColor)
        if (!color[3]) continue
        layers.push(color)
        if (color[3] === 255) break
      }
      const bg = luminance(layers.reverse().reduce((back, front) => back.map((channel, i) => {
        const alpha = front[3]! / 255
        return channel * (1 - alpha) + front[i]! * alpha
      }), [255, 255, 255]))
      const ratio = (Math.max(text, bg) + .05) / (Math.min(text, bg) + .05)
      if (ratio < 4.5) failures.push(ratio.toFixed(2) + ' ' + nodes.currentNode.textContent.slice(0, 68))
    }
    return failures
  })
  assert.deepEqual(failures, [], new URL(page.url()).hash)
}

async function matrix(page: Page) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 500 ? 570 : 780 })
    for (const text of [100, 200]) {
      await page.evaluate(size => { document.documentElement.style.fontSize = size + '%' }, text)
      await settleTrainerLayout(page)
      if (await page.locator('.match-board').count()) {
        await assertTrainerViewport(page, false, JSON.stringify({ width, text, path: page.url() }))
      }
      await assertGeometry(page)
      await assertContrast(page)
      if (await page.locator('.trainer-active .trainer-action').count()) {
        await assertTrainerViewport(page, true, JSON.stringify({ width, text, path: page.url() }))
        continue
      }
      const action = page.locator('.trainer-panel button:enabled, .trainer-catalog a[data-slot=button]').last()
      if (await action.count() && await page.locator('.app-mobile-nav').isVisible()) {
        await action.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await settleTrainerLayout(page)
        const bounds = await action.boundingBox()
        const navigation = await page.locator('.app-mobile-nav').boundingBox()
        assert.ok(bounds && navigation && bounds.y >= 0 && bounds.y + bounds.height <= navigation.y + 1,
          JSON.stringify({ width, text, bounds, navigation, path: page.url() }))
      }
    }
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = '100%' })
  await page.setViewportSize({ width: 390, height: 844 })
}

test('catalog and complex states of all eight trainers fit eight widths at 100% and 200% with computed contrast', async t => {
  const catalog = await setup()
  t.after(() => catalog.context.close())
  for (const title of [/Личные местоимения в родительном падеже/, /Числа 0–200/]) await button(catalog.page, title).click()
  await matrix(catalog.page)

  for (const kind of Object.keys(routes) as (keyof typeof routes)[]) {
    const { context, page, errors } = await setup(routes[kind])
    try {
      if (kind === 't1' || kind === 't5') {
        await matchPair(page, kind === 't5', false)
        await matrix(page)
        await assertMatchLine(page)
        continue
      }
      if (kind === 't2') {
        await page.locator('.option-button').nth(0).click()
        await page.locator('.option-button').nth(1).click()
        await matrix(page)
        await button(page, checkLabel).click()
      }
      if (kind === 't3') {
        const question = await gapQuestion(page)
        const wrong = question.options.find(o => o.id !== question.correctOptionId)!
        await selectedCopy(page, '.gap-option [lang=el]', wrong.text).click()
        await matrix(page)
        await button(page, checkLabel).click()
      }
      if (kind === 't4') {
        const question = await orderQuestion(page)
        for (const item of expectedOrder(question).reverse()) await orderOption(page, item.greek).click()
        await matrix(page)
        await button(page, checkLabel).click()
      }
      if (kind === 't6') {
        for (let waiting = 0; waiting < 10; waiting += 1) {
          const question = await dialogueFixture(page)
          await page.locator('.dialogue-option').first().click()
          await button(page, checkLabel).click()
          if (question.context.map(line => line.greek).join(' ').length >= 140 || waiting === 9) break
          await page.locator('.trainer-action').and(button(page, nextQuestion)).click()
        }
      }
      if (kind === 't7') {
        await matrix(page)
        for (const group of await page.locator('.reading-question').all()) await group.getByRole('button').first().click()
        await button(page, 'Проверить ответы').click()
        await page.setViewportSize({ width: 320, height: 650 })
        await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
        await page.locator('.ui-collapsible-trigger').press('Enter')
        await snapshot(page, 't7-text-200-320', page.locator('.reading-translation'))
      }
      if (kind === 't10') {
        for (let index = 0; index < 20; index += 1) {
          const greek = await page.locator('#article-gender-word').textContent()
          const noun = articleGenderNouns.find(entry => entry.greek === greek)!
          const wrong = noun.article === 'ο' ? 'η' : 'ο'
          await button(page, 'Артикль ' + wrong).click()
          if (index === 0) await matrix(page)
          await button(page, nextWord).click()
        }
        assert.equal(await page.locator('.article-gender-mistakes li').count(), 20)
      }
      await matrix(page)
      assert.deepEqual(errors, [], kind)
    } finally { await context.close() }
  }
})

test('P81/W35 and P84/W39 complete T1 and T3 sessions on every added or expanded topic', async t => {
  const { context, page, before, errors } = await setup()
  t.after(() => context.close())
  for (const id of ['basic-prepositions', 'time-frequency-and-reason', 'noun-genitive', 'present-tense-actions', 'days-and-parts-of-day', 'object-pronouns']) {
    const pool = trainerPairSets[id]!.pairs
    const required = id === 'time-frequency-and-reason'
      ? ['Πηγαίνετε ποτέ στην Κρήτη;', 'Τρως ποτέ χταπόδι;', 'Πρώτα πηγαίνω ευθεία, έπειτα στρίβω αριστερά.']
      : []
    const firstNew = pool.find(pair => pair.id.includes('-p84-'))
    if (firstNew) required.push(firstNew.answer)
    const sessionSeed = Array.from({ length: 600 }, (_, index) => index + 1).find(value => {
      const session = createTrainerSession(id, pool, randomSource(value))
      const answers = new Set(session.rounds.flatMap(round => round.pairs.map(({ answer }) => answer)))
      return required.every(answer => answers.has(answer))
    })
    assert.ok(sessionSeed, id)
    await page.evaluate(initial => {
      let state = initial
      Math.random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        return state / 2 ** 32
      }
    }, sessionSeed)
    await open(page, '/trainers/' + id)
    const seenAnswers = new Set<string>()
    for (let round = 1; round <= 5; round += 1) {
      for (const answer of await page.locator('.match-column').last().locator('.match-option-label').allTextContents()) {
        seenAnswers.add(answer)
      }
      for (let pair = 0; pair < 4; pair += 1) {
        await matchPair(page, false, false, false, trainerPairSets[id].pairs)
      }
      await button(page, round === 5 ? 'Показать результат' : 'Следующий раунд').press('Enter')
    }
    for (const answer of required) assert.ok(seenAnswers.has(answer), answer)
    await results(page, { 'Пары без ошибок': '20 из 20',
      'Ошибочные попытки': 0, 'Завершённые раунды': '5 из 5' }, 0)
  }
  for (const id of [
    'basic-prepositions', 'time-frequency-and-reason', 'noun-genitive',
    'noun-accusative', 'object-pronouns', 'present-tense-actions', 'days-and-parts-of-day',
  ]) {
    const added = trainerFillGapQuestions.filter(q => q.topicId === id && /-p(?:81|84)-/.test(q.id))
    const longest = [...added]
      .sort((a, b) => b.hint.length + completeFillGapSentence(b).length - a.hint.length - completeFillGapSentence(a).length)[0]!
    const reviewedSuffixes = id === 'noun-accusative'
      ? ['waiting-man', 'waiting-woman', 'read-what']
      : id === 'time-frequency-and-reason' ? ['crete', 'octopus', 'travel'] : []
    const firstP84 = added.find(q => q.id.includes('-p84-'))
    const required = new Set([longest.id, ...reviewedSuffixes.map(suffix => id + '-p81-' + suffix)])
    if (firstP84) required.add(firstP84.id)
    const sessionSeed = Array.from({ length: 600 }, (_, index) => index + 1).find(value => {
      const session = createFillGapSession(id, trainerFillGapQuestions, randomSource(value))
      const selected = new Set(session.rounds.flatMap(round => round.questions.map(({ question }) => question.id)))
      return [...required].every(questionId => selected.has(questionId))
    })
    assert.ok(sessionSeed, id)
    await page.evaluate(initial => {
      let state = initial
      Math.random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        return state / 2 ** 32
      }
    }, sessionSeed)
    await open(page, '/trainers/' + id + '/fill-gaps')
    let newQuestions = 0
    for (let round = 0; round < 10; round += 1) {
      const question = await gapQuestion(page, id)
      if (/-p(?:81|84)-/.test(question.id)) newQuestions += 1
      required.delete(question.id)
      const choice = question.options.find(option => option.id === question.correctOptionId)!
      await selectedCopy(page, '.gap-option [lang=el]', choice.text).press('Space')
      assert.equal(await page.locator('.sentence-line').textContent(), completeFillGapSentence(question))
      await button(page, checkLabel).press('Enter')
      await page.locator('.trainer-feedback').getByText(question.explanation, { exact: true }).waitFor()
      if (question.id === longest.id) await checkP81TextSize(page)
      await button(page, nextQuestion).press('Enter')
    }
    assert.ok(newQuestions > 0, id)
    assert.equal(required.size, 0, id)
    await results(page, { 'Правильных ответов': '10 из 10', 'Завершено раундов': '5 из 5' }, 0)
  }
  await assertIsolation(page, before, trainerHistories.t3)
  assert.deepEqual(errors, [])
})

async function checkP81TextSize(page: Page) {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 670 })
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    await settleTrainerLayout(page)
    await assertGeometry(page)
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  await page.setViewportSize({ width: 390, height: 844 })
}

test('P81/W35 rotates new dialogues, readings and nouns into sessions with the old history', async t => {
  const { context, page, errors } = await setup()
  t.after(() => context.close())
  const oldDialogues = [...dialogueQuestions.slice(0, 53), ...dialogueQuestions.slice(61)]
  const dialogueHistory = rememberDialogueQuestions(emptyDialogueQuestionHistory(), oldDialogues)
  const oldTexts = [...readingTexts.slice(0, 25), ...readingTexts.slice(30)]
  const readingHistory = {
    version: 1, recentTextIds: oldTexts.map(item => item.id),
    recentQuestionIds: oldTexts.flatMap(item => item.questions.map(question => question.id)),
  }
  const formerNouns = articleGenderNouns.slice(0, 208).map(item => item.wordId)
  const nounHistory = {
    ...createArticleGenderHistory(formerNouns, randomSource(seed), 2, 15),
    completedIds: formerNouns, mistakeQueue: [formerNouns[0]],
  }
  await page.evaluate(entries => entries.forEach(([key, value]) => localStorage.setItem(key, JSON.stringify(value))), [
    [DIALOGUE_HISTORY_KEY, dialogueHistory], [READING_HISTORY_KEY, readingHistory], [ARTICLE_GENDER_HISTORY_KEY, nounHistory],
  ] as const)

  await open(page, routes.t6)
  const newDialogues = new Set<string>()
  for (let i = 0; i < 10; i += 1) {
    const item = await dialogueFixture(page)
    if (item.id.startsWith('d-p81-')) newDialogues.add(item.id)
    assert.equal(await page.locator('.dialogue-translations').count(), 0)
    const choice = item.options.find(option => option.id === item.correctOptionId)!
    await selectedCopy(page, '.dialogue-option-greek', choice.greek).press('Space')
    await button(page, checkLabel).press('Enter')
    await page.locator('.ui-collapsible-trigger').press('Enter')
    const translations = page.locator('.dialogue-translations li')
    assert.equal(await translations.count(), 3)
    for (const option of item.options) {
      assert.ok((await translations.filter({ hasText: option.translation }).textContent())?.includes(option.explanation))
    }
    if (item.id === 'd-p81-phone-for-sister') {
      await page.locator('.dialogue-explanation').getByText(/просьбу позвонить Еве, когда Анна вернётся/u).waitFor()
      await checkP81TextSize(page)
    }
    await page.locator('.trainer-action').and(button(page, nextQuestion)).press('Enter')
  }
  assert.equal(newDialogues.size, 8)
  await results(page, { 'Правильные ответы': '10 из 10', 'Завершено раундов': '5 из 5' }, 0)

  await open(page, routes.t7)
  const newTexts = new Set<string>()
  for (let i = 0; i < 5; i += 1) {
    const item = await readingFixture(page)
    newTexts.add(item.id)
    if (item.id === 'r-p81-call-after-class') {
      await page.locator('.reading-heading').getByText('A2 · Рассказ о повседневной жизни', { exact: true }).waitFor()
    }
    assert.equal(await page.locator('.reading-translation').count(), 0)
    for (const field of await page.locator('fieldset.reading-question').all()) {
      const prompt = await field.locator('legend').textContent()
      const question = item.questions.find(q => q.promptRu === prompt)!
      const option = question.options.find(o => o.id === question.correctOptionId)!
      await selectedCopy(field, '.reading-option-copy', option.textRu).press('Space')
    }
    await button(page, 'Проверить ответы').press('Enter')
    await page.locator('.ui-collapsible-trigger').press('Enter')
    await page.locator('.reading-translation').getByText(item.translationRu, { exact: true }).waitFor()
    assert.equal(await page.locator('.reading-option-feedback').count(), 6)
    if (item.level === 'A2') await checkP81TextSize(page)
    await page.locator('.trainer-action').and(button(page, i === 4 ? 'Показать результаты' : 'Следующий текст')).press('Enter')
  }
  assert.deepEqual([...newTexts].sort(), readingTexts.slice(25, 30).map(({ id }) => id).sort())
  await results(page, { 'Правильные ответы': '10 из 10', 'Прочитано текстов': 5 }, 0)

  await open(page, routes.t10)
  const newNouns = new Set<string>()
  for (let i = 0; i < 20; i += 1) {
    const greek = await page.locator('#article-gender-word').textContent()
    const noun = articleGenderNouns.find(item => item.greek === greek)!
    if (!formerNouns.includes(noun.wordId)) newNouns.add(noun.wordId)
    await button(page, 'Артикль ' + noun.article).press('Space')
    assert.equal(await page.locator('.article-gender-answer strong').textContent(), noun.article + ' ' + noun.greek)
    if (noun.greek === 'ηλιοθεραπεία') await checkP81TextSize(page)
    await button(page, nextWord).press('Enter')
  }
  assert.ok(newNouns.size > 0)
  await results(page, { 'Правильные ответы': '20 из 20' }, 0)
  assert.deepEqual(errors, [])
})

test('UX 2.0 catalog resumes the selected answer and requires confirmation to restart', async t => {
  const { page, context, errors } = await setup(routes.t6)
  t.after(() => context.close())
  for (let i = 0; i < 3; i++) {
    await page.locator('.dialogue-option').first().click()
    await button(page, checkLabel).click()
    await button(page, nextQuestion).click()
  }
  await page.locator('.dialogue-option').last().click()
  const selected = page.locator('.dialogue-option[aria-pressed=true]')
  const answer = await selected.textContent()
  const before = await storageSnapshot(page)
  await page.locator('.trainer-back').click()
  const card = page.locator('.trainer-standalone-card').filter({ hasText: 'Продолжи диалог' })
  const resume = card.getByRole('link', { name: /Продолжить · 4 из 10/ })
  const reset = button(card, /Начать заново/)
  await resume.waitFor()
  await hitTarget(resume)
  await hitTarget(reset)
  if (process.env.TRAINER_SCREENSHOTS_DIR) {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 960 })
      await snapshot(page, 'draft-' + width, width === 390 ? card : undefined)
    }
  }
  const dialog = page.getByRole('dialog')
  await reset.press('Enter')
  await button(dialog, 'Отмена').click()
  await dialog.waitFor({ state: 'hidden' })
  await resume.press('Enter')
  await verifyProgress(page, 'Задание 4 из 10', 4, 10)
  assert.equal(await selected.textContent(), answer)
  assert.deepEqual(await storageSnapshot(page), before)
  await page.locator('.trainer-back').click()
  await reset.click()
  await button(dialog, 'Начать заново').click()
  await verifyProgress(page, 'Задание 1 из 10', 1, 10)
  assert.equal(await selected.count(), 0)
  assert.equal((await storageSnapshot(page))[DIALOGUE_HISTORY_KEY], before[DIALOGUE_HISTORY_KEY])
  assert.deepEqual(errors, [])
})

test('UX 2.0 T2 keeps separate topics and rejects a corrupt draft', async t => {
  const { page, context, errors } = await setup(routes.t2)
  t.after(() => context.close())
  const options = page.locator('.option-button')
  const selected = page.locator('.option-button[aria-pressed=true]')
  await options.first().click()
  await options.last().click()
  const choices = await selected.allTextContents()
  assert.equal(choices.length, 2)
  await reloadDraft(page)
  await open(page, '/trainers', false)
  await open(page, '/trainers/verb-eimai/multi-select')
  assert.equal(await selected.count(), 0)
  await options.first().click()
  const before = await storageSnapshot(page)
  await open(page, '/trainers', false)
  await open(page, routes.t2)
  assert.deepEqual(await selected.allTextContents(), choices)
  assert.deepEqual(await storageSnapshot(page), before)
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(key => key.endsWith('trainer-draft:v1:t2:numbers'))!
    localStorage.setItem(key, '{')
  })
  await page.reload()
  await page.locator('.trainer-storage-note').waitFor()
  assert.equal(await selected.count(), 0)
  await options.first().click()
  assert.equal(await selected.count(), 1)
  assert.deepEqual(errors, [])
})

test('UX 2.0 stale tabs cannot overwrite another answer', async t => {
  const { page, context } = await setup(routes.t6)
  t.after(() => context.close())
  const other = await context.newPage()
  await other.goto(page.url())
  await other.locator('.dialogue-option').first().waitFor()
  await page.locator('.dialogue-option').last().click()
  const latest = await storageSnapshot(page)
  await button(other.getByRole('alert'), 'Обновить').click()
  await other.locator('.dialogue-option[aria-pressed=true]').waitFor()
  assert.equal(await other.locator('.dialogue-option').last().getAttribute('aria-pressed'), 'true')
  assert.deepEqual(await storageSnapshot(other), latest)
})

test('UX 2.0 storage failure leaves training usable with a warning', async t => {
  const { page, context, errors } = await setup()
  t.after(() => context.close())
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.includes('trainer-draft:')) throw new DOMException('Full', 'QuotaExceededError')
      write.call(this, key, value)
    }
  })
  await open(page, routes.t6)
  await page.locator('.trainer-storage-note').waitFor()
  await page.locator('.dialogue-option').first().click()
  await button(page, checkLabel).click()
  await page.locator('.trainer-feedback').waitFor()
  await page.locator('.trainer-back').click()
  await page.locator('.trainer-catalog').waitFor()
  assert.equal(await page.locator('.trainer-draft').count(), 0)
  assert.deepEqual(errors, [])
})

test('UX 2.0 T10 counts one session across a failed first draft write and reload', async t => {
  const { context, page, errors } = await setup(routes.t10)
  t.after(() => context.close())
  const word = page.locator('#article-gender-word')
  const first = await word.textContent()
  const count = async () => JSON.parse((await storageSnapshot(page))[ARTICLE_GENDER_HISTORY_KEY]!).sessionCount
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.endsWith('trainer-draft:v1:t10:')) throw new DOMException('Full', 'QuotaExceededError')
      write.call(this, key, value)
    }
  })
  const choice = page.locator('.article-gender-option').first()
  await choice.click()
  assert.equal(await count(), 1)
  await page.reload()
  assert.equal(await word.textContent(), first)
  assert.equal(await choice.getAttribute('aria-pressed'), 'true')
  assert.ok(await choice.isDisabled())
  await button(page, nextWord).click()
  await choice.click()
  assert.equal(await count(), 1)
  assert.deepEqual(errors, [])
})
