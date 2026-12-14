import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { adaptWordsToTrainerPairs, areVocabularyPairsAmbiguous } from '../src/lib/trainers/vocabularyMatch.ts'
import { approximateReading } from '../src/data/approximateReading.ts'
import { validateVocabularyData, words } from '../src/data/words.ts'
import { validateVerbData, verbs } from '../src/data/verbs.ts'
import { theoryTopics, validateTheoryTopics } from '../src/data/theory/topics.ts'
import { canImportAnonymousProgress, canonicalWordId, formatInterval, introducedTodayCount, mergeProgressSnapshots, nextInterval, normalizeIntroductionIds, normalizeProgressIds, selectSessionWords } from '../src/lib/studyRules.ts'
import { nextPosition, sessionProgress } from '../src/lib/studySession.ts'
import { p73PresentAlternatives, p73VerbReference } from './fixtures/p73VerbReference.ts'

test('review intervals preserve rating order, handle first reviews and cap growth', () => {
  assert.equal(nextInterval('again', 100), 0)
  assert.equal(nextInterval('hard', 0), 1)
  assert.equal(nextInterval('hard', 100), 80)
  assert.equal(nextInterval('good', 0), 3)
  assert.equal(nextInterval('easy', 0), 7)
  assert.equal(nextInterval('easy', 200), 365)
})

test('Russian interval labels use correct day forms', () => {
  assert.equal(formatInterval(1), '1 день')
  assert.equal(formatInterval(2), '2 дня')
  assert.equal(formatInterval(5), '5 дней')
  assert.equal(formatInterval(11), '11 дней')
  assert.equal(formatInterval(21), '21 день')
  assert.equal(formatInterval(24), '24 дня')
  assert.equal(formatInterval(0), '10 мин')
})

test('progress merge keeps the newest review and earliest introduction', () => {
  const local = { слово: { dueAt: 50, intervalDays: 4, repetitions: 2, lapses: 0, lastReviewedAt: 20, introducedAt: 10 } }
  const remote = { слово: { dueAt: 90, intervalDays: 8, repetitions: 3, lapses: 1, lastReviewedAt: 30, introducedAt: 15 } }
  assert.deepEqual(mergeProgressSnapshots(local, remote).слово, { ...remote.слово, introducedAt: 10 })
  assert.equal(mergeProgressSnapshots(remote, local).слово.dueAt, 90)
  const simultaneous = mergeProgressSnapshots(
    { слово: { ...local.слово, reviewId: '00000000-0000-4000-8000-000000000001' } },
    { слово: { ...remote.слово, lastReviewedAt: 20, reviewId: '00000000-0000-4000-8000-000000000002' } },
  )
  assert.equal(simultaneous.слово.dueAt, remote.слово.dueAt)
})

test('legacy coffee progress migrates to the dictionary lemma without losing review history', () => {
  const legacy = { dueAt: 500, intervalDays: 7, repetitions: 3, lapses: 1, lastReviewedAt: 200, introducedAt: 100 }
  const migrated = normalizeProgressIds({ 'καφέ': legacy })
  assert.deepEqual(migrated, { 'καφές': legacy })
  assert.deepEqual(mergeProgressSnapshots({}, { 'καφέ': legacy }), { 'καφές': legacy })
  assert.deepEqual(normalizeIntroductionIds({ 'καφέ': 100 }), { 'καφές': 100 })
  const collision = normalizeProgressIds({
    'καφέ': legacy,
    'καφές': { ...legacy, dueAt: 800, intervalDays: 14, repetitions: 4, lastReviewedAt: 300, introducedAt: 150 },
  })
  assert.deepEqual(collision['καφές'], { ...legacy, dueAt: 800, intervalDays: 14, repetitions: 4, lastReviewedAt: 300, introducedAt: 100 })
})

test('anonymous progress import is repeatable only for its owner', () => {
  assert.equal(canImportAnonymousProgress(null, 'account-a'), true)
  assert.equal(canImportAnonymousProgress('pending', 'account-a'), true)
  assert.equal(canImportAnonymousProgress('account-a', 'account-a'), true)
  assert.equal(canImportAnonymousProgress('account-a', 'account-b'), false)
  assert.equal(canImportAnonymousProgress('true', 'account-a'), false)
})

test('daily new-word quota counts first exposure, survives the next day, and keeps unrated exposures available', () => {
  const today = new Date(2026, 9, 8, 12).getTime()
  const tomorrow = new Date(2026, 9, 9, 12).getTime()
  const exposures = { viewed: new Date(2026, 9, 8, 8).getTime() }
  assert.equal(introducedTodayCount(exposures, today), 1)
  assert.equal(introducedTodayCount(exposures, tomorrow), 0)
  assert.deepEqual(selectSessionWords(['viewed', 'fresh1', 'fresh2'], {}, exposures, today, 1, 'today'), ['viewed', 'fresh1'])
  assert.deepEqual(selectSessionWords(['viewed', 'fresh1', 'fresh2'], {}, exposures, today, 1, 'new'), ['viewed', 'fresh1'])
  assert.deepEqual(selectSessionWords(['viewed', 'fresh1'], { viewed: { dueAt: today - 1, intervalDays: 0, repetitions: 0, lapses: 0, lastReviewedAt: today - 10 } }, exposures, today, 10, 'review'), ['viewed'])
})

test('session progress counts rated cards only and skip can complete the last card', () => {
  assert.deepEqual(sessionProgress(0, 3), { completed: 0, total: 3, percent: 0 })
  assert.equal(sessionProgress(1, 3).completed, 1)
  assert.ok(Math.abs(sessionProgress(1, 3).percent - 100 / 3) < Number.EPSILON * 100)
  assert.equal(nextPosition(1, 2), 2)
  assert.equal(sessionProgress(0, 0).percent, 100)
})

test('approximate reading handles accented αυ/ευ and nasal consonant pairs', () => {
  assert.equal(approximateReading('εύκολος'), 'э́фколос')
  assert.equal(approximateReading('αύξηση'), 'а́фксиси')
  assert.equal(approximateReading('αύριο'), 'а́врио')
  assert.equal(approximateReading('μπίρα'), 'би́ра')
  assert.equal(approximateReading('λάμπα'), 'ла́мба')
  assert.equal(approximateReading('ντομάτα'), 'дома́та')
  assert.equal(approximateReading('πέντε'), 'пэ́ндэ')
  assert.equal(approximateReading('αγκαλιά'), 'ангаля́')
  assert.equal(approximateReading('άγχος'), 'а́нхос')
  assert.equal(approximateReading('σφίγξ'), 'сфи́нкс')
  assert.equal(approximateReading('γεια σου'), 'я су')
  assert.equal(approximateReading('γιατί'), 'яти́')
  assert.equal(approximateReading('γέλιο'), 'йэ́лио')
  assert.equal(approximateReading('θέλω'), 'сэ́ло')
  assert.equal(approximateReading('δεν'), 'зэн')
  assert.equal(approximateReading('δουλεύω'), 'зулэ́во')
  assert.equal(approximateReading('κόκκινη'), 'ко́кини')
})

