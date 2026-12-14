import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Page, type Locator } from 'playwright-core'
import { createServer } from 'vite'
import { trainerPairSets } from '../../src/data/trainers/pairSets.ts'
import { words } from '../../src/data/words.ts'
import { adaptWordsToTrainerPairs } from '../../src/lib/trainers/vocabularyMatch.ts'

const routes = {
  t1: 'directions-and-movement', t2: 'numbers/multi-select', t3: 'object-pronouns/fill-gaps',
  t4: 'numbers/order-items', t5: 'vocabulary/match-pairs', t6: 'dialogues',
  t7: 'reading-comprehension', t10: 'noun-articles', t11: 'clock-time',
}
type Kind = keyof typeof routes
const output = process.env.TRAINER_UX_DIR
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
  if (output) await mkdir(output, { recursive: true })
})
after(async () => {
  try { await browser?.close() } finally { await server?.close() }
})

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
}

async function start(kind: Kind, width: number, height: number, mode = 'Установи время') {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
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
  await settle(page)
  return page
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect()
    const nav = box('.app-mobile-nav')
    const action = box('.trainer-action')
    const bottom = nav?.height ? nav.top : innerHeight
    return {
      header: Math.round(box('.trainer-panel')!.top + scrollY),
      height: document.documentElement.scrollHeight,
      action: action && [Math.round(action.top), Math.round(action.bottom)],
      bottom, scroll: scrollY,
    }
  })
}

async function choose(page: Page, kind: Kind, tap: (target: Locator) => Promise<void>) {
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

async function checkViewport(page: Page, expectAction: boolean, label: string) {
  // Wait for both observers to process the new viewport and wrapped labels.
  await page.waitForFunction(() => {
    const nav = document.querySelector<HTMLElement>('.app-mobile-nav')!
    const action = document.querySelector<HTMLElement>('.trainer-active .trainer-action')
    const style = getComputedStyle(document.documentElement)
    const minimum = parseFloat(getComputedStyle(nav).minHeight)
    return (getComputedStyle(nav).display === 'none' || nav.offsetHeight >= Math.floor(minimum))
      && parseFloat(style.getPropertyValue('--ui-nav-height')) === nav.offsetHeight
      && (!action || parseFloat(style.getPropertyValue('--trainer-action-height')) === action.offsetHeight)
  })
  await settle(page)
  const issues = await page.evaluate(required => {
    const errors: string[] = []
    const buttons = document.querySelectorAll<HTMLElement>('.trainer-active .trainer-action')
    if (buttons.length !== Number(required)) errors.push('actions: ' + buttons.length)
    const panel = document.querySelector('.trainer-panel')!
    const nav = document.querySelector('.app-mobile-nav')!.getBoundingClientRect()
    const limit = nav.height ? nav.top : innerHeight
    const action = buttons[0]
    const rect = action?.getBoundingClientRect()
    if (document.documentElement.scrollWidth > innerWidth + 1) errors.push('horizontal overflow')
    if (rect && (rect.left < 0 || rect.right > innerWidth || rect.width < 44 || rect.height < 44)) errors.push('invalid action size')
    if (rect && nav.height && (rect.top < 0 || rect.bottom > limit || rect.bottom < limit - 16)) {
      errors.push('dock at ' + [rect.top, rect.bottom] + ', nav at ' + limit)
    }
    const previous = scrollY
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
    const last = panel.getBoundingClientRect().bottom
    const available = rect && nav.height ? rect.top - 8 : limit
    if (last > available + 1) errors.push('panel ends at ' + last + ', visible until ' + available)
    if (action) {
      const current = action.getBoundingClientRect()
      const hit = document.elementFromPoint(current.left + current.width / 2, current.top + current.height / 2)
      if (!action.contains(hit)) errors.push('action obscured by ' + hit?.className)
    }
    window.scrollTo({ top: previous, behavior: 'instant' })
    return errors
  }, expectAction)
  assert.deepEqual(issues, [], label + ': ' + issues.join(', '))
}

async function resizeMatrix(page: Page, required: boolean) {
  for (const percent of [100, 200]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size + '%' }, percent)
    // Let zoom reflow the current orientation before changing viewport dimensions.
    await settle(page)
    await checkViewport(page, required, 'text zoom to ' + percent + '%')
    for (const [width, height] of [...sizes, [740, 360], [568, 320]] as const) {
      await page.setViewportSize({ width, height })
      await checkViewport(page, required, width + '×' + height + ' at ' + percent + '%')
    }
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  await page.setViewportSize({ width: 360, height: 740 })
  await settle(page)
}

