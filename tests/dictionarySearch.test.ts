import assert from 'node:assert/strict'
import { test } from 'node:test'
import { words } from '../src/data/words.ts'
import { defaultDictionaryFilters, indexDictionaryWords, matchingDictionaryEntries, type DictionaryEntry } from '../src/lib/dictionaryFilters.ts'
import { normalizeSearchText } from '../src/lib/searchNormalization.ts'

const examples = [
  ['περιμενω', 'περιμένω'], ['ΠΕΡΙΜΕΝΩ', 'περιμένω'], ['καλημερα', 'καλημέρα'],
  ['пэримэно', 'περιμένω'], ['ПЭРИМЭНО', 'περιμένω'], ['калимэра', 'καλημέρα'], ['эфхаристо', 'ευχαριστώ'],
] as const
const entries = words.map((word): DictionaryEntry => ({ ...word, status: 'new', frequency: 'normal', prioritized: false }))
const index = indexDictionaryWords(words)

test('Dictionary searches real Greek and transliterated words without rewriting their IDs or text', () => {
  for (const [query, id] of examples) {
    for (const term of [query.normalize('NFC'), query.normalize('NFD'), `  ${query}  `]) {
      const result = matchingDictionaryEntries(entries, defaultDictionaryFilters(), term, undefined, index)
      assert.ok(result.includes(entries.find(entry => entry.greek === id)!), term)
    }
  }
  assert.equal(entries.find(entry => entry.greek === 'περιμένω')?.transliteration, 'пэримэ́но')
  assert.deepEqual(matchingDictionaryEntries(entries, defaultDictionaryFilters(), '', undefined, index), entries)
})

test('Search folds Unicode, spacing, case, ё, stress and sigma while retaining й', () => {
  assert.equal(normalizeSearchText('  ΦΊΛΟΣ   ΣΤΟ ΣΠΊΤΙ  '), normalizeSearchText('φιλοσ στο σπιτι'))
  assert.equal(normalizeSearchText('ВСЕ\u0308'), 'все')
  assert.equal(normalizeSearchText('ПЭРИМЭ\u0301НО'), 'пэримэно')
  assert.equal(normalizeSearchText('И\u0306'), 'й')
  assert.notEqual(normalizeSearchText('й'), normalizeSearchText('и'))
})

test('Dictionary intersects text, part of speech, effective status, frequency and a selected theme', () => {
  const wait = entries.find(entry => entry.greek === 'περιμένω')!
  const sample: DictionaryEntry[] = [{ ...wait, status: 'due', frequency: 'often' }, ...entries.filter(entry => entry !== wait)]
  const filter = { ...defaultDictionaryFilters(), partOfSpeech: 'verb', status: 'due', frequency: 'often', theme: 'category:Глаголы' } as const
  assert.deepEqual(matchingDictionaryEntries(sample, filter, 'пэримэно', new Set([wait.greek]), index), [sample[0]])
  assert.deepEqual(matchingDictionaryEntries(sample, filter, 'пэримэно', undefined, index), [])
  assert.deepEqual(matchingDictionaryEntries(sample, filter, 'пэримэно', new Set(['καλημέρα']), index), [])
  assert.deepEqual(matchingDictionaryEntries(sample, { ...filter, theme: 'all', frequency: 'paused' }, 'пэримэно', undefined, index), [])
  for (const query of ['ГЛАГОЛЫ', 'глагол', 'ждать']) {
    assert.ok(matchingDictionaryEntries(sample, defaultDictionaryFilters(), query, undefined, index).includes(sample[0]))
  }
})