test('vocabulary and verb data have complete, unique references and forms', () => {
  assert.deepEqual(validateVocabularyData(), [])
  assert.deepEqual(validateVerbData(), [])
  assert.ok(validateVocabularyData([words[0], words[0]]).some((error) => error.includes('Duplicate')))
  assert.ok(validateVerbData([verbs[0], verbs[0]]).some((error) => error.includes('Duplicate')))
  const brokenVerb = { ...verbs[0], future: [{ ...verbs[0].future[0], forms: ['θα'] }] }
  assert.ok(validateVerbData([brokenVerb]).some((error) => error.includes('Invalid future')))
  const coffee = words.find((word) => word.greek === 'καφές')
  assert.ok(coffee)
  assert.deepEqual(coffee.partOfSpeech, ['noun'])
  assert.ok(coffee.examples.some((example) => example.greek === 'Ο καφές είναι ζεστός.'))
  assert.ok(coffee.examples.some((example) => example.greek === 'Έναν καφέ, παρακαλώ.'))
  assert.equal(words.some((word) => word.greek === 'καφέ'), false)
  assert.equal(words.find((word) => word.greek === 'καταλαβαίνω')?.transliteration, 'каталавэ́но')
  assert.equal(words.find((word) => word.greek === 'θέλω')?.transliteration.includes('*'), false)
  assert.equal(words.find((word) => word.greek === 'δεν')?.transliteration.includes('*'), false)
  for (const [greek, transliteration] of [
    ['πώς τον λένε;', 'по́с тон лэ́нэ?'],
    ['πώς τη λένε;', 'по́с ти лэ́нэ?'],
    ['πώς το λένε;', 'по́с то лэ́нэ?'],
  ]) {
    const word = words.find((entry) => entry.greek === greek)
    assert.ok(word)
    assert.equal(word.transliteration, transliteration)
    assert.ok(word.examples.some((example) => example.transliteration === transliteration))
  }
  assert.equal(words.find((word) => word.greek === 'έτοιμη')?.russian, 'готова (женский род)')
  assert.deepEqual(verbs.find((verb) => verb.lemma === 'πηγαίνω')?.future[1].forms, ['θα πάω', 'θα πας', 'θα πάει', 'θα πάμε', 'θα πάτε', 'θα πάνε'])
  assert.deepEqual(verbs.find((verb) => verb.lemma === 'έρχομαι')?.forms.past, ['ήρθα', 'ήρθες', 'ήρθε', 'ήρθαμε', 'ήρθατε', 'ήρθαν'])
  assert.deepEqual(verbs.find((verb) => verb.lemma === 'τρώω')?.future[1].forms, ['θα φάω', 'θα φας', 'θα φάει', 'θα φάμε', 'θα φάτε', 'θα φάνε'])
  assert.deepEqual(verbs.find((verb) => verb.lemma === 'πίνω')?.forms.past, ['ήπια', 'ήπιες', 'ήπιε', 'ήπιαμε', 'ήπιατε', 'ήπιαν'])
  assert.deepEqual(verbs.find((verb) => verb.lemma === 'βλέπω')?.future[1].forms, ['θα δω', 'θα δεις', 'θα δει', 'θα δούμε', 'θα δείτε', 'θα δουν'])
  assert.deepEqual(verbs.find((verb) => verb.lemma === 'λέω')?.forms.past, ['είπα', 'είπες', 'είπε', 'είπαμε', 'είπατε', 'είπαν'])
  assert.deepEqual(verbs.find((verb) => verb.lemma === 'παίρνω')?.forms.past, ['πήρα', 'πήρες', 'πήρε', 'πήραμε', 'πήρατε', 'πήραν'])
  assert.deepEqual(verbs.find((verb) => verb.lemma === 'δίνω')?.forms.past, ['έδωσα', 'έδωσες', 'έδωσε', 'δώσαμε', 'δώσατε', 'έδωσαν'])
})

test('lesson vocabulary and theory through page 55 are registered', () => {
  assert.deepEqual(validateTheoryTopics(), [])
  assert.ok(theoryTopics.some((topic) => topic.id === 'numbers-100-200'))
  assert.ok(theoryTopics.some((topic) => topic.id === 'numbers-200-plus'))

  const word = (greek: string) => {
    const found = words.find((entry) => entry.greek === greek)
    assert.ok(found, `Missing lesson word: ${greek}`)
    assert.ok(found.examples.length, `Missing example: ${greek}`)
    return found
  }
  for (const greek of ['αρέσω', 'αργώ', 'έτσι κι έτσι', 'συμφωνία', 'θέατρο', 'μεγάλος', 'κόρη', 'Νέα Υόρκη', 'μπαμπάς', 'κορίτσι', 'ντίσκο', 'μπάσκετ', 'ταχυδρομείο', 'φαρμακείο', 'Ακρόπολη', 'γαλλικά', 'γερμανικά', 'μιλάω', 'πηγαίνω']) word(greek)
  assert.equal(word('γιος').transliteration, 'йос')

  assert.deepEqual(verbs.find((verb) => verb.lemma === 'αρέσω')?.forms.present, ['αρέσω', 'αρέσεις', 'αρέσει', 'αρέσουμε', 'αρέσετε', 'αρέσουν'])
  assert.deepEqual(verbs.find((verb) => verb.lemma === 'αργώ')?.forms.past, ['άργησα', 'άργησες', 'άργησε', 'αργήσαμε', 'αργήσατε', 'άργησαν'])
})

test('targeted vocabulary clarifications preserve existing Greek keys and examples', () => {
  const word = (greek: string) => {
    const found = words.find((entry) => entry.greek === greek)
    assert.ok(found, `Missing vocabulary key: ${greek}`)
    return found
  }

  assert.equal(word('δέμα').russian, 'посылка / свёрток')
  assert.equal(word('πορτοκαλάδα').russian, 'апельсиновый лимонад / напиток')
  assert.equal(word('γιατρός').transliteration, 'ятро́с')
  assert.equal(word('γιατρός').examples[0].transliteration, 'о ятро́с и́нэ эзо́')
  assert.deepEqual(word('μαγαζί').examples[0], {
    greek: 'Το μαγαζί είναι εδώ.', transliteration: 'то магази́ и́нэ эзо́', russian: 'Магазин здесь.',
  })
  assert.equal(word('σνομπ').transliteration, 'сноб')
  assert.deepEqual(word('σνομπ').examples[0], {
    greek: 'Είναι σνομπ.', transliteration: 'и́нэ сноб', russian: 'Он / она сноб.',
  })
  assert.deepEqual(word('γαλοπούλα').examples[0], {
    greek: 'Τρώω γαλοπούλα.', transliteration: 'тро́о галопу́ла', russian: 'Я ем индейку.',
  })
  assert.deepEqual(word('γύρος').examples[0], {
    greek: 'Μια πίτα με γύρο, παρακαλώ.',
    transliteration: 'мья пи́та мэ йи́ро, паракало́',
    russian: 'Питу с гиросом, пожалуйста.',
  })
  assert.deepEqual(word('φούρνος').examples[0], {
    greek: 'Θέλω ένα ψωμί από τον φούρνο, παρακαλώ.',
    transliteration: 'сэ́ло э́на псоми́ апо́ тон фу́рно, паракало́',
    russian: 'Хочу буханку хлеба из пекарни, пожалуйста.',
  })
  assert.equal(word('καφές').examples.some((example) => example.greek === 'Ο καφές είναι ζεστός.'), true)
  for (const greek of ['αδελφός', 'γιαγιά', 'δωμάτιο', 'θείος', 'θεία', 'της', 'τους', 'πόσων', 'χρονών', 'ενός', 'Πλάκα', 'Πόσων χρονών είσαι;', 'Πόσων χρονών είναι;', 'Ο πατέρας μου', 'Η μητέρα της', 'Ο αδελφός του', 'Το σπίτι τους', 'Είμαι είκοσι ενός χρονών']) {
    assert.ok(word(greek).examples.length, `Missing examples for: ${greek}`)
  }
})

test('μου αρέσει and μου αρέσουν examples agree with the grammatical number of what is liked', () => {
  const singular = words.find((word) => word.greek === 'μου αρέσει')
  const plural = words.find((word) => word.greek === 'μου αρέσουν')
  assert.ok(singular)
  assert.ok(plural)

  assert.equal(singular.russian, 'мне нравится')
  assert.deepEqual(singular.examples[0], {
    greek: 'Μου αρέσει η μουσική.',
    transliteration: 'му арэ́си и мусики́',
    russian: 'Мне нравится музыка.',
  })
  assert.equal(plural.russian, 'мне нравятся')
  assert.equal(approximateReading('βιβλία'), 'вивли́а')
  assert.deepEqual(plural.examples[0], {
    greek: 'Μου αρέσουν τα βιβλία.',
    transliteration: 'му арэ́сун та вивли́а',
    russian: 'Мне нравятся книги.',
  })
})

test('latest lesson vocabulary is available with examples', () => {
  for (const greek of ['συγγνώμη', 'διαβάζω', 'μαχαίρι', 'σκέτος', 'εισιτήριο']) {
    const found = words.find((entry) => entry.greek === greek)
    assert.ok(found, `Missing latest lesson word: ${greek}`)
    assert.ok(found.examples.length, `Missing example for latest lesson word: ${greek}`)
  }
})

