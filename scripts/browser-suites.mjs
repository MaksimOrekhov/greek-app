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
// Shared code and any unmapped path deliberately fall through to the complete suite.
const routes = [
  [/^tests\/browser\/(study-2-(4c-trainers|ux-trainers|t11-clock)\.test\.mts|trainerViewport\.ts)$/, ['trainers']],
  [/^tests\/browser\/study-2-4c-theory\.test\.mts$/, ['theory']],
  [/^tests\/browser\/study-2-4c-verbs\.test\.mts$/, ['verbs']],
  [/^tests\/browser\/(study-2-(3|4a|4b-practice|4d-cloud)\.test\.mts|study-2-3-fixture\.ts)$/, ['study']],
  [/^tests\/browser\/(study-2-4b-(dictionary|topics)\.test\.mts|dictionary-scale-fixture\.ts)$/, ['dictionary', 'study']],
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
  if (!paths.length) return ['full']
  for (const path of paths) {
    const rule = routes.find(([pattern]) => pattern.test(path))
    if (!rule) return ['full']
    for (const suite of rule[1]) selected.add(suite)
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

// CI only. Each file has exactly one owner. Keep small PRs on one Linux runner.
export function partition(files) {
  const groups = new Map()
  for (const [file, filter] of files) {
    let group = 'general'
    if (file === '4c-verbs' && (filter === true || filter.includes('Verb table'))) group = 'verbs'
    if (file === '4b-dictionary' && (filter === true || filter.includes('All-result selection'))) group = 'dictionary'
    if (files.get('3') === true && ['3', '4a', '4b-practice', '4b-topics'].includes(file)) group = 'study'
    if (files.get('ux-trainers') === true && ['4c-trainers', 't11-clock', 'ux-trainers'].includes(file)) group = 'trainers'
    if (!groups.has(group)) groups.set(group, new Map())
    groups.get(group).set(file, filter)
  }
  return groups
}
