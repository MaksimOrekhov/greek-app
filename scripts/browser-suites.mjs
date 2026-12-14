import { readdirSync } from 'node:fs'

export const browserFiles = readdirSync('tests/browser')
  .filter(name => /^study-2-.*\.test\.mts$/.test(name))
  .map(name => name.slice('study-2-'.length, -'.test.mts'.length))
  .sort()

// true = the whole file, including future cases. Otherwise match literal test title prefixes.
const suites = {
  smoke: {
    '3': ['The browser practice flow'],
    '4a': ['The mobile shell'],
    '4b-dictionary': ['Shared search retains'],
    '4b-topics': ['Catalog searches names'],
    '4c-theory': ['Contents focus headings'],
    '4c-trainers': ['T2 completes a session'],
    '4c-verbs': ['Verb combobox finds'],
    '4d': ['theory, verbs and browser history', 'skip link and changing viewport'],
    't11-clock': true,
  },
  shared: {
    '3': ['Due retries preserve'],
    '4d': ['representative routes'],
    'qa-fixes': ['QA-07'],
    'ux-trainers': true,
  },
  trainers: {
    '4c-trainers': true, 't11-clock': true, 'ux-trainers': true,
    'qa-fixes': ['T6 and T7 offer'],
  },
  study: {
    '3': true, '4a': true, '4b-practice': true, '4b-topics': true, '4d-cloud': true,
    '4d': ['fixed study timezone', 'practice remains'],
    'qa-fixes': ['QA-01', 'QA-02', 'QA-03', 'QA-06'],
  },
  dictionary: {
    '4b-dictionary': true, '4b-topics': true,
    '4d': ['fixed study timezone', 'practice remains'],
    '4c-trainers': ['T5 completes', 'T10 checks'],
  },
  theory: {
    '4c-theory': true, 'qa-fixes': ['QA-05', 'QA-07'],
    '4d': ['theory, verbs and browser history'],
  },
  verbs: { '4c-verbs': true, '4d': ['theory, verbs and browser history'] },
  visual: {
    '4a': ['Study mode labels', 'The scheduled flashcard', 'The mobile shell'],
    '4b-dictionary': ['Responsive rows', 'Checkbox exposes'],
    '4b-practice': ['Practice fits', 'Practice and daily study', 'Capture start'],
    '4b-topics': ['Mobile widths'],
    '4c-theory': ['Long articles', 'Reading redirect', 'Catalog filters and search'],
    '4c-trainers': ['catalog and complex states'],
    '4c-verbs': ['Verb table', 'Verb learning text'],
    '4d': ['representative routes', 'capture the final guest'],
    'qa-fixes': ['QA-01', 'QA-06', 'QA-07'],
    't11-clock': ['T11 catalog'], 'ux-trainers': true,
  },
  stress: {
    '4b-dictionary': ['All-result selection'],
    '4c-trainers': ['P81/W35 and P84/W39 complete', 'P81/W35 rotates'],
    '4c-verbs': ['All 62 verbs'],
    '4c-theory': ['All 22 articles'],
  },
}

// Resolve both old and new paths for a rename via git diff --no-renames.
// Shared UI, browser harness and unknown paths add cross-module checks. Full is manual.
const routes = [
  [/^src\/(composables\/useCloudProgressSync\.ts|lib\/supabase\.ts|components\/AccountPanel\.vue)$/, ['study']],
  [/^(docs\/|[^/]+\.md$|tests\/[^/]+\.test\.ts$)/, []],
  [/^src\/data\/words\.ts$/, ['study', 'dictionary', 'trainers']],
  [/^src\/(components\/trainers\/|pages\/Trainer|lib\/trainers\/|data\/trainers\/|styles\/trainers\.css$|composables\/use\w+Session\.ts$)/, ['trainers']],
  [/^src\/(components\/verbs\/|pages\/Verbs|lib\/verbCatalog|styles\/verbs)/, ['verbs']],
  [/^src\/data\/verbs\.ts$/, ['verbs', 'theory']],
  [/^src\/(components\/(theory\/|ReadingGuide)|pages\/(Theory|Reading)|lib\/theory|data\/(theory\/|readingRules)|composables\/useTheory|styles\/(theory|reading-guide))/, ['theory', 'trainers']],
  [/^src\/(components\/(dictionary\/|VocabularyDictionary)|pages\/Dictionary|lib\/dictionary|styles\/dictionary)/, ['dictionary', 'study']],
  [/^src\/(components\/(study\/|topics\/|Flashcard|ReviewRatings|StudyModeToggle|WordExamples)|pages\/(Cards|Study)|styles\/(study-|topic-)|lib\/(dailyStudy|study|topic|wordPreference)|composables\/(study|wordPreference|use(DailyStudy|SpacedRepetition|Study|Topic)))/, ['study', 'dictionary']],
]

export function affectedSuites(paths) {
  const selected = new Set(['smoke'])
  if (!paths.length) selected.add('shared')
  for (const path of paths) {
    const rule = routes.find(([pattern]) => pattern.test(path))
    for (const suite of rule?.[1] ?? ['shared']) selected.add(suite)
  }
  return [...selected]
}

export function plan(suiteNames) {
  const files = new Map()
  for (const name of suiteNames) {
    if (name === 'full') return new Map(browserFiles.map(file => [file, true]))
    if (!Object.hasOwn(suites, name)) throw new Error('Unknown browser suite: ' + name)
    for (const [file, filter] of Object.entries(suites[name])) {
      if (!browserFiles.includes(file)) throw new Error('Missing browser file: ' + file)
      const current = files.get(file)
      files.set(file, current === true || filter === true ? true : [...new Set([...(current ?? []), ...filter])])
    }
  }
  return files
}

const bank = /^src\/data\/(words\.ts|verbs\.ts|readingRules\.ts|theory\/(topics\.ts|content\/.+\.md)|trainers\/(generation\/.+Content|\w+Questions|\w+Content|pairSets|readingTexts|verifiedArticleNouns|topics|topicRegistry)\.ts)$/

export function prPlan(paths) {
  const names = affectedSuites(paths)
  const files = plan(names)
  // Promote an edited spec even when smoke only selects one of its tests.
  const edited = browserFiles.filter(file => paths.includes('tests/browser/study-2-' + file + '.test.mts'))
  for (const file of edited) files.set(file, true)

  const changes = paths.filter(path => !/^(docs\/|tests\/|[^/]+\.md$)/.test(path))
  const banksOnly = changes.length > 0 && changes.every(path => bank.test(path))
  const skip = banksOnly ? Object.entries(suites.stress)
    .filter(([file]) => files.get(file) === true && !edited.includes(file))
    .flatMap(([, prefixes]) => prefixes) : []
  return { names, files, skip }
}