test('εισιτήριο has the correct Russian stress in its card and every example', () => {
  const ticket = words.find((entry) => entry.greek === 'εισιτήριο')
  assert.ok(ticket)
  assert.equal(ticket.transliteration, 'исити́рио')

  const examples = words.flatMap((entry) => entry.examples).filter((example) => example.greek.includes('εισιτήριο'))
  assert.ok(examples.length)
  for (const example of examples) {
    assert.ok(example.transliteration.includes('исити́рио'), `Incorrect ticket reading in: ${example.greek}`)
    assert.ok(!example.transliteration.includes('иситири́о'), `Old ticket stress remains in: ${example.greek}`)
  }
})

test('vocabulary additions preserve the original keys and make every new card usable', () => {
  const expected = [
    ['μαθαίνω', 'масэ́но'], ['αγοράζω', 'агора́зо'], ['πληρώνω', 'плиро́но'], ['σπουδάζω', 'спуза́зо'],
    ['τσιγάρο', 'цига́ро'], ['πακέτο', 'пакэ́то'], ['τηλεκάρτα', 'тилэка́рта'], ['πανεπιστήμιο', 'панэписти́мио'],
    ['ρέστα', 'рэ́ста'], ['ψιλά', 'псила́'], ['μπράβο', 'бра́во'], ['μετά', 'мэта́'],
    ['περιπτεράς', 'пэриптэра́с'], ['καφετζής', 'кафэдзи́с'],
    ['Θέλετε τίποτα άλλο;', 'сэ́лэтэ ти́пота а́ло?'], ['Πόσο κάνουν όλα;', 'по́со ка́нун о́ла?'],
    ['Μήπως έχετε ψιλά;', 'ми́пос э́хэтэ псила́?'],
    ['Πω, πω!', 'по, по!'], ['στάδιο', 'ста́зио'], ['μαθητής', 'масити́с'],
    ['πιρούνι', 'пиру́ни'], ['σκύλος', 'ски́лос'],
  ] as const
  const addedKeys = [
    'αρχιτέκτονας', 'ηθοποιός', 'ωραίος', 'άσπρος', 'πουκάμισο', 'κάθε', 'πρωί', 'βλέπω', 'πίνω', 'Θεέ μου!',
    'γράφω', 'τηλεόραση', 'εφημερίδα', 'άσκηση', 'τι', 'ζάχαρη', 'ήλιος', 'ρωτάω', 'ύπνος', 'χρώμα', 'χωρίς',
    'κρεμμύδι', 'δάσκαλος', 'ψάρι', 'τυρί', 'μουστάκι', 'μωρό', 'καναρίνι', 'πλοίο', 'εκκλησία', 'σχολείο',
    'Λονδίνο', 'νομίζω', 'αντίο', 'μισός', 'βιβλιοθήκη', 'τάξη', 'κλειστός', 'διδάσκω', 'ισπανικά', 'μπλούζα',
    'Μαδρίτη', 'παστίτσιο', 'νύχτα', 'παππούς', 'Γερμανός', 'Ισπανός', 'Άγγλος', 'Ρώσος', 'Αλβανός', 'πάρκο',
    'κρέμα', 'αλφάβητο', 'φόρεμα', 'Τρίτη', 'αγόρι', 'δασκάλα', 'Γερμανίδα', 'Ισπανίδα', 'Αγγλίδα', 'Ρωσίδα',
    'Αλβανίδα', 'μαθήτρια',
  ]
  assert.equal(addedKeys.length, 63)
  assert.equal(new Set(addedKeys).size, addedKeys.length)
  const wordsThroughP59 = words.slice(0, 448)
  assert.equal(new Set(wordsThroughP59.map((word) => word.greek)).size, 448)
  const originalKeys = wordsThroughP59.filter((word) => !addedKeys.includes(word.greek)).map((word) => word.greek).sort()
  assert.equal(originalKeys.length, 385)
  assert.equal(createHash('sha256').update(originalKeys.join('\n')).digest('hex'), 'a3895d0de5095be4242c811145798616d6ee35e592d1a6da20d9866c9f3a14a1')
  for (const greek of addedKeys) {
    const word = words.find((item) => item.greek === greek)
    assert.ok(word, greek)
    assert.ok(word.russian.trim(), greek)
    assert.ok(word.transliteration.trim(), greek)
    assert.ok(word.partOfSpeech.length > 0, greek)
    assert.ok(word.examples.length > 0, greek)
    assert.ok(word.examples.every((example) => example.greek.trim() && example.transliteration.trim() && example.russian.trim()), greek)
  }
  for (const [greek, transliteration] of expected) {
    const word = words.find((item) => item.greek === greek)
    assert.ok(word, greek)
    assert.equal(word.transliteration, transliteration, greek)
    assert.ok(word.russian.trim(), greek)
    assert.ok(word.examples.length > 0, greek)
    assert.ok(word.examples.every((example) => example.greek.trim() && example.transliteration.trim() && example.russian.trim()), greek)
  }
})

test('new vocabulary readings use reviewed forms in cards and example phrases', () => {
  const expected = [
    ['αρχιτέκτονας', 'архитэ́ктонас'], ['ηθοποιός', 'исопио́с'], ['Θεέ μου!', 'сэ-э́ му!'],
    ['παστίτσιο', 'пасти́цио'],
  ] as const
  for (const [greek, reading] of expected) {
    const word = words.find((entry) => entry.greek === greek)
    assert.ok(word, greek)
    assert.equal(word.transliteration, reading, greek)
  }
  assert.deepEqual(words.find((entry) => entry.greek === 'αρχιτέκτονας')?.russian, 'архитектор')
  assert.equal(words.find((entry) => entry.greek === 'ηθοποιός')?.russian, 'актёр / актриса (форма одинакова)')
})

