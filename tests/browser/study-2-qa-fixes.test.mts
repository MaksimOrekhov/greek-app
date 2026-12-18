import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium, webkit, type Browser, type Page } from 'playwright-core'
import { createServer } from 'vite'
import { words } from '../../src/data/words.ts'
import { defaultStudySettings, DAY_MS, studyDay } from '../../src/lib/dailyStudy.ts'
import { studyScopeKey } from '../../src/lib/studyPlanStorage.ts'
import { collectionStorageKey } from '../../src/lib/studyCollectionStorage.ts'

const clock = Date.UTC(2026, 11, 1, 12)
const zone = 'Europe/Athens'
const day = studyDay(clock, zone)
const guest = studyScopeKey(null)
const collection = 'a1000000-0000-4000-8000-000000000001'
const theme = 'collection:' + collection
const practicePath = '/topics/' + theme + '/practice'
const themedPlan = '/cards?theme=' + encodeURIComponent(theme)
const fixtureWords = ['βιβλίο', 'περιμένω', 'μένω']
const engine = process.env.STUDY_AUDIT_ENGINE === 'webkit' ? 'webkit' : 'chromium'
const caseArticles = ['definite-article', 'indefinite-article', 'noun-cases', 'noun-masculine', 'noun-feminine', 'noun-neuter', 'numbers-0-20']
const screenshots = process.env.STUDY_QA_FIXES_SCREENSHOTS_DIR
const wordProgress = 'greek-flashcards:spaced-repetition:v1'
const introductions = 'greek-flashcards:word-introductions:v1'
const field = <T>(value: T) => ({ value, at: clock, revision: collection })
const collectionSeed = {
  [collectionStorageKey(null)]: {
    collections: { [collection]: { name: field('Короткая тема') } },
    words: { [collection]: Object.fromEntries(fixtureWords.map(word => [word, field(true)])) },
    categories: {},
  },
}
const settingsSeed = (reviewLimit = 30, newLimit = 5, adaptive = true) => ({
  [guest + 'settings']: { ...defaultStudySettings(zone), reviewLimit, newLimit, adaptive },
})
const dueWords = (count: number, lastReviewedAt = clock - 5 * DAY_MS) => Object.fromEntries(
  words.filter(word => !fixtureWords.includes(word.greek)).slice(0, count).map(word => [
    word.greek, { dueAt: clock - 1, intervalDays: 3, repetitions: 4, lapses: 0, lastReviewedAt },
  ]),
)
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
  browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
})

after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

async function open(path: string, seed: Record<string, unknown> = {}, width = 390, height = 744, reducedMotion: 'reduce' | 'no-preference' = 'reduce') {
  const context = await browser.newContext({ viewport: { width, height }, timezoneId: zone, reducedMotion, deviceScaleFactor: 1 })
  await context.route(url => url.origin !== new URL(root).origin, route => route.abort())
  await context.addInitScript(seed => {
    if (sessionStorage.getItem('post-study-qa')) return
    for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, JSON.stringify(value))
    sessionStorage.setItem('post-study-qa', '1')
  }, { ...settingsSeed(), ...collectionSeed, ...seed })
  const page = await context.newPage()
  await page.clock.setFixedTime(clock)
  page.setDefaultTimeout(7500)
  await go(page, path)
  return { page, context }
}

function button(page: Page, name: string | RegExp) {
  return page.getByRole('button', { name, exact: typeof name === 'string' })
}

async function go(page: Page, path: string) {
  await page.goto(root + '#' + path)
  await page.waitForFunction(value => decodeURIComponent(history.state?.current ?? '') === decodeURIComponent(value), path)
  await page.locator('main h1').first().waitFor()
}

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
}

async function shot(page: Page, label: string) {
  if (!screenshots) return
  await mkdir(screenshots, { recursive: true })
  await settle(page)
  await page.screenshot({path: join(screenshots, engine + '-' + label + '.png'), scale: 'css'})
}

const flipButton = (page: Page) => page.locator('.card-flip')
const activeWord = (page: Page) => page.locator('.card-face:not([inert]) .word-text')

