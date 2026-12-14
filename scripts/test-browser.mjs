import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { affectedSuites, partition, plan } from './browser-suites.mjs'

const concurrency = process.env.BROWSER_CONCURRENCY ?? '2'
if (!['1', '2', '4'].includes(concurrency)) throw new Error('BROWSER_CONCURRENCY must be 1, 2 or 4')

function changedSuites() {
  const base = process.env.PR_BASE_SHA
  if (!base || !/^[a-f0-9]{40}$/.test(base)) return ['full']
  try {
    const changed = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', base + '...HEAD'], { encoding: 'utf8' })
    return affectedSuites(changed.split('\0').filter(Boolean))
  } catch {
    console.warn('Cannot compare PR base, running the full browser suite')
    return ['full']
  }
}

async function run(files, prefixes) {
  if (!files.length) return true
  const args = ['--experimental-strip-types', '--test', '--test-reporter=tap', '--test-concurrency=' + concurrency]
  if (prefixes.size) {
    const escaped = [...prefixes].map(text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    args.push('--test-name-pattern=^(?:' + escaped.join('|') + ')')
  }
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

const requested = process.argv.slice(2).filter(name => name !== '--matrix')
const names = requested.length ? requested.flatMap(name => name === 'pr' ? changedSuites() : name) : ['full']
const selected = plan(names)
if (process.argv.includes('--matrix')) {
  const include = [...partition(selected).keys()].map(group => ({
    group, os: group === 'verbs' ? 'macos-15' : 'ubuntu-24.04',
  }))
  console.log('matrix=' + JSON.stringify({ include }))
  process.exit(0)
}
const group = process.env.BROWSER_GROUP
const files = group ? partition(selected).get(group) : selected
if (!files?.size) throw new Error('Empty browser group: ' + group)
console.log('Browser suites:', names.join(', '), '· concurrency:', concurrency)
const whole = []
// A large fixture must not compete with another browser on a local run either.
const isolated = partition(files).get('dictionary') ?? new Map()
const filtered = []
const prefixes = new Set()
for (const [file, filter] of files) {
  if (isolated.has(file)) continue
  if (filter === true) whole.push(file)
  else {
    filtered.push(file)
    for (const prefix of filter) prefixes.add(prefix)
  }
}
// Run each file once even if multiple profiles select it. Keep reporting after a failed batch.
const targeted = await run(filtered, prefixes)
const complete = await run(whole, new Set())
if (!targeted || !complete) process.exitCode = 1
for (const [file, filter] of isolated) {
  if (!await run([file], new Set(filter === true ? [] : filter))) process.exitCode = 1
}
