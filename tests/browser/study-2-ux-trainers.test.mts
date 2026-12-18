import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Page, type Locator } from 'playwright-core'
import { createServer } from 'vite'
import { assertTrainerViewport, settleTrainerLayout } from './trainerViewport.ts'
import { trainerPairSets } from '../../src/data/trainers/pairSets.ts'
import { words } from '../../src/data/words.ts'
import { adaptWordsToTrainerPairs } from '../../src/lib/trainers/vocabularyMatch.ts'

const routes = {
  t1: 'directions-and-movement', t2: 'numbers/multi-select', t3: 'object-pronouns/fill-gaps',
  t4: 'numbers/order-items', t5: 'vocabulary/match-pairs', t6: 'dialogues',
  t7: 'reading-comprehension', t10: 'noun-articles', t11: 'clock-time',
}
type Kind = keyof typeof routes
const sizes = [[320, 568], [360, 740], [375, 812], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900]] as const
let server: Awaited<ReturnType<typeof createServer>>
let browser: Browser

before(async () => {
  process.env.VITE_SUPABASE_URL = ''
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = ''
  server = await createServer({ envDir: false, server: { host: '127.0.0.1', port: 0, hmr: false } })
  await server.listen()
  const executablePath = process.env.STUDY_CHROME_PATH
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
})
after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

async function start(page: Page, kind: Kind, mode: string) {
  page.setDefaultTimeout(7500)
  await page.addInitScript(() => {
    let seed = 261
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  })
  await page.goto(server.resolvedUrls!.local[0] + '#/trainers/' + routes[kind])
  await page.locator('.trainer-panel').waitFor()
  if (kind === 't11') {
    await page.getByRole('combobox', { name: 'Режим' }).click()
    await page.getByRole('option', { name: mode, exact: true }).click()
    await page.getByRole('button', { name: 'Начать тренировку' }).press('Enter')
    await page.locator('.clock-exercise').waitFor()
  }
  await settleTrainerLayout(page)
}

async function tap(target: Locator) {
  await target.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await target.click()
}

async function choose(page: Page, kind: Kind) {
  if (kind === 't1' || kind === 't5') {
    const pairs = kind === 't1' ? trainerPairSets['directions-and-movement'].pairs : adaptWordsToTrainerPairs(words)
    const columns = page.locator('.match-column')
    const left = columns.first().locator('.match-option:not(:disabled)')
    while (await left.count()) {
      const label = await left.first().locator('.match-option-label').textContent()
      const right = columns.last().locator('.match-option:not(:disabled) .match-option-label')
      const texts = await right.allTextContents()
      const pair = pairs.find(item => item.prompt === label && texts.includes(item.answer))!
      await tap(left.first())
      await tap(right.nth(texts.indexOf(pair.answer)).locator('..'))
    }
  } else if (kind === 't4') {
    for (const card of await page.locator('.order-choice-card').all()) await tap(card)
  } else if (kind === 't7') {
    for (const field of await page.locator('.reading-question').all()) await tap(field.getByRole('button').first())
  } else if (kind === 't11' && await page.locator('.clock-adjustments').count()) {
    await tap(page.getByRole('button', { name: 'Увеличить минуты' }))
  } else {
    await tap(page.locator('.trainer-option').first())
  }
}

const automatic = new Set<Kind>(['t1', 't5', 't10'])

async function optionGeometry(page: Page) {
  return page.locator('.trainer-option:not(.order-answer-card)').evaluateAll(options =>
    options.map(option => {
      const box = option.getBoundingClientRect()
      const group = option.parentElement!.getBoundingClientRect()
      return [box.x - group.x, box.y - group.y, box.width, box.height]
    }))
}

async function resizeMatrix(page: Page, required: boolean) {
  async function setTextZoom(zoom: string) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size }, zoom)
    // Let zoom reflow the current orientation before changing viewport dimensions.
    await settleTrainerLayout(page)
    await assertTrainerViewport(page, required, 'text zoom to ' + (zoom || 'default'))
  }
  for (const percent of [100, 200]) {
    await setTextZoom(percent + '%')
    for (const [width, height] of [...sizes, [740, 360], [568, 320]] as const) {
      await page.setViewportSize({ width, height })
      await assertTrainerViewport(page, required, width + '×' + height + ' at ' + percent + '%')
    }
  }
  await setTextZoom('')
  await page.setViewportSize({ width: 360, height: 740 })
  await assertTrainerViewport(page, required, 'restored 360×740 at 100%')
}

for (const kind of Object.keys(routes) as Kind[]) {
  const modes = kind === 't11' ? ['Установи время', 'Прочитай часы', 'Время события'] : ['']
  for (const mode of modes) test('Trainer viewport and focus: ' + kind + (mode && ' ' + mode), async t => {
    const page = await browser.newPage({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' })
    t.after(() => page.close())
    await start(page, kind, mode)
    const action = page.locator('.trainer-action')
    const before = await optionGeometry(page)
    await resizeMatrix(page, !automatic.has(kind))
    await choose(page, kind)
    assert.deepEqual(await optionGeometry(page), before, 'choosing an answer moved or resized an option')
    if (!automatic.has(kind)) await action.click()
    await page.locator('.trainer-feedback').waitFor()
    await settleTrainerLayout(page)
    // T4 replaces the available cards with the completed sequence. T6 expands
    // the transcript above its options, so compare within each option group.
    if (kind !== 't4') {
      assert.deepEqual(await optionGeometry(page), before, 'checking the answer changed the option layout')
    }
    const heading = await page.locator('.trainer-feedback h3').boundingBox()
    assert.ok(await action.isEnabled(), 'continuation must be enabled')
    const primary = await action.boundingBox()
    assert.ok(heading && primary && heading.y >= 0 && heading.y + heading.height <= primary.y, 'result must be visible')
    if (kind === 't6' || kind === 't7') {
      const trigger = page.locator('.ui-collapsible-trigger')
      assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
      if (kind === 't7') {
        await page.locator('.reading-return').press('Enter')
        assert.ok(await page.locator('.reading-title').evaluate(el => el === document.activeElement && el.getBoundingClientRect().top >= 0))
      }
      await trigger.press('Enter')
      assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
      await page.locator(kind === 't6' ? '.dialogue-translations li' : '.reading-option-feedback').last().waitFor()
    }
    await resizeMatrix(page, true)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await action.click()
    await page.locator('.trainer-feedback').waitFor({ state: 'detached' })
    await settleTrainerLayout(page)
    assert.ok(await page.evaluate(() => {
      const focus = document.activeElement!
      const box = focus.getBoundingClientRect()
      const button = document.querySelector('.trainer-action')
      const bottom = (button ?? document.querySelector('.app-mobile-nav')!).getBoundingClientRect().top
      return !!focus.closest('.trainer-panel') && box.top >= 0 && box.bottom <= bottom
    }), 'focus must return to the visible next exercise')
    await assertTrainerViewport(page, !automatic.has(kind), 'next')
  })
}
