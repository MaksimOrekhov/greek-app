import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { plan, prPlan } from './browser-suites.mjs'

const concurrency = process.env.BROWSER_CONCURRENCY ?? '2'
if (!['1', '2', '4'].includes(concurrency)) throw new Error('BROWSER_CONCURRENCY must be 1, 2 or 4')

function changedPaths() {
  const base = process.env.PR_BASE_SHA
  if (!base || !/^[a-f0-9]{40}$/.test(base)) return []
  try {
    const changed = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', base + '...HEAD'], { encoding: 'utf8' })
    return changed.split('\0').filter(Boolean)
  } catch {
    console.warn('Cannot compare PR base, running smoke and shared checks')
    return []
  }
}

function pattern(prefixes) {
  const escaped = [...prefixes].map(text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return '^(?:' + escaped.join('|') + ')'
}

async function run(files, prefixes) {
  if (!files.length) return true
  const args = ['--experimental-strip-types', '--test', '--test-reporter=tap', '--test-concurrency=' + concurrency]
  if (prefixes.size) args.push('--test-name-pattern=' + pattern(prefixes))
  if (skip.length) args.push('--test-skip-pattern=' + pattern(skip))
  args.push(...files.map(file => 'tests/browser/study-2-' + file + '.test.mts'))
  const child = spawn(process.execPath, args, { stdio: ['inherit', 'pipe', 'inherit'] })
  const finished = new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('close', code => resolve(code === 0))
  })
  // A renamed test must fail the selector instead of silently shrinking a smoke/profile run.
  const missing = new Set(prefixes)
  let passed = 0
  for await (const line of createInterface({ input: child.stdout })) {
    console.log(line)
    const title = /^# Subtest: (.*)$/.exec(line)?.[1]
    if (title) for (const prefix of missing) if (title.startsWith(prefix)) missing.delete(prefix)
    if (line.startsWith('# pass ')) passed = Number(line.slice(7))
  }
  if (missing.size) console.error('Unmatched test prefixes:', ...missing)
  return await finished && !missing.size && passed > 0
}

const requested = process.argv.slice(2)
const { names, files, skip } = requested.length === 1 && requested[0] === 'pr'
  ? prPlan(changedPaths())
  : { names: requested, files: plan(requested), skip: [] }
if (skip.length) console.log('Manual stress checks:', skip.join(', '))
if (!files.size) throw new Error('Specify a browser suite')
console.log('Browser suites:', names.join(', '), '· concurrency:', concurrency)
const whole = []
const filtered = []
const prefixes = new Set()
// Keep the large dictionary fixture out of concurrent batches.
const dictionary = files.get('4b-dictionary')
const scale = !skip.includes('All-result selection') && (dictionary === true || dictionary?.includes('All-result selection'))
if (scale) files.delete('4b-dictionary')
for (const [file, filter] of files) {
  if (filter === true) whole.push(file)
  else {
    filtered.push(file)
    for (const prefix of filter) prefixes.add(prefix)
  }
}
const targeted = await run(filtered, prefixes)
const complete = await run(whole, new Set())
if (!targeted || !complete) process.exitCode = 1
if (scale && !await run(['4b-dictionary'], new Set(dictionary === true ? [] : dictionary))) process.exitCode = 1
