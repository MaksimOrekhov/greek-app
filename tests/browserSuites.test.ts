import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { affectedSuites, browserFiles, plan, prPlan } from '../scripts/browser-suites.mjs'

test('browser profiles retain all discovered files and every trainer mechanic', () => {
  const full = plan(['full'])
  assert.deepEqual([...full.keys()], browserFiles)
  for (const profile of ['full', 'trainers']) {
    const files = plan([profile])
    for (const id of ['ux-trainers', 't11-clock', '4c-trainers']) assert.equal(files.get(id), true)
  }
  assert.equal(plan(['smoke', 'trainers']).get('4c-trainers'), true)
  assert.deepEqual(plan(['smoke', 'smoke']), plan(['smoke']))
  assert.throws(() => plan(['typo']), /Unknown browser suite/)
})

test('PR selection includes shared dependencies and keeps full regression manual', () => {
  for (const path of ['src/App.vue', 'src/style.css', 'src/styles/design-system.css', 'src/router.ts',
    'src/components/ui/Card.vue', 'src/components/layout/AppHeader.vue', 'package-lock.json', 'future-feature.ts']) {
    assert.deepEqual(affectedSuites(['README.md', path]), ['smoke', 'shared'], path)
  }
  assert.deepEqual(affectedSuites([]), ['smoke', 'shared'])
  assert.deepEqual(affectedSuites(['src/App.vue', 'src/lib/trainers/session.ts']), ['smoke', 'shared', 'trainers'])
  assert.deepEqual(affectedSuites(['docs/testing-strategy.md']), ['smoke'])
  assert.deepEqual(affectedSuites(['src/data/words.ts']), ['smoke', 'study', 'dictionary', 'trainers'])
  assert.deepEqual(affectedSuites(['src/lib/trainers/session.ts', 'src/components/trainers/TrainerLayout.vue']), ['smoke', 'trainers'])
  assert.deepEqual(affectedSuites(['src/data/verbs.ts']), ['smoke', 'verbs', 'theory'])
  assert.deepEqual(affectedSuites(['src/components/VocabularyDictionary.vue']), ['smoke', 'dictionary', 'study'])
  assert.deepEqual(affectedSuites(['src/styles/study-cards.css']), ['smoke', 'study', 'dictionary'])
})

test('every browser command resolves to a nonempty profile with distinct selectors', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  for (const profile of ['smoke', 'trainers', 'study', 'dictionary', 'theory', 'verbs', 'visual', 'stress']) {
    assert.equal(pkg.scripts['test:browser:' + profile], 'node scripts/test-browser.mjs ' + profile)
    const files = plan([profile])
    assert.ok(files.size)
    const selectors = [...files.values()].flatMap(filter => filter === true ? [] : filter)
    assert.ok(selectors.every(prefix => prefix.length > 0))
    assert.equal(new Set(selectors).size, selectors.length)
  }
})

test('cloud sync, Supabase and account changes run the study and account regressions', () => {
  for (const path of ['src/composables/useCloudProgressSync.ts', 'src/lib/supabase.ts', 'src/components/AccountPanel.vue']) {
    const { names, files } = prPlan([path])
    assert.deepEqual(names, ['smoke', 'study'], path)
    assert.equal(files.get('4d-cloud'), true)
    assert.equal(files.get('4a'), true)
  }
})

test('edited browser specs run in full, including files outside smoke and new names after a rename', () => {
  for (const file of browserFiles) {
    const { files } = prPlan(['tests/browser/study-2-old.test.mts', 'tests/browser/study-2-' + file + '.test.mts'])
    assert.equal(files.has('old'), false)
    assert.equal(files.get(file), true, file)
  }
})

test('bank-only PRs exclude stress cases while manual profiles retain them', () => {
  for (const [path, profile, file] of [
    ['src/data/words.ts', 'dictionary', '4b-dictionary'],
    ['src/data/verbs.ts', 'verbs', '4c-verbs'],
    ['src/data/trainers/dialogueQuestions.ts', 'trainers', '4c-trainers'],
    ['src/data/trainers/generation/verifiedContent.ts', 'trainers', '4c-trainers'],
    ['src/data/theory/content/numbers/summary.md', 'theory', '4c-theory'],
  ]) {
    const { files, skip } = prPlan([path, 'docs/audit.md', 'tests/content.test.ts'])
    assert.equal(files.get(file), true, path)
    for (const prefix of plan(['stress']).get(file)) assert.ok(skip.includes(prefix), prefix)
    assert.equal(plan([profile]).get(file), true)
    assert.equal(plan(['full']).get(file), true)
  }
  const bank = 'src/data/words.ts'
  const edited = prPlan([bank, 'tests/browser/study-2-4b-dictionary.test.mts'])
  assert.ok(!edited.skip.includes('All-result selection'))
  assert.ok(edited.skip.includes('P81/W35 rotates'))
  assert.deepEqual(prPlan([bank, 'src/components/VocabularyDictionary.vue']).skip, [])
  assert.deepEqual(prPlan(['src/data/theory/markdown.ts']).skip, [])
})
