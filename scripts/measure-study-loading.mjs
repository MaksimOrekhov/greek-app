import { createRequire } from 'node:module'
import { preview } from 'vite'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const outDir = process.argv[2] ?? 'dist'
const repeats = 3
const scenarios = [
  { name: 'cards', path: '/cards', ready: '.study-card-session' },
  { name: 'dictionary', path: '/dictionary', ready: '.dictionary-table' },
  { name: 'theory', path: '/theory', ready: '#theory-title' },
  { name: 'theory search', path: '/theory', ready: '#theory-title', search: true },
  { name: 'verbs', path: '/verbs', ready: '.verb-table' },
  { name: 'trainers', path: '/trainers', ready: '.trainer-standalone-card' },
  { name: 'T6', path: '/trainers/dialogues', ready: '.dialogue-greek' },
]

const server = await preview({
  configFile: false,
  base: '/greek-app/',
  build: { outDir },
  preview: { host: '127.0.0.1', port: 0 },
})
let browser
try {
  const executablePath = process.env.STUDY_CHROME_PATH
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chrome' }),
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  })
  const root = server.resolvedUrls.local[0]
  const results = {}
  for (const scenario of scenarios) {
    const samples = { cold: [], warm: [] }
    for (let run = 0; run < repeats; run += 1) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
      try {
        await context.addInitScript(() => {
          const metrics = { lcpMs: 0, cls: 0, longTasks: 0 }
          window.studyMetrics = metrics
          for (const [type, handle] of [
            ['largest-contentful-paint', entry => { metrics.lcpMs = entry.startTime }],
            ['layout-shift', entry => { if (!entry.hadRecentInput) metrics.cls += entry.value }],
            ['longtask', () => { metrics.longTasks += 1 }],
          ]) {
            if (PerformanceObserver.supportedEntryTypes.includes(type)) {
              new PerformanceObserver(list => list.getEntries().forEach(handle)).observe({ type, buffered: true })
            }
          }
        })
        const page = await context.newPage()
        page.setDefaultTimeout(7500)
        const devtools = await context.newCDPSession(page)
        await devtools.send('Emulation.setCPUThrottlingRate', { rate: 2 })
        await devtools.send('Network.emulateNetworkConditions', {
          offline: false, latency: 30, downloadThroughput: 5_000_000, uploadThroughput: 1_000_000,
        })
        for (const cache of ['cold', 'warm']) {
          if (cache === 'warm') await page.goto('about:blank')
          await page.goto(root + '#' + scenario.path)
          await page.locator(scenario.ready).first().waitFor()
          const visibleMs = await page.evaluate(() => performance.now())
          let searchMs
          if (scenario.search) {
            const start = await page.evaluate(() => performance.now())
            await page.getByRole('searchbox').fill('αρθρο')
            await page.locator('.theory-catalog-results a').first().waitFor()
            searchMs = await page.evaluate(start => performance.now() - start, start)
          }
          await page.evaluate(() => document.fonts.ready)
          await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 200)))
          const metrics = await page.evaluate(() => {
            const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
              .filter(entry => entry.name.startsWith(location.origin))
            return {
              requests: entries.length,
              transferred: entries.reduce((sum, entry) => sum + entry.transferSize, 0),
              fonts: entries.filter(entry => entry.name.endsWith('.woff2')).length,
              paths: entries.map(entry => new URL(entry.name).pathname),
              ...window.studyMetrics,
            }
          })
          samples[cache].push({ ...metrics, visibleMs, ...(searchMs === undefined ? {} : { searchMs }) })
        }
      } finally { await context.close() }
    }
    results[scenario.name] = Object.fromEntries(Object.entries(samples).map(([cache, runs]) => {
      const numbers = Object.keys(runs[0]).filter(key => key !== 'paths')
      const medians = Object.fromEntries(numbers.map(key => [key, runs.map(run => run[key]).sort((a, b) => a - b)[1]]))
      return [cache, { ...medians, paths: runs[0].paths }]
    }))
  }
  console.log(JSON.stringify({ chrome: browser.version(), repeats, results }, null, 2))
} finally {
  await browser?.close()
  await server.close()
}