test('the 17 revised examples use distinct everyday contexts and checked readings', () => {
  const expected = [
    ['αρχιτέκτονας', 'Ο φίλος μου είναι αρχιτέκτονας.', 'о фи́лос му и́нэ архитэ́ктонас', 'Мой друг — архитектор.'],
    ['δάσκαλος', 'Ο δάσκαλος έχει πολλούς μαθητές.', 'о за́скалос э́хи полу́с маситэ́с', 'У учителя много учеников.'],
    ['μωρό', 'Το μωρό κοιμάται.', 'то моро́ кима́тэ', 'Малыш спит.'],
    ['σχολείο', 'Μαθαίνουμε στο σχολείο.', 'масэ́нумэ сто схоли́о', 'Мы учимся в школе.'],
    ['βιβλιοθήκη', 'Διαβάζω στη βιβλιοθήκη.', 'зява́зо сти вивлиоси́ки', 'Я читаю в библиотеке.'],
    ['παππούς', 'Ο παππούς μου διαβάζει την εφημερίδα.', 'о папу́с му зява́зи тин эфимэри́за', 'Мой дедушка читает газету.'],
    ['Γερμανός', 'Ο Γερμανός μιλάει αγγλικά.', 'о йэрмано́с мила́и англика́', 'Немец говорит по-английски.'],
    ['Ισπανός', 'Ο Ισπανός μιλάει ελληνικά.', 'о испано́с мила́и элиника́', 'Испанец говорит по-гречески.'],
    ['Άγγλος', 'Ο Άγγλος θέλει καφέ.', 'о а́нглос сэ́ли кафэ́', 'Англичанин хочет кофе.'],
    ['Ρώσος', 'Ο Ρώσος αγοράζει ψωμί.', 'о ро́сос агора́зи псоми́', 'Русский покупает хлеб.'],
    ['Αλβανός', 'Ο Αλβανός μένει στην Ελλάδα.', 'о алвано́с мэ́ни стин эла́за', 'Албанец живёт в Греции.'],
    ['αγόρι', 'Το αγόρι παίζει με τον σκύλο.', 'то аго́ри пэ́зи мэ тон ски́ло', 'Мальчик играет с собакой.'],
    ['Γερμανίδα', 'Η Γερμανίδα είναι φίλη μου.', 'и йэрмани́за и́нэ фи́ли му', 'Немка — моя подруга.'],
    ['Ισπανίδα', 'Η Ισπανίδα μαθαίνει ελληνικά.', 'и испани́за масэ́ни элиника́', 'Испанка учит греческий.'],
    ['Αγγλίδα', 'Η Αγγλίδα αγοράζει ένα βιβλίο.', 'и англи́за агора́зи э́на вивли́о', 'Англичанка покупает книгу.'],
    ['Ρωσίδα', 'Η Ρωσίδα θέλει καφέ.', 'и роси́за сэ́ли кафэ́', 'Русская хочет кофе.'],
    ['Αλβανίδα', 'Η Αλβανίδα πίνει νερό.', 'и алвани́за пи́ни нэро́', 'Албанка пьёт воду.'],
  ] as const
  assert.equal(expected.length, 17)
  for (const [greek, phrase, reading, russian] of expected) {
    const example = words.find((entry) => entry.greek === greek)?.examples[0]
    assert.ok(example, greek)
    assert.deepEqual([example.greek, example.transliteration, example.russian], [phrase, reading, russian], greek)
  }
  const addedKeys = new Set([
    'αρχιτέκτονας', 'ηθοποιός', 'ωραίος', 'άσπρος', 'πουκάμισο', 'κάθε', 'πρωί', 'βλέπω', 'πίνω', 'Θεέ μου!',
    'γράφω', 'τηλεόραση', 'εφημερίδα', 'άσκηση', 'τι', 'ζάχαρη', 'ήλιος', 'ρωτάω', 'ύπνος', 'χρώμα', 'χωρίς',
    'κρεμμύδι', 'δάσκαλος', 'ψάρι', 'τυρί', 'μουστάκι', 'μωρό', 'καναρίνι', 'πλοίο', 'εκκλησία', 'σχολείο',
    'Λονδίνο', 'νομίζω', 'αντίο', 'μισός', 'βιβλιοθήκη', 'τάξη', 'κλειστός', 'διδάσκω', 'ισπανικά', 'μπλούζα',
    'Μαδρίτη', 'παστίτσιο', 'νύχτα', 'παππούς', 'Γερμανός', 'Ισπανός', 'Άγγλος', 'Ρώσος', 'Αλβανός', 'πάρκο',
    'κρέμα', 'αλφάβητο', 'φόρεμα', 'Τρίτη', 'αγόρι', 'δασκάλα', 'Γερμανίδα', 'Ισπανίδα', 'Αγγλίδα', 'Ρωσίδα',
    'Αλβανίδα', 'μαθήτρια',
  ])
  assert.equal([...addedKeys].length, 63)
  assert.ok(words.filter((entry) => addedKeys.has(entry.greek)).every((entry) => entry.examples.every((example) => !example.greek.includes('είναι εδώ'))))
})

test('corrected κρέμα, ύπνος, μισός and παστίτσιο entries match their contexts', () => {
  const cream = words.find((entry) => entry.greek === 'κρέμα')
  assert.ok(cream)
  assert.equal(cream.russian, 'крем (например, для кожи); также кремовый десерт')
  assert.equal(cream.category, 'Покупки')
  assert.deepEqual(cream.examples[0], {
    greek: 'Αγοράζω σαμπουάν και κρέμα.',
    transliteration: 'агора́зо самбуа́н кэ крэ́ма',
    russian: 'Я покупаю шампунь и крем.',
  })

  const sleep = words.find((entry) => entry.greek === 'ύπνος')
  assert.ok(sleep)
  assert.deepEqual(sleep.examples[0], { greek: 'Ώρα για ύπνο.', transliteration: 'о́ра я и́пно', russian: 'Пора спать.' })

  const half = words.find((entry) => entry.greek === 'μισός')
  assert.ok(half)
  assert.equal(half.russian, 'половина; половинный: μισός (м. р.), μισή (ж. р.), μισό (ср. р.)')
  assert.equal(half.examples[0].greek, 'Είναι δύο και μισή.')
  assert.equal(half.examples[0].russian, 'Сейчас половина третьего.')

  const pastitsio = words.find((entry) => entry.greek === 'παστίτσιο')
  assert.ok(pastitsio)
  assert.equal(pastitsio.examples[0].russian, 'Пастицио — вкусное блюдо.')
})

test('the three added verb paradigms match independently checked forms and keep the prior 30', () => {
  const originalLemmas = [
    'μένω', 'ξέρω', 'θέλω', 'αρέσω', 'αργώ', 'κάνω', 'περιμένω', 'καταλαβαίνω', 'έχω', 'δουλεύω',
    'είμαι', 'ευχαριστώ', 'παρακαλώ', 'πηγαίνω', 'έρχομαι', 'τρώω', 'πίνω', 'μιλάω', 'βλέπω', 'λέω',
    'παίρνω', 'δίνω', 'γράφω', 'διαβάζω', 'μαθαίνω', 'μπορώ', 'παίζω', 'αγοράζω', 'πληρώνω', 'σπουδάζω',
  ]
  for (const lemma of originalLemmas) assert.ok(verbs.some((verb) => verb.lemma === lemma), lemma)
  const expected = [
    {
      lemma: 'ρωτάω',
      present: ['ρωτάω', 'ρωτάς', 'ρωτά', 'ρωτάμε', 'ρωτάτε', 'ρωτάνε'],
      past: ['ρώτησα', 'ρώτησες', 'ρώτησε', 'ρωτήσαμε', 'ρωτήσατε', 'ρώτησαν'],
      continuous: ['θα ρωτάω', 'θα ρωτάς', 'θα ρωτά', 'θα ρωτάμε', 'θα ρωτάτε', 'θα ρωτάνε'],
      simple: ['θα ρωτήσω', 'θα ρωτήσεις', 'θα ρωτήσει', 'θα ρωτήσουμε', 'θα ρωτήσετε', 'θα ρωτήσουν'],
    },
    {
      lemma: 'νομίζω',
      present: ['νομίζω', 'νομίζεις', 'νομίζει', 'νομίζουμε', 'νομίζετε', 'νομίζουν'],
      past: ['νόμισα', 'νόμισες', 'νόμισε', 'νομίσαμε', 'νομίσατε', 'νόμισαν'],
      continuous: ['θα νομίζω', 'θα νομίζεις', 'θα νομίζει', 'θα νομίζουμε', 'θα νομίζετε', 'θα νομίζουν'],
      simple: ['θα νομίσω', 'θα νομίσεις', 'θα νομίσει', 'θα νομίσουμε', 'θα νομίσετε', 'θα νομίσουν'],
    },
    {
      lemma: 'διδάσκω',
      present: ['διδάσκω', 'διδάσκεις', 'διδάσκει', 'διδάσκουμε', 'διδάσκετε', 'διδάσκουν'],
      past: ['δίδαξα', 'δίδαξες', 'δίδαξε', 'διδάξαμε', 'διδάξατε', 'δίδαξαν'],
      continuous: ['θα διδάσκω', 'θα διδάσκεις', 'θα διδάσκει', 'θα διδάσκουμε', 'θα διδάσκετε', 'θα διδάσκουν'],
      simple: ['θα διδάξω', 'θα διδάξεις', 'θα διδάξει', 'θα διδάξουμε', 'θα διδάξετε', 'θα διδάξουν'],
    },
  ] as const
  for (const reference of expected) {
    const verb = verbs.find((entry) => entry.lemma === reference.lemma)
    assert.ok(verb, reference.lemma)
    assert.deepEqual(verb.forms.present, reference.present, reference.lemma)
    assert.deepEqual(verb.forms.past, reference.past, reference.lemma)
    assert.deepEqual(verb.future.find((tense) => tense.aspect === 'continuous')?.forms, reference.continuous, reference.lemma)
    assert.deepEqual(verb.future.find((tense) => tense.aspect === 'simple')?.forms, reference.simple, reference.lemma)
    assert.equal(verbs.filter((entry) => entry.lemma === reference.lemma).length, 1, reference.lemma)
  }
})