async function assertRenderedFace(page: Page, language: 'el' | 'ru', label: string, animated = false) {
  const card = page.locator('.flashcard')
  const offscreen = card.locator('.card-face[inert]')
  const speech = card.getByRole('button', { name: /Прослушать:/ })
  assert.equal(await activeWord(page).getAttribute('lang'), language)
  assert.equal(await offscreen.count(), 1)
  await settle(page)
  const motions = await card.evaluate(async element => {
    const animations = element.getAnimations({ subtree: true })
    await Promise.allSettled(animations.map(animation => animation.finished))
    return animations.length
  })
  if (animated) assert.ok(motions > 0, 'flip must animate')
  assert.ok(await offscreen.locator('.speech-button')
    .evaluateAll(buttons => buttons.every(button => getComputedStyle(button).opacity === '0')), label)
  if (language === 'el' && await page.evaluate(() => 'speechSynthesis' in window)) {
    await speech.waitFor()
    assert.equal(await speech.count(), 1)
    await speech.click({ trial: true })
  } else assert.equal(await speech.count(), 0)
  await shot(page, label)
  const rendered = await card.screenshot({ scale: 'css' })
  const referenceStyle = await page.addStyleTag({ content: '.flashcard .card-face[inert] { visibility: hidden !important }' })
  const withoutInactiveFace = await card.screenshot({ scale: 'css' })
  await referenceStyle.evaluate(element => element.remove())
  const difference = await page.evaluate(async images => {
    const canvas = document.createElement('canvas')
    const draw = async (data: string) => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + data
      await image.decode()
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      // Check the card content, leaving out antialiasing at the rounded edge.
      const inset = 24
      return context.getImageData(inset, inset, image.width - 2 * inset, image.height - 2 * inset).data
    }
    const actual = await draw(images.actual)
    const expected = await draw(images.expected)
    let changed = 0
    for (let i = 0; i < actual.length; i += 4) {
      if (Math.max(...[0, 1, 2].map(channel => Math.abs(actual[i + channel] - expected[i + channel]))) > 8) changed++
    }
    return changed / (actual.length / 4)
  }, { actual: rendered.toString('base64'), expected: withoutInactiveFace.toString('base64') })
  assert.ok(difference < 0.002, label + ': pixels changed when hiding the inactive face (' + difference + ')')
}

for (const width of [390, 1440]) {
  for (const reduced of [false, true]) {
    test(`QA-01 paints both faces in the plan and practice at ${width}px, ${reduced ? 'reduced' : 'normal'} motion`, async t => {
      for (const practice of [false, true]) {
        for (const russian of [false, true]) {
          const { page, context } = await open(practice ? practicePath : '/cards', {
            [guest + 'front-language']: russian ? 'russian' : 'greek',
          }, width, width < 500 ? 744 : 900, reduced ? 'reduce' : 'no-preference')
          t.after(() => context.close())
          if (practice) {
            await button(page, 'Начать практику').click()
            if (russian) {
              await button(page, 'Настройки практики').click()
              await button(page, 'Русский').click()
              await page.keyboard.press('Escape')
            }
          } else await button(page, 'Начать занятие').click()
          const front = russian ? 'ru' : 'el'
          const back = russian ? 'el' : 'ru'
          const prefix = [practice ? 'practice' : 'plan', width, reduced ? 'reduced' : 'animated', front].join('-')
          await assertRenderedFace(page, front, prefix + '-front')
          const frontHeight = (await page.locator('.flashcard').boundingBox())!.height
          await flipButton(page).press('Enter')
          await assertRenderedFace(page, back, prefix + '-back', !reduced)
          assert.equal((await page.locator('.flashcard').boundingBox())!.height, frontHeight)
          await flipButton(page).click()
          await assertRenderedFace(page, front, prefix + '-back-to-front')
          await flipButton(page).evaluate((element: HTMLButtonElement) => {
            element.click()
            element.click()
            element.click()
          })
          await assertRenderedFace(page, back, prefix + '-quick-flips')
          if (practice) await button(page, 'Знаю').click()
          else await page.locator('.rating-good').click()
          await assertRenderedFace(page, front, prefix + '-next-card')
          await context.close()
        }
      }
    })
  }
}