for (const kind of Object.keys(routes) as Kind[]) {
  const modes = kind === 't11' ? ['Установи время', 'Прочитай часы', 'Время события'] : ['']
  for (const mode of modes) test('Trainer viewport and focus: ' + kind + ' ' + mode, async t => {
    const page = await start(kind, 360, 740, mode)
    t.after(() => page.close())
    const action = page.locator('.trainer-action')
    await resizeMatrix(page, !automatic.has(kind))
    await choose(page, kind, async target => {
      await target.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await target.click()
    })
    if (!automatic.has(kind)) await action.click()
    await page.locator('.trainer-feedback').waitFor()
    await settle(page)
    const heading = await page.locator('.trainer-feedback h3').boundingBox()
    const primary = await action.boundingBox()
    assert.ok(heading && primary && heading.y >= 0 && heading.y + heading.height <= primary.y, 'result must be visible')
    if (kind === 't6' || kind === 't7') {
      assert.equal(await page.locator('.ui-collapsible-trigger').getAttribute('aria-expanded'), 'false')
      if (kind === 't7') {
        await page.locator('.reading-return').press('Enter')
        assert.ok(await page.locator('.reading-title').evaluate(el => el === document.activeElement && el.getBoundingClientRect().top >= 0))
      }
      await page.locator('.ui-collapsible-trigger').press('Enter')
      await page.locator(kind === 't6' ? '.dialogue-translations' : '.reading-translation').waitFor()
    }
    await resizeMatrix(page, true)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await action.click()
    await page.locator('.trainer-feedback').waitFor({ state: 'detached' })
    await settle(page)
    assert.ok(await page.evaluate(() => {
      const focus = document.activeElement!
      const box = focus.getBoundingClientRect()
      const button = document.querySelector('.trainer-action')
      const bottom = (button ?? document.querySelector('.app-mobile-nav')!).getBoundingClientRect().top
      return !!focus.closest('.trainer-panel') && box.top >= 0 && box.bottom <= bottom
    }), 'focus must return to the visible next exercise')
    await checkViewport(page, !automatic.has(kind), 'next')
  })
}

if (output) test('Trainer review: seeded first round, including scrolls to reach controls', async () => {
  const metrics = []
  for (const kind of Object.keys(routes) as Kind[]) {
    for (const [width, height] of [sizes[1], sizes[3], sizes[7]]) {
      const page = await start(kind, width, height)
      let scrolls = 0
      // Count one deliberate viewport reposition only when a control cannot be fully used.
      async function tap(target: Locator) {
        await settle(page)
        const outside = await target.evaluate(el => {
          const nav = document.querySelector('.app-mobile-nav')!.getBoundingClientRect()
          const dock = document.querySelector('.trainer-active .trainer-action')
          const limit = dock && !dock.contains(el) && getComputedStyle(dock).position === 'fixed'
            ? dock.getBoundingClientRect().top - 8 : nav.height ? nav.top : innerHeight
          const box = el.getBoundingClientRect()
          return box.top < 0 || box.bottom > limit + 0.5
        })
        if (outside) {
          scrolls++
          await target.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
          await settle(page)
        }
        await target.click()
      }
      try {
        const rounds = kind === 't10' ? 4 : ['t1', 't5', 't7'].includes(kind) ? 1 : 2
        const shot = (state: string) => page.screenshot({ path: output + '/' + kind + '-' + width + '-' + state + '.png', scale: 'css' })
        const initial = await geometry(page)
        await shot('start')
        for (let i = 0; i < rounds; i++) {
          await choose(page, kind, tap)
          if (!automatic.has(kind)) await tap(page.locator('.trainer-action'))
          await page.locator('.trainer-feedback').waitFor()
          await settle(page)
          if (!i) await shot('feedback')
          const feedback = await geometry(page)
          await tap(page.locator('.trainer-action').first())
          await page.locator('.trainer-feedback').waitFor({ state: 'detached' })
          await settle(page)
          if (i === rounds - 1) {
            const row = { kind, width, initial, feedback, scrolls }
            console.log('UX', JSON.stringify(row))
            metrics.push(row)
          }
        }
      } finally { await page.close() }
    }
  }
  await writeFile(output + '/measurements.json', JSON.stringify(metrics, null, 2))
})