test('three shop expressions have contextual examples rather than echoing their headwords', () => {
  const expected = [
    {
      greek: 'Θέλετε τίποτα άλλο;',
      example: 'Ο περιπτεράς δίνει το πακέτο τσιγάρα. Θέλετε τίποτα άλλο;',
      transliteration: 'о пэриптэра́с зи́ни то пакэ́то цига́ра. сэ́лэтэ ти́пота а́ло?',
      russian: 'Киоскёр передаёт пачку сигарет. Хотите что-нибудь ещё?',
    },
    {
      greek: 'Πόσο κάνουν όλα;',
      example: 'Αγοράζω ένα πακέτο τσιγάρα και μία τηλεκάρτα. Πόσο κάνουν όλα;',
      transliteration: 'агора́зо э́на пакэ́то цига́ра кэ ми́а тилэка́рта. по́со ка́нун о́ла?',
      russian: 'Я покупаю пачку сигарет и телефонную карту. Сколько всё вместе стоит?',
    },
    {
      greek: 'Μήπως έχετε ψιλά;',
      example: 'Ο περιπτεράς δεν έχει ρέστα. Μήπως έχετε ψιλά;',
      transliteration: 'о пэриптэра́с зэн э́хи рэ́ста. ми́пос э́хэтэ псила́?',
      russian: 'У киоскёра нет сдачи. У вас случайно есть мелочь?',
    },
  ]

  for (const expectedExample of expected) {
    const card = words.find((item) => item.greek === expectedExample.greek)
    assert.ok(card, expectedExample.greek)
    assert.equal(card.examples.length, 1, expectedExample.greek)
    assert.notEqual(card.examples[0]!.greek, card.greek)
    assert.deepEqual(card.examples[0], {
      greek: expectedExample.example,
      transliteration: expectedExample.transliteration,
      russian: expectedExample.russian,
    })
  }
})

test('new textbook verbs match independently checked present, aorist, and future reference forms', () => {
  const reference = [
    {
      lemma: 'αγοράζω',
      present: ['αγοράζω', 'αγοράζεις', 'αγοράζει', 'αγοράζουμε', 'αγοράζετε', 'αγοράζουν'],
      past: ['αγόρασα', 'αγόρασες', 'αγόρασε', 'αγοράσαμε', 'αγοράσατε', 'αγόρασαν'],
      continuous: ['θα αγοράζω', 'θα αγοράζεις', 'θα αγοράζει', 'θα αγοράζουμε', 'θα αγοράζετε', 'θα αγοράζουν'],
      simple: ['θα αγοράσω', 'θα αγοράσεις', 'θα αγοράσει', 'θα αγοράσουμε', 'θα αγοράσετε', 'θα αγοράσουν'],
    },
    {
      lemma: 'πληρώνω',
      present: ['πληρώνω', 'πληρώνεις', 'πληρώνει', 'πληρώνουμε', 'πληρώνετε', 'πληρώνουν'],
      past: ['πλήρωσα', 'πλήρωσες', 'πλήρωσε', 'πληρώσαμε', 'πληρώσατε', 'πλήρωσαν'],
      continuous: ['θα πληρώνω', 'θα πληρώνεις', 'θα πληρώνει', 'θα πληρώνουμε', 'θα πληρώνετε', 'θα πληρώνουν'],
      simple: ['θα πληρώσω', 'θα πληρώσεις', 'θα πληρώσει', 'θα πληρώσουμε', 'θα πληρώσετε', 'θα πληρώσουν'],
    },
    {
      lemma: 'σπουδάζω',
      present: ['σπουδάζω', 'σπουδάζεις', 'σπουδάζει', 'σπουδάζουμε', 'σπουδάζετε', 'σπουδάζουν'],
      past: ['σπούδασα', 'σπούδασες', 'σπούδασε', 'σπουδάσαμε', 'σπουδάσατε', 'σπούδασαν'],
      continuous: ['θα σπουδάζω', 'θα σπουδάζεις', 'θα σπουδάζει', 'θα σπουδάζουμε', 'θα σπουδάζετε', 'θα σπουδάζουν'],
      simple: ['θα σπουδάσω', 'θα σπουδάσεις', 'θα σπουδάσει', 'θα σπουδάσουμε', 'θα σπουδάσετε', 'θα σπουδάσουν'],
    },
  ]
  for (const expected of reference) {
    const verb = verbs.find((item) => item.lemma === expected.lemma)
    assert.ok(verb, expected.lemma)
    assert.deepEqual(verb.forms.present, expected.present)
    assert.deepEqual(verb.forms.past, expected.past)
    assert.deepEqual(verb.future.find((tense) => tense.aspect === 'continuous')?.forms, expected.continuous)
    assert.deepEqual(verb.future.find((tense) => tense.aspect === 'simple')?.forms, expected.simple)
    assert.equal(verb.pastLabel, 'Прошедшее (аорист)')
  }
})

test('P65/W31 adds the reviewed cards and preserves the previous progress keys', () => {
  const tagsByLemma = {
    particle: [
      'μάλιστα',
    ],
    noun: [
      'μονόκλινο', 'δίκλινο', 'τρίκλινο', 'κρεβάτι', 'όροφος', 'σαββατοκύριακο', 'ψυγείο', 'πρωινό',
      'κλειδί', 'υπάλληλος', 'γραφείο', 'Πειραιάς', 'νούμερο', 'παντελόνι', 'πουλόβερ', 'φούστα',
      'μαντήλι', 'παπούτσι', 'ζώνη', 'τιμή', 'ναός', 'δώρο', 'κεφτές', 'τραγούδι',
      'άγαλμα', 'άνθρωπος', 'εστιατόριο', 'παραλία', 'πόλη',
    ],
    adjective: [
      'ζεστός', 'γαλάζιος', 'μαύρος', 'κίτρινος', 'πράσινος', 'κόκκινος', 'μοβ', 'μπλε',
      'νέος', 'πλούσιος', 'κρύος', 'καινούργιος', 'αστείος', 'ψηλός', 'κοντός', 'αρχαίος',
      'μέτριος', 'νόστιμος', 'κουρασμένος', 'παλιός', 'κινέζικος',
    ],
    adverb: [
      'φυσικά',
    ],
    numeral: [
      'πρώτος', 'δεύτερος', 'τρίτος', 'τέταρτος', 'πέμπτος',
    ],
    expression: [
      'καφέ χρώμα',
    ],
    verb: [
      'δίνω', 'ανεβαίνω',
    ],
  } as const
  const addedKeys = Object.values(tagsByLemma).flat()
  const previousKeys = words.slice(0, 448).map((word) => word.greek).sort()
  assert.equal(createHash('sha256').update(previousKeys.join('\n')).digest('hex'), '7ebff34017b7785172c0ec6b8a83adf1ed616c895ccc1697f7edb4bebf25d67f')
  const added = words.slice(448, 508)
  assert.equal(addedKeys.length, 60)
  assert.deepEqual(added.map((word) => word.greek).sort(), [...addedKeys].sort())
  assert.deepEqual(validateVocabularyData(), [])
  for (const [tag, lemmas] of Object.entries(tagsByLemma)) {
    for (const lemma of lemmas) {
      const card = added.find((word) => word.greek === lemma)
      assert.ok(card, lemma)
      assert.deepEqual(card.partOfSpeech, [tag], lemma)
      assert.ok(card.examples.length > 0, lemma)
      assert.equal(canonicalWordId(lemma), lemma)
      if (lemma !== 'μοβ' && lemma !== 'μπλε') assert.match(card.transliteration.normalize('NFD'), /\u0301/u, lemma)
    }
  }
  for (const form of ['καφέ', 'μωβ', 'μαύρο', 'κόκκινη', 'παπούτσια', 'κεφτέδες']) {
    assert.ok(!words.some((word) => word.greek === form), form)
  }
})