test('QA-02 saves only a valid draft and keeps direction across reload, routes, themes and study days', async t => {
  const { page, context } = await open('/cards')
  t.after(() => context.close())
  await button(page, 'Начать занятие').click()
  const key = guest + 'front-language'
  const stored = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), key)
  for (const escape of [true, false]) {
    await button(page, 'Настройки').click()
    await button(page, 'Русский').click()
    assert.equal(await activeWord(page).getAttribute('lang'), 'el')
    if (escape) await page.keyboard.press('Escape')
    else await button(page, 'Закрыть настройки').click()
    assert.equal(await stored(), null)
    assert.equal(await activeWord(page).getAttribute('lang'), 'el')
  }
  await button(page, 'Настройки').click()
  await button(page, 'Русский').click()
  await page.locator('#review-goal').fill('11')
  await button(page, 'Сохранить').click()
  assert.equal(await page.locator('#review-goal').evaluate(e => (e as HTMLInputElement).validity.stepMismatch), true)
  assert.equal(await activeWord(page).getAttribute('lang'), 'el')
  assert.equal(await stored(), null)
  await page.locator('#review-goal').fill('35')
  await button(page, 'Сохранить').click()
  assert.equal(await stored(), 'russian')
  assert.equal(await activeWord(page).getAttribute('lang'), 'ru')
  await shot(page, 'saved-russian')
  await page.reload()
  await activeWord(page).waitFor()
  assert.equal(await activeWord(page).getAttribute('lang'), 'ru')
  await shot(page, 'restored-russian')
  await button(page, 'Настройки').click()
  await button(page, 'Сбросить').click()
  assert.equal(await button(page, 'Ελληνικά').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('#review-goal').inputValue(), '30')
  assert.equal(await activeWord(page).getAttribute('lang'), 'ru')
  await page.keyboard.press('Escape')
  await go(page, '/dictionary')
  await go(page, themedPlan)
  await button(page, 'Начать занятие').click()
  assert.equal(await activeWord(page).getAttribute('lang'), 'ru')
  await page.getByRole('link', { name: 'Общий план', exact: true }).click()
  await activeWord(page).waitFor()
  assert.equal(await activeWord(page).getAttribute('lang'), 'ru')
  await page.clock.setFixedTime(clock + DAY_MS)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.waitForFunction(([key, nextDay]) => JSON.parse(localStorage.getItem(key)!)?.day === nextDay,
    [guest + 'portion', studyDay(clock + DAY_MS, zone)])
  await page.reload()
  await activeWord(page).waitFor()
  assert.equal(await activeWord(page).getAttribute('lang'), 'ru')
})

test('QA-02 applies direction for the visit if its local write fails', async t => {
  const { page, context } = await open('/cards')
  t.after(() => context.close())
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.endsWith(':front-language')) throw new DOMException('Test quota reached', 'QuotaExceededError')
      return write.call(this, key, value)
    }
  })
  await button(page, 'Начать занятие').click()
  await button(page, 'Настройки').click()
  await button(page, 'Русский').click()
  await button(page, 'Сохранить').click()
  await page.getByRole('status').filter({ hasText: 'Не удалось сохранить направление' }).waitFor()
  assert.equal(await activeWord(page).getAttribute('lang'), 'ru')
  await page.reload()
  await activeWord(page).waitFor()
  assert.equal(await activeWord(page).getAttribute('lang'), 'el')
})

test('QA-03 distinguishes first visit, skipped cards and the exact boundary of the adaptive pause', async t => {
  for (const queued of [0, 10, 11]) {
    const { page, context } = await open('/cards', { ...settingsSeed(10, 1), [wordProgress]: dueWords(queued) })
    t.after(() => context.close())
    await button(page, 'Начать занятие').waitFor()
    assert.equal(await button(page, 'Продолжить обучение').count(), 0)
    await page.getByText('К повтору', { exact: true }).waitFor()
    if (!queued) await shot(page, 'first-visit')
    const before = await page.evaluate(key => localStorage.getItem(key), wordProgress)
    await button(page, 'Новые').click()
    if (queued === 11) {
      await page.getByRole('heading', { name: 'Новые слова временно на паузе' }).waitFor()
      await page.getByText('На паузе', { exact: true }).waitFor()
      await button(page, 'Начать повторение').waitFor()
      assert.equal(await button(page, 'Завершить занятие').count(), 0)
      assert.match(await page.locator('.study-plan-summary').innerText(), /по всему плану — 11.*цели — 10/s)
      await shot(page, 'new-words-paused')
      const opener = button(page, 'Настройки обучения')
      await opener.click()
      await page.getByRole('switch', { name: 'Адаптивное обучение' }).click()
      await button(page, 'Сохранить').click()
      await page.waitForFunction(() => document.activeElement?.textContent?.trim() !== 'Настройки обучения'
        || document.querySelectorAll('[role="dialog"]').length === 0)
      await button(page, 'Начать новые слова').click()
      await activeWord(page).waitFor()
    } else {
      await activeWord(page).waitFor()
      assert.equal(await page.getByText('На паузе', { exact: true }).count(), 0)
      await button(page, 'Дальше').click()
    }
    assert.equal(await page.getByRole('heading', { name: 'Порция завершена' }).count(), 0)
    assert.equal(await page.evaluate(key => localStorage.getItem(key), wordProgress), before)
    await context.close()
  }
})

