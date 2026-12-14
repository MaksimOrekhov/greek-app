import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { VERB_PERSONS, verbs, validateVerbData, type VerbEntry } from '../src/data/verbs.ts'
import { indexVerbs, searchVerbs, selectVerbFuture, verbFutureNote } from '../src/lib/verbCatalog.ts'

const index = indexVerbs(verbs)
const matches = (query: string) => searchVerbs(index, query).map(verb => verb.lemma)
const verb = (lemma: string) => verbs.find(entry => entry.lemma === lemma)!

test('Verb search recognizes real lemmas, translations, readings and conjugations without accents', () => {
  for (const [query, expected] of [
    ['γραφω', 'γράφω'], ['ΓΡΑΦΩ', 'γράφω'], ['писать', 'γράφω'], ['гра́фо', 'γράφω'],
    ['графо', 'γράφω'], ['εγραψα', 'γράφω'], ['γραφεις', 'γράφω'], ['  ΘΑ   ΓΡΑΨΩ  ', 'γράφω'],
    ['περιμενω', 'περιμένω'], ['пэримэно', 'περιμένω'], ['θα παω', 'πηγαίνω'],
  ]) assert.deepEqual(matches(query), [expected], query)
  assert.deepEqual(matches(''), verbs.map(entry => entry.lemma))
  assert.deepEqual(matches('несуществующий запрос'), [])
})

test('Verb search ranks lemma prefixes ahead of partial matches and retains the source order for ties', () => {
  assert.deepEqual(matches('μεν'), ['μένω', 'περιμένω'])
  assert.deepEqual(matches('αγ').slice(0, 2), ['αγοράζω', 'αγαπάω'])
  assert.deepEqual(matches('говорить'), ['μιλάω', 'λέω'])

  // Reuse real entries and put the same string in different search fields to compare all ranks.
  const source = verb('γράφω')
  const samples: VerbEntry[] = [
    { ...source, lemma: 'ξαναγράφω', meaning: 'повторять', forms: { present: [], past: [] }, future: [] },
    { ...source, lemma: 'μελετάω', meaning: 'изучать' },
    { ...source, lemma: 'λέω', meaning: 'γράφω' },
    { ...source, lemma: 'γράφω κάτι' },
    source,
  ]
  assert.deepEqual(searchVerbs(indexVerbs(samples), 'γραφω').map(entry => entry.lemma),
    ['γράφω', 'γράφω κάτι', 'λέω', 'μελετάω', 'ξαναγράφω'])
})

test('Every real form resolves to its original verb once, and notes are excluded from the index', () => {
  for (const entry of verbs) {
    for (const form of [...entry.forms.present, ...entry.forms.past, ...entry.future.flatMap(item => item.forms)]) {
      const results = searchVerbs(index, form)
      assert.equal(results.filter(result => result === entry).length, 1, entry.lemma + ' · ' + form)
      assert.equal(results.length, new Set(results).size, form)
    }
  }
  assert.deepEqual(matches('μαθαινω'), ['μαθαίνω'])
  assert.deepEqual(matches('έμαθα'), ['μαθαίνω'])
  assert.equal(matches('εισαστε').includes('είμαι'), false)
})

test('Future selection uses the stored paradigms and their original notes', () => {
  for (const lemma of ['είμαι', 'έχω', 'ξέρω', 'αρέσω']) {
    const entry = verb(lemma)
    assert.equal(entry.future.length, 1)
    assert.equal(selectVerbFuture(entry, 'simple'), entry.future[0])
    assert.equal(selectVerbFuture(entry, 'continuous'), entry.future[0])
  }
  for (const lemma of ['κάνω', 'περιμένω', 'πηγαίνω']) {
    const entry = verb(lemma)
    const simple = selectVerbFuture(entry, 'simple')
    const continuous = selectVerbFuture(entry, 'continuous')
    assert.notEqual(simple, continuous)
    if (lemma === 'πηγαίνω') {
      assert.equal(simple.forms[0], 'θα πάω')
      assert.equal(continuous.forms[0], 'θα πηγαίνω')
      assert.equal(verbFutureNote(entry, simple), simple.note)
    } else {
      assert.deepEqual(simple.forms, continuous.forms)
      assert.ok(continuous.note)
      assert.equal(verbFutureNote(entry, simple), continuous.note)
      assert.equal(verbFutureNote(entry, continuous), continuous.note)
    }
  }
})