test('P65/W31 retains the reviewed readings of headwords and their inflected examples', () => {
  const reference = [
    ['δίκλινο', 'зи́клино', 'то зи́клино э́хи зи́о крэва́тья'],
    ['δεύτερος', 'зэ́фтэрос', 'ти зэ́фтэри мэ́ра па́мэ сти са́ласа'],
    ['παπούτσι', 'папу́ци', 'та папу́цья му и́нэ микра́'],
    ['ζεστός', 'зэсто́с', 'сэ́ло зэсти́ су́па'],
    ['μέτριος', 'мэ́триос', 'э́нан элинико́ кафэ́ мэ́трио, паракало́'],
    ['κεφτές', 'кэфтэ́с', 'сэ́ло кэфтэ́зэс мэ пата́тэс'],
    ['κουρασμένος', 'куразмэ́нос', 'и́мэ куразмэ́ни мэта́ ти зулья́'],
    ['ανεβαίνω', 'анэвэ́но', 'анэвэ́но стон зэ́фтэро о́рофо мэ та по́зья'],
  ]
  for (const [lemma, reading, exampleReading] of reference) {
    const card = words.find((word) => word.greek === lemma)
    assert.ok(card, lemma)
    assert.equal(card.transliteration, reading, lemma)
    assert.equal(card.examples[0].transliteration, exampleReading, lemma)
  }
})

test('T5 adapts all P65/W31 cards and recognizes the reviewed matching conflict', () => {
  const pairs = adaptWordsToTrainerPairs(words)
  assert.equal(pairs.length, words.length)
  const previousKeys = new Set(words.slice(0, 508).map(({ greek }) => greek))
  for (const word of words.slice(448, 508)) {
    const pair = pairs.find((entry) => entry.id === 'dictionary:' + word.greek)
    assert.ok(pair, word.greek)
    assert.equal(pair.answer, word.greek)
    assert.equal(pair.prompt, word.russian)
    const conflicts = pairs.filter((other) => other !== pair && previousKeys.has(other.answer) && areVocabularyPairsAmbiguous(pair, other)).map((other) => other.answer)
    assert.deepEqual(conflicts, word.greek === 'νέος' ? ['καινούργιος'] : word.greek === 'καινούργιος' ? ['νέος'] : [], word.greek)
  }
})

test('P65/W31 clothing examples use a present-tense translation and the lesson price question', () => {
  const pullover = words.find((word) => word.greek === 'πουλόβερ')
  assert.deepEqual(pullover?.examples[0], {
    greek: 'Φοράω πουλόβερ γιατί κάνει κρύο.',
    transliteration: 'фора́о пуло́вэр яти́ ка́ни кри́о',
    russian: 'Я в свитере, потому что холодно.',
  })

  const skirt = words.find((word) => word.greek === 'φούστα')
  assert.deepEqual(skirt?.examples[0], {
    greek: 'Πόσο κάνει αυτή η φούστα;',
    transliteration: 'по́со ка́ни афти́ и фу́ста?',
    russian: 'Сколько стоит эта юбка?',
  })
})

test('P65/W31 adds the independently checked ανεβαίνω paradigm without replacing a verb', () => {
  const previousLemmas = verbs.slice(0, 33).map((verb) => verb.lemma).sort()
  assert.equal(createHash('sha256').update(previousLemmas.join('\n')).digest('hex'), '4327d2af31e6a89c0be2170a116ed4cc3b0c3bbd9a9d650605f40d915ebf6430')
  assert.deepEqual(validateVerbData(), [])
  const verb = verbs.find((entry) => entry.lemma === 'ανεβαίνω')
  assert.ok(verb)
  // Neurolingo Lexiscope, active voice and the two aspect stems.
  assert.deepEqual(verb.forms.present, ['ανεβαίνω', 'ανεβαίνεις', 'ανεβαίνει', 'ανεβαίνουμε', 'ανεβαίνετε', 'ανεβαίνουν'])
  assert.deepEqual(verb.forms.past, ['ανέβηκα', 'ανέβηκες', 'ανέβηκε', 'ανεβήκαμε', 'ανεβήκατε', 'ανέβηκαν'])
  assert.deepEqual(verb.future.find((tense) => tense.aspect === 'continuous')?.forms,
    ['θα ανεβαίνω', 'θα ανεβαίνεις', 'θα ανεβαίνει', 'θα ανεβαίνουμε', 'θα ανεβαίνετε', 'θα ανεβαίνουν'])
  assert.deepEqual(verb.future.find((tense) => tense.aspect === 'simple')?.forms,
    ['θα ανέβω', 'θα ανέβεις', 'θα ανέβει', 'θα ανέβουμε', 'θα ανέβετε', 'θα ανέβουν'])
  assert.match(verb.note ?? '', /θα ανεβώ/u)
  assert.deepEqual(words.find((word) => word.greek === verb.lemma)?.partOfSpeech, ['verb'])
})

test('P73/W34 preserves all 508 keys and adds reviewed vocabulary with examples to the dictionary and T5', () => {
  const priorKeys = words.slice(0, 508).map((word) => word.greek).sort()
  assert.equal(createHash('sha256').update(priorKeys.join('\n')).digest('hex'), '29b18e81dfac47ab204f247f3309d7b7462c21828a5d2841de7c50dc29ddb33d')

  const reviewedKeys = [
    ...Object.keys(p73VerbReference),
    'επάνω', 'κάτω', 'μέσα', 'έξω', 'μακριά', 'παρακάτω', 'ευθεία', 'απέναντι', 'τετράγωνο', 'γωνία', 'οδός', 'λεωφόρος',
    'γρήγορα', 'όμως', 'ακριβώς', 'πάλι', 'ευχαριστημένος', 'σούπερ μάρκετ', 'ωχ',
    'κύριος', 'πρόταση', 'πρόσωπο', 'Ποιον θέλετε, παρακαλώ;',
    'σακάκι', 'καπέλο', 'ροζ', 'πάπια', 'παπί', 'πέτρα',
    'μαζί', 'πάρα πολύ', 'φέτα', 'ντοματοσαλάτα', 'λουλούδι', 'τηγανητός', 'χωριάτικος', 'αρνάκι', 'φρικασέ',
    'μοσχάρι', 'κοκκινιστός', 'λουκάνικο', 'μετρό', 'ωραία', 'οδηγός', 'δεσποινίς', 'ούτε', 'έλα',
    'κατάστημα', 'τζιν', 'διάλογος', 'λέξη', 'ερώτηση', 'απάντηση',
    'εβδομάδα', 'Δευτέρα', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'μεσημέρι', 'απόγευμα', 'βράδυ',
    'δουλειά', 'τάβλι', 'έργο', 'σε', 'για',
  ]
  const newCards = words.slice(508, 587)
  assert.deepEqual(newCards.map((word) => word.greek).sort(), reviewedKeys.sort())
  assert.deepEqual(validateVocabularyData(), [])

  const dictionaryPairIds = new Set(adaptWordsToTrainerPairs(words).map((pair) => pair.id))
  for (const word of newCards) {
    assert.ok(dictionaryPairIds.has('dictionary:' + word.greek), word.greek)
    assert.ok(word.examples.length, word.greek)
    assert.match(word.transliteration, /\p{Script=Cyrillic}/u)
    for (const example of word.examples) {
      assert.match(example.greek, /\p{Script=Greek}/u)
      assert.match(example.transliteration, /\p{Script=Cyrillic}/u)
      assert.match(example.russian, /\p{Script=Cyrillic}/u)
    }
  }

  const byWord = new Map(words.map((word) => [word.greek, word]))
  for (const weekday of ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή']) {
    const card = byWord.get(weekday)
    assert.deepEqual(card?.partOfSpeech, ['noun'], weekday)
    assert.equal(card?.category, 'Дни недели', weekday)
  }
  assert.deepEqual(byWord.get('σε')?.partOfSpeech, ['preposition', 'pronoun'])
  assert.ok(byWord.get('σε')?.examples.some((example) => example.greek === 'Σε περιμένω έξω.'))
  const day = byWord.get('μέρα')
  assert.equal(day?.russian, 'день (также ημέρα)')
  assert.deepEqual(day.examples.find((example) => example.greek.includes(' ημέρα ')), {
    greek: 'Την πρώτη ημέρα μένουμε στο ξενοδοχείο.',
    transliteration: 'тин про́ти имэ́ра мэ́нумэ сто ксэнозохи́о',
    russian: 'В первый день мы остаёмся в гостинице.',
  })

  const go = byWord.get('πηγαίνω')
  assert.equal(go?.russian, 'идти / ехать (в настоящем также πάω)')
  assert.deepEqual(go.examples.find((example) => example.greek.startsWith('Πάμε ')), {
    greek: 'Πάμε με το λεωφορείο στο κέντρο.',
    transliteration: 'па́мэ мэ то лэофори́о сто кэ́ндро',
    russian: 'Мы едем на автобусе в центр.',
  })

  assert.ok(!words.slice(0, 587).some(({ greek }) => greek === 'πάω'))
  for (const alternative of ['ημέρα', 'πάνω', 'σούπερ-μάρκετ', 'τηγανητή', ...Object.values(p73PresentAlternatives).map(([lemma]) => lemma)]) {
    assert.ok(!byWord.has(alternative), alternative)
  }
})