test('QA-03 keeps global pause in scoped plans and lets the learner finish an already opened word', async t => {
  const { page, context } = await open(themedPlan, {
    ...settingsSeed(10),
    [wordProgress]: dueWords(11),
    [introductions]: { [fixtureWords[0]]: clock - DAY_MS },
  })
  t.after(() => context.close())
  assert.match(await page.locator('.study-metric-queue').innerText(), /К повтору\s+0/)
  assert.match(await page.locator('.study-plan-summary').innerText(), /по всему плану — 11.*Начатые слова ещё можно закончить/s)
  await button(page, 'Новые').click()
  assert.equal(await activeWord(page).textContent(), fixtureWords[0])
  await page.getByText('На паузе', { exact: true }).waitFor()
  await flipButton(page).click()
  await page.locator('.rating-good').click()
  await page.getByRole('heading', { name: 'Новые слова временно на паузе' }).waitFor()
  assert.equal(await page.getByRole('heading', { name: 'План на сегодня выполнен' }).count(), 0)
})

test('QA-03 shows completion only once the available required work is done and keeps extra reviews optional', async t => {
  for (const queued of [10, 20]) {
    const { page, context } = await open('/cards', { ...settingsSeed(10), [wordProgress]: dueWords(queued) })
    t.after(() => context.close())
    await button(page, 'Повторить').click()
    for (let index = 0; index < 10; index++) {
      await flipButton(page).click()
      await page.locator('.rating-good').click()
    }
    await page.getByText('Цель повторений выполнена.', { exact: true }).waitFor()
    if (queued === 20) {
      await page.getByRole('heading', { name: 'План на сегодня выполнен' }).waitFor()
      await page.getByText('На паузе', { exact: true }).waitFor()
      assert.equal(await button(page, 'Завершить занятие').getAttribute('data-variant'), 'primary')
      assert.equal(await button(page, 'Повторить ещё 10 слов').getAttribute('data-variant'), 'outline')
      await shot(page, 'goal-met-new-words-paused')
      await page.reload()
      await page.getByRole('heading', { name: 'План на сегодня выполнен', exact: true }).waitFor()
      assert.equal(await button(page, 'Завершить занятие').getAttribute('data-variant'), 'primary')
      await button(page, 'Повторить ещё 10 слов').click()
      assert.equal(await page.getByRole('progressbar', { name: 'Выполненные повторения' }).getAttribute('aria-valuemax'), '20')
      await activeWord(page).waitFor()
    } else {
      assert.equal(await page.getByRole('heading', { name: 'План на сегодня выполнен' }).count(), 0)
      await button(page, 'Начать новые слова').click()
      await activeWord(page).waitFor()
    }
    const reviews = await page.evaluate(prefix => Object.keys(localStorage).filter(key => key.startsWith(prefix + 'review:')).length, guest)
    assert.equal(reviews, 10)
    await context.close()
  }
})