test('The 47 original verb records, notes and reading algorithm stay unchanged', () => {
  const digest = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')
  assert.equal(createHash('sha256').update(JSON.stringify(verbs.slice(0, 47))).digest('hex'),
    '2b447e6f4d530bf3155684e19cdc91fa60aa5a39dd4d6ecf3c84b7fb604bc93a')
  assert.equal(digest('src/data/approximateReading.ts'), 'd7dc047c821c61ea06e6d888ab31d7d306381d64000283c77ad61b49b779ed19')
  assert.equal(verbs.length, 62)
  assert.deepEqual(validateVerbData(), [])
  const forms = verbs.flatMap(entry => [entry.forms.present, entry.forms.past, ...entry.future.map(item => item.forms)])
  assert.equal(forms.length, 243)
  assert.equal(VERB_PERSONS.length, 6)
  assert.ok(forms.every(value => value.length === VERB_PERSONS.length))
})

test('P84 appends seven lemmas and indexes all forms of πάω under πηγαίνω', () => {
  const reviewed: Record<string, [string, string, string]> = {
    ανοίγω: ['ανοίγω ανοίγεις ανοίγει ανοίγουμε ανοίγετε ανοίγουν', 'άνοιξα άνοιξες άνοιξε ανοίξαμε ανοίξατε άνοιξαν', 'ανοίξω ανοίξεις ανοίξει ανοίξουμε ανοίξετε ανοίξουν'],
    κλείνω: ['κλείνω κλείνεις κλείνει κλείνουμε κλείνετε κλείνουν', 'έκλεισα έκλεισες έκλεισε κλείσαμε κλείσατε έκλεισαν', 'κλείσω κλείσεις κλείσει κλείσουμε κλείσετε κλείσουν'],
    αρχίζω: ['αρχίζω αρχίζεις αρχίζει αρχίζουμε αρχίζετε αρχίζουν', 'άρχισα άρχισες άρχισε αρχίσαμε αρχίσατε άρχισαν', 'αρχίσω αρχίσεις αρχίσει αρχίσουμε αρχίσετε αρχίσουν'],
    τελειώνω: ['τελειώνω τελειώνεις τελειώνει τελειώνουμε τελειώνετε τελειώνουν', 'τελείωσα τελείωσες τελείωσε τελειώσαμε τελειώσατε τελείωσαν', 'τελειώσω τελειώσεις τελειώσει τελειώσουμε τελειώσετε τελειώσουν'],
    φταίω: ['φταίω φταις φταίει φταίμε φταίτε φταίνε', 'έφταιξα έφταιξες έφταιξε φταίξαμε φταίξατε έφταιξαν', 'φταίξω φταίξεις φταίξει φταίξουμε φταίξετε φταίξουν'],
    κλαίω: ['κλαίω κλαις κλαίει κλαίμε κλαίτε κλαίνε', 'έκλαψα έκλαψες έκλαψε κλάψαμε κλάψατε έκλαψαν', 'κλάψω κλάψεις κλάψει κλάψουμε κλάψετε κλάψουν'],
    κλίνω: ['κλίνω κλίνεις κλίνει κλίνουμε κλίνετε κλίνουν', 'έκλινα έκλινες έκλινε κλίναμε κλίνατε έκλιναν', 'κλίνω κλίνεις κλίνει κλίνουμε κλίνετε κλίνουν'],
  }
  const added = verbs.slice(55)
  assert.deepEqual(added.map(entry => entry.lemma), Object.keys(reviewed))
  const future = (row: string) => row.split(' ').map(form => 'θα ' + form)
  for (const verb of added) {
    const [present, past, simple] = reviewed[verb.lemma]!
    assert.deepEqual(verb.forms, { present: present.split(' '), past: past.split(' ') })
    assert.deepEqual(verb.future.map(({ aspect, forms }) => [aspect, forms]), present === simple
      ? [['single', future(simple)]]
      : [['continuous', future(present)], ['simple', future(simple)]])
  }
  const index = indexVerbs(verbs)
  for (const variant of ['πάω', 'πας', 'πάει', 'πάμε', 'πάτε', 'πάνε', 'παν']) {
    assert.ok(searchVerbs(index, variant).some(({ lemma }) => lemma === 'πηγαίνω'), variant)
  }
})