test('P73/W34 preserves the 34 previous verb keys and matches reviewed paradigms in all four rows', () => {
  assert.equal(verbs.length, 55)
  const priorLemmas = verbs.slice(0, 34).map((verb) => verb.lemma).sort()
  assert.equal(createHash('sha256').update(priorLemmas.join('\n')).digest('hex'), '05f63a3de109904e7bf051ed2b87761a863362b67a32b54e423d1b72c5c00e7d')
  assert.deepEqual(validateVerbData(), [])
  assert.deepEqual(verbs.slice(34, 47).map((verb) => verb.lemma).sort(), Object.keys(p73VerbReference).sort())

  for (const [lemma, [present, aorist, perfective]] of Object.entries(p73VerbReference)) {
    const verb = verbs.find((entry) => entry.lemma === lemma)
    assert.ok(verb, lemma)
    assert.equal(verb.pastLabel, 'Прошедшее (аорист)', lemma)
    assert.deepEqual(verb.forms.present, present.split(' '), lemma)
    assert.deepEqual(verb.forms.past, aorist.split(' '), lemma)
    assert.deepEqual(verb.future.map(({ aspect, forms }) => [aspect, forms]), [
      ['continuous', present.split(' ').map((form) => 'θα ' + form)],
      ['simple', perfective.split(' ').map((form) => 'θα ' + form)],
    ], lemma)
    assert.deepEqual(words.find((word) => word.greek === lemma)?.partOfSpeech, ['verb'], lemma)
    for (const variant of p73PresentAlternatives[lemma] ?? []) {
      assert.ok(verb.note?.match(new RegExp('(?:^|[^\\p{L}])' + variant + '(?=$|[^\\p{L}])', 'u')), variant)
    }
  }
  assert.match(verbs.find((verb) => verb.lemma === 'κατεβαίνω')?.note ?? '', /θα κατεβώ/u)
  assert.match(verbs.find((verb) => verb.lemma === 'πηγαίνω')?.note ?? '', /πάω, πας, πάει, πάμε, πάτε, πάνε \(или παν\)/u)
  assert.ok(!verbs.some((verb) => verb.lemma === 'πάω' || verb.lemma === 'έλα'))
})

const p84AppendedExamples = new Map([
  ['πού', { greek: 'Πού πας;', transliteration: 'пу́ пас?', russian: 'Куда ты идёшь?' }],
  ['ακριβώς', { greek: 'Το τρένο φεύγει στις έξι ακριβώς.', transliteration: 'то трэ́но фэ́вйи стис э́кси акриво́с', russian: 'Поезд отправляется ровно в шесть.' }],
  ['ώρα', { greek: 'Τι ώρα φεύγει το λεωφορείο;', transliteration: 'ти о́ра фэ́вйи то лэофори́о?', russian: 'Во сколько отправляется автобус?' }],
  ['λεπτό', { greek: 'Το λεωφορείο φεύγει σε πέντε λεπτά.', transliteration: 'то лэофори́о фэ́вйи сэ пэ́ндэ лэпта́', russian: 'Автобус отправляется через пять минут.' }],
  ['λέω', { greek: 'Λέω «καλημέρα» στη φίλη μου.', transliteration: 'лэ́о калимэ́ра сти фи́ли му', russian: 'Я говорю подруге «доброе утро».' }],
  ['παρακαλώ', { greek: '— Ευχαριστώ πολύ! — Παρακαλώ!', transliteration: 'эфхаристо́ поли́ — паракало́', russian: '— Большое спасибо! — Не за что!' }],
])

function wordBeforeP84(word: (typeof words)[number]) {
  if (!p84AppendedExamples.has(word.greek)) return word
  assert.deepEqual(word.examples.at(-1), p84AppendedExamples.get(word.greek), word.greek)
  return { ...word, russian: word.greek === 'πού' ? 'где?' : word.russian, examples: word.examples.slice(0, -1) }
}

test('P81/W35 preserves previous word order and contents and adds the reviewed cards', () => {
  const previous = words.slice(0, 587)
  const previousWords = previous.filter(({ greek }) => greek !== 'μπάνιο').map(wordBeforeP84)
  assert.equal(createHash('sha256').update(JSON.stringify(previous.map(({ greek }) => greek))).digest('hex'),
    '0e95d4a75682083501dbaf4218accce0cf6428abea9dc2aa5770a377c2e30b6b')
  assert.equal(createHash('sha256').update(JSON.stringify(previousWords)).digest('hex'),
    'de4134a607d13da2169433eb46e2132d1774acea19bdaed5bae062f1965f1fea')

  const reviewedKeys = [
    'φωνήεν', 'πάντα', 'μόνος', 'τηλεφώνημα', 'φιλότιμος', 'όταν', 'πότε', 'διαλέγω', 'σωστός',
    'σερβιτόρος', 'πρώτα', 'προσεκτικά', 'έπειτα', 'απαντάω', 'όλος', 'στρώνω', 'βάζω', 'αλάτι',
    'πιπέρι', 'φρούτο', 'τηλεφωνάω', 'σκηνή', 'παίζω', 'ποτέ', 'οικογένεια', 'ηλιοθεραπεία',
    'παρέα', 'τρώω', 'φρέσκος', 'καλαμάρι', 'χταπόδι', 'ψητός', 'βόλτα', 'βάρκα', 'ακούω',
    'κάπου κάπου', 'γυρίζω', 'γενέθλια', 'όνομα', 'ταξιδεύω', 'μπάλα',
  ]
  const added = words.slice(previous.length, 628)
  assert.deepEqual(added.map(({ greek }) => greek), reviewedKeys)
  assert.deepEqual(validateVocabularyData(), [])
  const existingCategories = new Set(previous.map(({ category }) => category))
  const previousKeys = new Set(previous.map(({ greek }) => greek.normalize('NFC').toLocaleLowerCase('el')))
  const dictionaryPairIds = new Set(adaptWordsToTrainerPairs(words).map(({ id }) => id))
  for (const card of added) {
    assert.equal(card.greek, card.greek.normalize('NFC'))
    assert.ok(!previousKeys.has(card.greek.toLocaleLowerCase('el')), card.greek)
    assert.ok(existingCategories.has(card.category), card.greek)
    assert.ok(dictionaryPairIds.has('dictionary:' + card.greek), card.greek)
    assert.match(card.russian, /\p{Script=Cyrillic}/u)
    assert.match(card.transliteration, /\p{Script=Cyrillic}/u)
    assert.ok(card.examples.length > 0, card.greek)
    for (const example of card.examples) {
      assert.match(example.greek, /\p{Script=Greek}/u)
      assert.match(example.russian, /\p{Script=Cyrillic}/u)
      assert.match(example.transliteration, /\p{Script=Cyrillic}/u)
    }
  }

  const bath = previous.find(({ greek }) => greek === 'μπάνιο')!
  assert.equal(bath.russian, 'ванная комната / купание')
  assert.equal(bath.transliteration, 'ба́нио')
  assert.equal(bath.category, 'Дом')
  assert.deepEqual(bath.partOfSpeech, ['noun'])
  assert.deepEqual(bath.examples, [
    { greek: 'Το μπάνιο είναι εδώ.', transliteration: 'то ба́нио и́нэ эзо́', russian: 'Ванная комната здесь.' },
    { greek: 'Το πρωί κάνουμε μπάνιο στη θάλασσα.', transliteration: 'то прои́ ка́нумэ ба́нио сти са́ласа', russian: 'Утром мы купаемся в море.' },
  ])
  const byGreek = new Map(added.map(card => [card.greek, card]))
  assert.ok(byGreek.get('ποτέ')?.examples.some(({ greek }) => greek.startsWith('Δεν ') && greek.includes('ποτέ')))
  assert.ok(byGreek.get('ποτέ')?.examples.some(({ greek }) => greek.includes('ποτέ') && greek.endsWith(';')))
  assert.ok(byGreek.get('γενέθλια')?.examples.some(({ greek }) => greek.includes('τα γενέθλια')))
})