for (const reviews of [12, 0]) {
  test(`QA-03 restores the completed daily plan with ${reviews} reviews and five new words`, async t => {
    const laterWord = fixtureWords[0]
    const { page, context } = await open('/cards', {
      [wordProgress]: {
        ...dueWords(reviews),
        [laterWord]: { dueAt: clock + 60_000, intervalDays: 3, repetitions: 4, lapses: 0, lastReviewedAt: clock - 3 * DAY_MS },
      },
    })
    t.after(() => context.close())
    const heading = page.getByRole('heading', { name: 'План на сегодня выполнен', exact: true })
    const finish = button(page, 'Завершить занятие')
    await button(page, 'Начать занятие').click()
    for (let index = 0; index < reviews + 5; index++) {
      await flipButton(page).click()
      await page.locator('.rating-good').click()
    }
    await heading.waitFor()
    const summary = page.locator('.study-plan-summary')
    const completedSummary = await summary.innerText()
    assert.match(completedSummary, /Дневной лимит новых слов использован/)
    assert.doesNotMatch(completedSummary, /Цель повторений выполнена/)
    assert.equal(await finish.getAttribute('data-variant'), 'primary')
    const counters = await page.locator('.study-metrics [role="progressbar"]').evaluateAll(bars =>
      bars.map(bar => [bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax')]))
    assert.deepEqual(counters, [[String(reviews), '30'], ['5', '5']])

    await page.reload()
    await heading.waitFor()
    assert.equal(await summary.innerText(), completedSummary)
    if (reviews) await shot(page, 'day-completed-after-reload')
    await go(page, '/dictionary')
    await go(page, '/cards')
    await heading.waitFor()
    assert.equal(await summary.innerText(), completedSummary)
    assert.equal(await finish.getAttribute('data-variant'), 'primary')

    await finish.click()
    await go(page, '/dictionary')
    await go(page, '/cards')
    await heading.waitFor()
    assert.equal(await finish.count(), 0)
    await page.reload()
    await heading.waitFor()

    await page.clock.setFixedTime(clock + 60_000)
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.getByRole('heading', { name: 'Занятие на сегодня', exact: true }).waitFor()
    await button(page, 'Продолжить обучение').click()
    assert.equal(await activeWord(page).textContent(), laterWord)
    await flipButton(page).click()
    await page.locator('.rating-good').click()
    await heading.waitFor()

    await page.clock.setFixedTime(clock + DAY_MS)
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.getByRole('heading', { name: 'Занятие на сегодня', exact: true }).waitFor()
    await button(page, 'Начать занятие').waitFor()
    await page.reload()
    await button(page, 'Начать занятие').waitFor()
    assert.equal(await heading.count(), 0)
  })
}

test('QA-03 restores only rated thematic portions and excludes skipped cards and empty portions', async t => {
  const outside = dueWords(1)
  const progress = Object.values(outside)[0]
  const { page, context } = await open(themedPlan, {
    ...settingsSeed(30, 0),
    [wordProgress]: { ...outside, [fixtureWords[0]]: progress, [fixtureWords[1]]: progress },
  })
  t.after(() => context.close())
  const portionComplete = page.getByRole('heading', { name: 'Порция завершена', exact: true })
  const dayComplete = page.getByRole('heading', { name: 'План на сегодня выполнен', exact: true })
  const rate = async () => {
    await flipButton(page).click()
    await page.locator('.rating-good').click()
  }
  await button(page, 'Повторить').click()
  await rate()
  await button(page, 'Дальше').click()
  await page.reload()
  await button(page, 'Продолжить повторение').waitFor()
  assert.equal(await portionComplete.count(), 0)
  assert.equal(await dayComplete.count(), 0)

  await button(page, 'Продолжить повторение').click()
  await rate()
  await portionComplete.waitFor()
  await page.reload()
  await portionComplete.waitFor()
  await go(page, '/dictionary')
  await go(page, themedPlan)
  await portionComplete.waitFor()
  assert.equal(await dayComplete.count(), 0)

  await page.getByRole('link', { name: 'Общий план', exact: true }).click()
  await button(page, 'Продолжить обучение').click()
  await rate()
  await dayComplete.waitFor()
  await go(page, themedPlan)
  await button(page, 'Новые').click()
  await page.reload()
  await page.getByRole('heading', { name: 'Пока нет доступных карточек', exact: true }).waitFor()
  assert.equal(await portionComplete.count(), 0)
  assert.equal(await dayComplete.count(), 0)
})

test('QA-03 distinguishes zero new limit, all learned, deferred words and completed retry work', async t => {
  const future = { dueAt: clock + DAY_MS, intervalDays: 21, repetitions: 4, lapses: 0, lastReviewedAt: clock - 20 * DAY_MS }
  const done = Object.fromEntries(words.map(word => [word.greek, future]))
  const deferredWord = fixtureWords[0]
  const doneExceptOne = { ...done }
  delete doneExceptOne[deferredWord]
  const noCardCases = [
    { ...settingsSeed(10, 0) },
    { [wordProgress]: done },
    { [wordProgress]: doneExceptOne,
      [collectionStorageKey(null)]: {
        ...collectionSeed[collectionStorageKey(null)],
        collections: { [collection]: { name: field('Короткая тема'), priority: field('later') } },
      },
    },
  ]
  for (const [index, seed] of noCardCases.entries()) {
    const { page, context } = await open('/cards', seed)
    t.after(() => context.close())
    await page.getByRole('heading', { name: index === 2 ? 'Новые слова отложены в темах' : 'Пока нет доступных карточек' }).waitFor()
    assert.equal(await page.getByText('На паузе', { exact: true }).count(), 0)
    await context.close()
  }

  const { page, context } = await open('/cards', { [wordProgress]: dueWords(1, clock - 11 * 60_000) })
  t.after(() => context.close())
  await page.getByText('Из них к закреплению 1', { exact: true }).waitFor()
  await button(page, 'Начать занятие').click()
  const mainWord = await activeWord(page).textContent()
  await button(page, /Закрепить слова/).click()
  await flipButton(page).click()
  await page.locator('.rating-again').click()
  const retryComplete = page.getByRole('heading', { name: 'Закрепление завершено', exact: true })
  await retryComplete.waitFor()
  await page.reload()
  await retryComplete.waitFor()
  await button(page, 'Вернуться к основному плану').click()
  assert.equal(await activeWord(page).textContent(), mainWord)
  assert.equal(await page.getByRole('progressbar', { name: 'Выполненные повторения' }).getAttribute('aria-valuenow'), '0')

  await page.clock.setFixedTime(clock + 11 * 60_000)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await button(page, /Закрепить слова/).click()
  await button(page, 'Дальше').click()
  await page.reload()
  await page.getByRole('heading', { name: 'В этой порции больше нет карточек', exact: true }).waitFor()
  assert.equal(await retryComplete.count(), 0)
})

test('QA-06 fits intact settings labels at 200% in short portrait and landscape viewports', async t => {
  const { page, context } = await open('/cards', {}, 320, 600)
  t.after(() => context.close())
  for (const [width, height] of [[320, 600], [667, 375]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    await button(page, 'Настройки').click()
    const limits = await page.locator('.study-limit-fields label').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top))
    assert.ok(limits[1] > limits[0], 'daily limit labels need separate rows at 200%')
    await shot(page, 'settings-200-' + width)
    const save = button(page, 'Сохранить')
    await save.scrollIntoViewIfNeeded()
    const languages = page.getByRole('group', { name: 'Язык на лицевой стороне карточки' }).getByRole('button')
    assert.deepEqual(await languages.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).whiteSpace)), ['nowrap', 'nowrap'])
    const rows = await languages.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top))
    assert.ok(rows[1] > rows[0], 'language labels need separate rows at 200%')
    await shot(page, 'settings-200-' + width + '-actions')
    await save.click()
  }
})

