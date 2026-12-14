import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium, type Page } from 'playwright-core'
import { createServer } from './browserServer.ts'
import { studyScopeKey } from '../../src/lib/studyPlanStorage.ts'
import { studyDay } from '../../src/lib/dailyStudy.ts'

const endpoint = 'https://study-audit.invalid'
const accountA = 'a2000000-0000-4000-8000-000000000001'
const accountB = 'a2000000-0000-4000-8000-000000000002'
const storageKey = 'sb-study-audit-auth-token'
const email = (id: string) => 'study-' + id.at(-1) + '@example.invalid'
const user = (id: string) => ({ id, aud: 'authenticated', email: email(id) })
const base64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
const session = (id: string) => {
  const expiry = Math.floor(Date.now() / 1000) + 3600
  return {
    access_token: base64({ alg: 'HS256', typ: 'JWT' }) + '.' + base64({ sub: id, exp: expiry }) + '.fixture',
    refresh_token: id, token_type: 'bearer', expires_at: expiry, expires_in: 3600, user: user(id),
  }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const metrics = (page: Page) => page.getByRole('progressbar', { name: 'Выполненные повторения' })

async function goal(page: Page, expected: number) {
  await page.waitForFunction(value =>
    document.querySelector('.study-metrics [role="progressbar"]')?.getAttribute('aria-valuemax') === String(value), expected)
}

test('simulated account load, pending synchronization, offline cache and account isolation preserve local settings', async t => {
  process.env.VITE_SUPABASE_URL = endpoint
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'study-audit-fixture'
  const server = await createServer({ envDir: false, server: { host: '127.0.0.1', port: 0, hmr: false } })
  await server.listen()
  t.after(() => server.close())
  const root = server.resolvedUrls!.local[0]!
  const executablePath = process.env.STUDY_CHROME_PATH
  const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
  t.after(() => browser.close())

  const settings = new Map([
    [accountA, { review_limit: 40, new_limit: 10, adaptive: true, time_zone: 'Europe/Athens', updated_at_ms: 10, revision: accountA }],
    [accountB, { review_limit: 20, new_limit: 5, adaptive: true, time_zone: 'Europe/Athens', updated_at_ms: 10, revision: accountB }],
  ])
  let failedWrite = false
  let failProfile = false
  let otpSent = false
  let recordedReviewAt: number | undefined
  const apiErrors: string[] = []

  async function openFixture(id?: string) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Pacific/Auckland' })
    t.after(() => context.close())
    await context.route(url => ![new URL(root).origin, endpoint].includes(url.origin), route => route.abort())
    await context.route(endpoint + '/**', async route => {
      const request = route.request()
      const url = new URL(request.url())
      const operation = url.pathname.split('/').at(-1)
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' }
      const reply = (json: unknown, status = 200) => route.fulfill({ json, status, headers })
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      try {
        if (operation === 'otp') {
          assert.equal(request.postDataJSON().email, email(accountA))
          otpSent = true
          return reply({})
        }
        if (operation === 'logout') return route.fulfill({ status: 204, headers })
        const token = request.headers().authorization?.split(' ')[1]?.split('.')[1] ?? ''
        const id = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')).sub as string
        const remote = settings.get(id)
        assert.ok(remote)
        if (operation === 'user') return reply(user(id))
        if (request.method() === 'GET') {
          assert.equal(url.searchParams.get('user_id'), 'eq.' + id)
          if (failProfile && operation === 'word_progress') return reply({ message: 'Fixture profile failure' }, 400)
          if (recordedReviewAt !== undefined && id === accountA && operation === 'study_reviews') {
            return reply([{
              action_id: 'a2000000-0000-4000-8000-000000000003', word_id: 'ναι', kind: 'primary',
              reviewed_at: new Date(recordedReviewAt).toISOString(),
              study_day: studyDay(recordedReviewAt, remote.time_zone),
            }])
          }
          return reply([])
        }
        const body = request.postDataJSON()
        if (operation === 'merge_study_settings') {
          assert.equal(body.p_user_id, id)
          if (failedWrite) return reply({ message: 'Fixture save failure' }, 503)
          if (body.p_updated_at_ms > remote.updated_at_ms) {
            remote.review_limit = body.p_review_limit
            remote.updated_at_ms = body.p_updated_at_ms
            remote.revision = body.p_revision
          }
          return reply(remote)
        }
        assert.equal(operation, 'merge_word_introductions')
        assert.deepEqual(body.p_rows, [])
        return reply(null)
      } catch (error) {
        apiErrors.push(String(error))
        return reply({ message: 'Unexpected fixture request' }, 400)
      }
    })
    if (id) await context.addInitScript(({ key, value }) => {
      if (!sessionStorage.getItem('audit-auth')) localStorage.setItem(key, JSON.stringify(value))
      sessionStorage.setItem('audit-auth', '1')
    }, { key: storageKey, value: session(id) })
    const page = await context.newPage()
    page.setDefaultTimeout(7500)
    await page.goto(root + '#/cards')
    return { context, page }
  }

  const first = await openFixture()
  await metrics(first.page).waitFor()
  await button(first.page, 'Аккаунт · Гость').click()
  await first.page.getByLabel('Электронная почта').fill(email(accountA))
  await button(first.page, 'Получить ссылку').click()
  await first.page.getByText('Проверьте почту и откройте ссылку на этом устройстве.').waitFor()
  assert.equal(otpSent, true)
  await first.page.keyboard.press('Escape')
  await button(first.page, 'Настройки').click()
  await button(first.page, 'Русский').click()
  await button(first.page, 'Сохранить').click()

  async function signIn(page: Page, id: string) {
    const error = await page.evaluate(async ({ path, tokens }) => {
      const { supabase } = await import(path)
      const result = await supabase.auth.setSession(tokens)
      return result.error?.message
    }, { path: root + 'src/lib/supabase.ts', tokens: session(id) })
    assert.equal(error, undefined)
  }

  await signIn(first.page, accountA)
  await goal(first.page, 40)
  await button(first.page, 'Аккаунт · Аккаунт').waitFor()
  failedWrite = true
  await button(first.page, 'Настройки').click()
  assert.equal(await button(first.page, 'Ελληνικά').getAttribute('aria-pressed'), 'true')
  await button(first.page, 'Русский').click()
  await first.page.locator('#review-goal').fill('45')
  await button(first.page, 'Сохранить').click()
  await first.page.getByText('План сохранён на устройстве. Синхронизация ожидается.').waitFor()
  await button(first.page, 'Аккаунт · Ожидание').click()
  await first.page.getByRole('dialog').getByText('Изменения ожидают синхронизации').waitFor()
  assert.equal(await first.page.getByText('Прогресс синхронизирован', { exact: true }).count(), 0)
  await first.page.keyboard.press('Escape')
  await goal(first.page, 45)
  assert.equal(settings.get(accountA)!.review_limit, 40)

  await first.context.setOffline(true)
  await button(first.page, 'Аккаунт · Офлайн').waitFor()
  await goal(first.page, 45)
  failedWrite = false
  await first.context.setOffline(false)
  await first.page.getByText('План сохранён на устройстве. Синхронизация ожидается.').waitFor({ state: 'hidden' })
  assert.equal(settings.get(accountA)!.review_limit, 45)

  const second = await openFixture(accountA)
  await goal(second.page, 45)
  await button(second.page, 'Настройки').click()
  assert.equal(await button(second.page, 'Ελληνικά').getAttribute('aria-pressed'), 'true')
  await second.page.keyboard.press('Escape')
  const tab = await second.context.newPage()
  await tab.goto(root + '#/cards')
  await goal(tab, 45)
  failProfile = true
  const emptyCache = await openFixture(accountB)
  await emptyCache.page.getByText('Не удалось загрузить прогресс', { exact: true }).waitFor()
  assert.equal(await metrics(emptyCache.page).count(), 0)
  failProfile = false
  await button(emptyCache.page, 'Повторить загрузку').click()
  await goal(emptyCache.page, 20)

  await button(first.page, 'Аккаунт · Аккаунт').click()
  await button(first.page, 'Выйти').click()
  await first.page.getByLabel('Электронная почта').waitFor()
  await first.page.keyboard.press('Escape')
  await button(first.page, 'Аккаунт · Гость').waitFor()
  await signIn(first.page, accountB)
  await goal(first.page, 20)
  await goal(second.page, 45)
  assert.equal(await first.page.evaluate(key => JSON.parse(localStorage.getItem(key)!).reviewLimit, studyScopeKey(accountA) + 'settings'), 45)
  await button(first.page, 'Настройки').click()
  assert.equal(await button(first.page, 'Ελληνικά').getAttribute('aria-pressed'), 'true')
  await button(first.page, 'Русский').click()
  await first.page.locator('#review-goal').fill('55')
  const staleSubmit = (await button(first.page, 'Сохранить').elementHandle())!
  await signIn(first.page, accountA)
  await goal(first.page, 45)
  await staleSubmit.evaluate(element => element.click())
  await goal(first.page, 45)
  await button(first.page, 'Настройки').click()
  assert.equal(await button(first.page, 'Русский').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(await first.page.evaluate(scopes => scopes.map(scope =>
    JSON.parse(localStorage.getItem(scope + 'front-language') ?? 'null')),
  [studyScopeKey(null), studyScopeKey(accountA), studyScopeKey(accountB)]), ['russian', 'russian', null])

  // Give both accounts an empty queue, with today's rating present only for A.
  recordedReviewAt = Date.now()
  for (const id of [accountA, accountB]) {
    const remote = settings.get(id)!
    remote.new_limit = 0
    remote.updated_at_ms = recordedReviewAt + 1
  }
  await first.page.reload()
  const dailyComplete = first.page.getByRole('heading', { name: 'План на сегодня выполнен', exact: true })
  await dailyComplete.waitFor()
  assert.equal(await metrics(first.page).getAttribute('aria-valuenow'), '1')
  await signIn(first.page, accountB)
  await goal(first.page, 20)
  await first.page.getByRole('heading', { name: 'Пока нет доступных карточек', exact: true }).waitFor()
  assert.equal(await dailyComplete.count(), 0)
  assert.equal(await metrics(first.page).getAttribute('aria-valuenow'), '0')
  await signIn(first.page, accountA)
  await dailyComplete.waitFor()
  assert.equal(await metrics(first.page).getAttribute('aria-valuenow'), '1')
  assert.deepEqual(apiErrors, [])
})