test('P81/W35 presents verb variants in examples and tags adjectival and pronominal uses', () => {
  const byGreek = new Map(words.map(card => [card.greek, card]))
  const variants = [
    {
      key: 'απαντάω',
      meaning: 'отвечать',
      examples: [
        { greek: 'Απαντώ στην ερώτηση του δασκάλου.', transliteration: 'апандо́ стин эро́тиси ту заска́лу', russian: 'Я отвечаю на вопрос учителя.' },
        { greek: 'Η Μαρία δεν απαντάει στο τηλέφωνο.', transliteration: 'и мари́а зэн апанда́и сто тилэ́фоно', russian: 'Мария не отвечает на звонок.' },
      ],
    },
    {
      key: 'τηλεφωνάω',
      meaning: 'звонить по телефону',
      examples: [
        { greek: 'Τηλεφωνώ στη μητέρα μου κάθε Κυριακή.', transliteration: 'тилэфоно́ сти митэ́ра му ка́сэ кирьяки́', russian: 'Я звоню маме каждое воскресенье.' },
        { greek: 'Η φίλη μου μού τηλεφωνάει το βράδυ.', transliteration: 'и фи́ли му му́ тилэфона́и то вра́зи', russian: 'Подруга звонит мне вечером.' },
      ],
    },
  ]
  for (const { key, meaning, examples } of variants) {
    const card = byGreek.get(key)!
    assert.equal(card.russian, meaning)
    assert.deepEqual(card.examples, examples)
  }

  const alone = byGreek.get('μόνος')!
  assert.equal(alone.russian, 'один (без компании) / в одиночку')
  assert.equal(alone.category, 'Прилагательные')
  assert.deepEqual(alone.partOfSpeech, ['adjective', 'pronoun'])

  const whole = byGreek.get('όλος')!
  assert.equal(whole.russian, 'весь / целый; всё (ср. р., мн. ч.)')
  assert.equal(whole.category, 'Количество')
  assert.deepEqual(whole.partOfSpeech, ['adjective', 'pronoun'])
  assert.deepEqual(whole.examples[1], { greek: 'Όλα είναι έτοιμα.', transliteration: 'о́ла и́нэ э́тима', russian: 'Всё готово.' })
})

test('P84/W39 appends reviewed vocabulary and preserves the existing word bank', () => {
  const previous = words.slice(0, 628)
  assert.equal(createHash('sha256').update(JSON.stringify(previous.map(wordBeforeP84))).digest('hex'),
    'f9169dd17cfd5f80c9e142fec1e386db457065f2ab3e2add3050389d967fba6a')
  assert.equal(words.length, 664)
  assert.deepEqual(validateVocabularyData(), [])

  const added = words.slice(previous.length)
  assert.deepEqual(added.map(({ greek }) => greek), [
    'επίσης', 'όρεξη', 'Καλή εβδομάδα!', 'Καλό σαββατοκύριακο!', 'Καλό μήνα!', 'Καλή όρεξη!',
    'Τι ώρα είναι;', 'παρά', 'τέταρτο', 'ανοίγω', 'κλείνω', 'αρχίζω', 'τελειώνω', 'π.μ.', 'μ.μ.',
    'πεντέμισι', 'μεσάνυχτα', 'πάω', 'φταίω', 'συχνά', 'κλαίω', 'κλασικός', 'μοντέρνος', 'μητρόπολη',
    'όπερα', 'ή', 'Μου δίνετε …, παρακαλώ;', 'παγωμένος', 'διεύθυνση', 'κατάλογος', 'τόνος',
    'Για πού;', 'Πόσο κάνουν;', 'κλίνω', 'μέλι', 'γεια σας',
  ])

  const existingCategories = new Set(previous.map(({ category }) => category))
  const oneExample = new Set([
    'Καλή εβδομάδα!', 'Καλό σαββατοκύριακο!', 'Καλό μήνα!', 'Καλή όρεξη!',
    'Τι ώρα είναι;', 'π.μ.', 'μ.μ.', 'Για πού;', 'Πόσο κάνουν;',
  ])
  const pairIds = new Set(adaptWordsToTrainerPairs(words).map(({ id }) => id))
  for (const card of added) {
    assert.equal(card.greek, card.greek.normalize('NFC'))
    assert.ok(existingCategories.has(card.category), card.greek)
    assert.ok(pairIds.has('dictionary:' + card.greek), card.greek)
    assert.match(card.russian, /\p{Script=Cyrillic}/u)
    assert.match(card.transliteration, /\p{Script=Cyrillic}/u)
    assert.equal(card.examples.length, oneExample.has(card.greek) ? 1 : 2, card.greek)
    for (const example of card.examples) {
      assert.match(example.greek, /\p{Script=Greek}/u)
      assert.match(example.russian, /\p{Script=Cyrillic}/u)
      assert.match(example.transliteration, /\p{Script=Cyrillic}/u)
    }
  }

  const byGreek = new Map(words.map(card => [card.greek, card]))
  assert.equal(byGreek.get('πού')?.russian, 'где? / куда?')
  assert.deepEqual(byGreek.get('τέταρτο')?.partOfSpeech, ['noun'])
  assert.deepEqual(byGreek.get('τέταρτος')?.partOfSpeech, ['numeral'])
  assert.deepEqual(byGreek.get('παρά')?.partOfSpeech, ['preposition'])
  assert.deepEqual(byGreek.get('ή')?.partOfSpeech, ['conjunction'])
  assert.match(byGreek.get('μεσάνυχτα')?.examples[0]?.greek ?? '', /τα μεσάνυχτα/u)
  assert.equal(byGreek.get('π.μ.')?.transliteration, 'про мэсимври́ас')
  assert.equal(byGreek.get('μ.μ.')?.transliteration, 'мэта́ мэсимври́ан')
  assert.notEqual(byGreek.get('πότε')?.russian, byGreek.get('ποτέ')?.russian)
})

test('P84/W39 distinguishes canonical key duplicates from spelling review candidates', () => {
  const keys = words.map(({ greek }) => greek)
  const canonicalKey = (key: string) => key.normalize('NFC')
  const formattingKey = (key: string) => canonicalKey(key).toLocaleLowerCase('el').replace(/[\p{P}\s]/gu, '')
  const unmarkedKey = (key: string) => formattingKey(key).normalize('NFD').replace(/\p{M}/gu, '')
  const collisions = (keys: string[], keyOf: (key: string) => string) =>
    [...Map.groupBy(keys, keyOf).values()].filter(group => group.length > 1)

  assert.deepEqual(collisions(keys, canonicalKey), [])
  assert.deepEqual(collisions(keys, formattingKey), [])
  // Changes to the reviewed list require checking meaning, not changing the keys.
  assert.deepEqual(collisions(keys, unmarkedKey), [['πότε', 'ποτέ']])

  const distinctWords = [['πότε', 'ποτέ'], ['πού', 'που'], ['ή', 'η'], ['παϊδάκι', 'παιδάκι']]
  for (const pair of distinctWords) {
    assert.deepEqual(collisions(pair, canonicalKey), [])
    assert.deepEqual(collisions(pair, formattingKey), [])
    assert.deepEqual(collisions(pair, unmarkedKey), [pair])
  }

  const unicodeVariants = ['πού', 'πού'.normalize('NFD')]
  assert.notEqual(unicodeVariants[0], unicodeVariants[1])
  assert.deepEqual(collisions(unicodeVariants, canonicalKey), [unicodeVariants])

  const formattingVariants = ['Για πού;', 'για πού']
  assert.deepEqual(collisions(formattingVariants, canonicalKey), [])
  assert.deepEqual(collisions(formattingVariants, formattingKey), [formattingVariants])
})