test('QA-07 keeps case labels intact and confines horizontal scroll inside tables', async t => {
  for (const id of caseArticles) {
    // A fresh tab avoids WebKit's per-document History API navigation limit.
    const { page, context } = await open('/theory/' + id + '?explanation=1')
    t.after(() => context.close())
    for (const width of [320, 390]) {
      for (const percent of [100, 200]) {
        await page.setViewportSize({ width, height: 744 })
        await page.evaluate(size => { document.documentElement.style.fontSize = size + '%' }, percent)
        await settle(page)
        const records = await page.locator('td[data-case-label]').evaluateAll(cells => cells.map(cell => {
          const label = cell.textContent?.match(/^[А-Яа-яЁё]+/u)?.[0] ?? ''
          const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT)
          let node = walker.nextNode()
          while (node && !node.textContent?.includes(label)) node = walker.nextNode()
          const range = document.createRange()
          const offset = node?.textContent?.indexOf(label) ?? -1
          if (!node || offset < 0) throw new Error('Missing case label')
          range.setStart(node, offset)
          range.setEnd(node, offset + label.length)
          return [label, range.getClientRects().length]
        }))
        assert.ok(records.length > 0, id)
        assert.ok(records.every(([, lines]) => lines === 1), JSON.stringify({ id, width, percent, records }))
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id)
        // Read both values together. A second locator call can cross another resize.
        const previous = await page.evaluateHandle(() => ({ value: '' }))
        const snapshot = await page.waitForFunction(state => {
          const current = [...document.querySelectorAll('.table-wrap')].map(node => ({
            overflow: node.scrollWidth > node.clientWidth + 1, marked: node.hasAttribute('data-scrollable'),
          }))
          const value = JSON.stringify(current)
          const stable = state.value === value
          state.value = value
          return stable && current.length && current.every(({ overflow, marked }) => overflow === marked)
            ? current : false
        }, previous)
        const wrappers = await snapshot.jsonValue()
        await snapshot.dispose()
        await previous.dispose()
        assert.ok(wrappers && wrappers.every(({ overflow, marked }) => overflow === marked), JSON.stringify({id, width, percent, wrappers}))
        if (id === 'noun-masculine') {
          await page.locator('td[data-case-label]').first().scrollIntoViewIfNeeded()
          await shot(page, 'case-table-' + width + '-' + percent)
        }
      }
    }
    await context.close()
  }
})

