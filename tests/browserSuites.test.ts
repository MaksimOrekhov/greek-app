import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { affectedSuites, browserFiles, plan } from '../scripts/browser-suites.mjs'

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