test('QA-05 and L-01 render the verified grammar source and vowel-pair explanation', async t => {
  const { page, context } = await open('/theory/personal-pronouns-genitive?explanation=1')
  t.after(() => context.close())
  assert.equal(await page.getByRole('link', { name: /притяжательные местоимения, раздел 5\.2/ }).getAttribute('href'),
    'https://ebooks.edu.gr/ebooks/v/html/8547/2334/Grammatiki-Neas-Ellinikis-Glossas_A-B-G-Gymnasiou_html-apli/index_C_05.html')
  await go(page, '/theory/reading')
  const description = page.getByText('Некоторые сочетания передают один звук, другие — сочетание звуков', { exact: true })
  await description.scrollIntoViewIfNeeded()
  await shot(page, 'vowel-pairs')
})

test('T6 and T7 offer one reachable continuation while preserving feedback and ignoring stale clicks', async t => {
  for (const kind of ['dialogues', 'reading-comprehension'] as const) {
    for (const percent of [100, 200]) {
      const reading = kind === 'reading-comprehension'
      const { page, context } = await open('/trainers/' + kind, {}, 390, 600)
      t.after(() => context.close())
      await page.evaluate(size => { document.documentElement.style.fontSize = size + '%' }, percent)
      const action = page.locator('.trainer-action')
      const review = page.locator('.ui-collapsible-trigger')
      const questions = reading ? page.locator('fieldset.reading-question') : page.locator('fieldset.dialogue-answer-group')
      const chooseAndCheck = async () => {
        const count = reading ? 2 : 1
        await questions.nth(count - 1).waitFor()
        await settle(page)
        assert.equal(await questions.count(), count)
        for (let i = 0; i < count; i++) {
          const choice = questions.nth(i).getByRole('button').first()
          await choice.click()
          assert.equal(await choice.getAttribute('aria-pressed'), 'true')
        }
        await button(page, reading ? 'Проверить ответы' : 'Проверить').click()
        await review.waitFor()
      }
      assert.equal(await review.count(), 0)
      await chooseAndCheck()
      await settle(page)
      assert.equal(await page.locator('.trainer-feedback h3').evaluate(e => document.activeElement === e), true)
      assert.equal(await action.count(), 1)
      assert.equal(await page.locator('.trainer-feedback button').count(), 0)
      const bounds = await action.boundingBox()
      const nav = await page.locator('.app-mobile-nav').boundingBox()
      assert.ok(bounds && nav && bounds.y >= 0 && bounds.y + bounds.height <= nav.y + 1, JSON.stringify({ kind, percent, bounds, nav }))
      assert.equal(await review.getAttribute('aria-expanded'), 'false')
      await shot(page, kind + '-feedback-' + percent)
      await review.press('Enter')
      if (reading) {
        assert.equal(await page.locator('.reading-evidence').count(), 2)
        assert.equal(await page.getByRole('heading', { name: 'Перевод текста' }).count(), 1)
      } else {
        assert.equal(await page.locator('.dialogue-translations li').count(), 3)
      }
      const stale = (await action.elementHandle())!
      await action.evaluate((element: HTMLButtonElement) => {
        element.click()
        element.click()
      })
      const progress = (number: number) => page.getByText(reading ? `Текст ${number} из 5` : `Задание ${number} из 10`, { exact: true })
      await progress(2).waitFor()
      assert.equal(await review.count(), 0)
      await chooseAndCheck()
      await stale.evaluate((element: HTMLButtonElement) => element.click())
      await progress(2).waitFor()
      await action.press('Enter')
      await progress(3).waitFor()
      await context.close()
    }
  }
})
