import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { createMemoryHistory, createRouter } from 'vue-router'
import { trainerRoutes } from '../src/data/trainers/routes.ts'
import { clockReadOptions, generateClockQuestions, initialClockPosition, supportedClockMinutes } from '../src/lib/trainers/clockTime/generator.ts'
import { CLOCK_HISTORY_LIMIT, CLOCK_HISTORY_KEY, emptyClockHistory, loadClockHistory, rememberClockQuestion, saveClockHistory } from '../src/lib/trainers/clockTime/history.ts'
import { advanceClockSession, checkClockAnswer, clockResults, currentClockItem, selectClockAnswer, startClockSession } from '../src/lib/trainers/clockTime/session.ts'
import { explainClockTime, formatClockTime, getClockAngles, greekClockAlternatives, greekClockTime, russianClockTime } from '../src/lib/trainers/clockTime/time.ts'
import { CLOCK_MECHANICS, type ClockMode } from '../src/lib/trainers/clockTime/types.ts'
import { clockReference, eventReference } from './fixtures/clockTimeReference.ts'

function seeded(seed: number) {
  let state = seed
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32
}

test('T11 uses the literal Greek reference and correct hands at all 144 positions', () => {
  assert.equal(clockReference.length, 144)
  assert.deepEqual(supportedClockMinutes({ level: 'full' }), clockReference.map(({ time }) => time))
  for (const [index, { time, greek, event }] of clockReference.entries()) {
    assert.equal(greekClockTime(time), greek, String(time))
    assert.equal(greekClockTime(time, true), event, String(time))
    const { hour, minute } = getClockAngles(time)
    assert.equal(hour, index * 2.5)
    assert.equal(minute, (index % 12) * 30)
  }
  assert.equal(greekClockTime(715), 'δώδεκα παρά πέντε')
  assert.equal(greekClockTime(55), 'μία παρά πέντε')
  assert.equal(greekClockTime(825, true), 'στις δύο παρά τέταρτο')
  assert.equal(greekClockTime(45, true), 'στη μία παρά τέταρτο')
  assert.equal(formatClockTime(0), '12:00')
  assert.equal(formatClockTime(1110, true), '18:30')
  assert.equal(russianClockTime(225), 'без четверти четыре')
  assert.match(explainClockTime(350), /6:00.*10/u)
  assert.deepEqual(greekClockAlternatives(90), ['μιάμιση'])
  assert.deepEqual(greekClockAlternatives(150), ['δυόμισι'])
  assert.deepEqual(greekClockAlternatives(330), ['πεντέμισι'])
  assert.deepEqual(greekClockAlternatives(225), ['τρεις και σαράντα πέντε'])
})

test('T11 uses numeric local time across time zones', () => {
  const file = pathToFileURL(process.cwd() + '/src/lib/trainers/clockTime/time.ts').href
  const code = `import { getClockAngles, greekClockTime } from '${file}'; console.log(JSON.stringify([getClockAngles(715), greekClockTime(715, true)]))`
  const report = (zone: string) => execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', code],
    { encoding: 'utf8', env: { ...process.env, TZ: zone } })
  assert.equal(report('Asia/Nicosia'), report('America/Los_Angeles'))
})

const hourOf = (time: number) => Math.floor(time / 60)
const minutesOf = (time: number) => time % 60
function readPhraseParts(time: number) {
  const [namedHour, ...minutes] = clockReference[time / 5]!.greek.split(' ')
  return { namedHour, construction: minutes.join(' ') }
}

function hasHourAndMinuteContrast(correct: number, options: readonly number[]) {
  const wrong = options.filter(time => time !== correct)
  const target = readPhraseParts(correct)
  const phrases = wrong.map(readPhraseParts)
  return phrases.some(phrase => phrase.namedHour === target.namedHour && phrase.construction !== target.construction) &&
    phrases.some(phrase => phrase.namedHour !== target.namedHour && phrase.construction === target.construction) &&
    wrong.some(time => hourOf(time) === hourOf(correct) && minutesOf(time) !== minutesOf(correct))
}

test('T11 initial positions cover the allowed set without encoding the target hour or minutes', () => {
  for (const level of ['basic', 'full'] as const) {
    const allowed = supportedClockMinutes({ level })
    for (const target of allowed) {
      // Draw once from the middle of every possible random interval.
      const outputs = new Set(allowed.slice(1).map((_, index) =>
        initialClockPosition(target, allowed, () => (index + 0.5) / (allowed.length - 1))))
      assert.deepEqual(outputs, new Set(allowed.filter(time => time !== target)))
      assert.equal(new Set([...outputs].map(hourOf)).size, 12)
      assert.ok(new Set([...outputs].map(minutesOf)).size >= 7)
    }
    const settings = { mode: 'set', level } as const
    const make = (seed: number) => generateClockQuestions(settings, emptyClockHistory(), seeded(seed))
    const initialsByTarget = new Map<number, Set<number>>()
    for (let seed = 0; seed < 180; seed++) {
      const session = make(seed)
      assert.deepEqual(session, make(seed))
      for (const item of session) {
        assert.equal(item.mechanic, 'set')
        const initials = initialsByTarget.get(item.minute) ?? new Set<number>()
        initials.add(item.initial)
        initialsByTarget.set(item.minute, initials)
      }
    }
    assert.equal(initialsByTarget.size, allowed.length)
    for (const initials of initialsByTarget.values()) {
      assert.ok(new Set([...initials].map(hourOf)).size > 1)
      assert.ok(new Set([...initials].map(minutesOf)).size > 1)
    }
  }
})

test('T11 each of the 144 full and 84 basic read positions balances named hours and minute constructions', () => {
  for (const level of ['basic', 'full'] as const) {
    const allowed = new Set(supportedClockMinutes({ level }))
    assert.equal(allowed.size, level === 'full' ? 144 : 84)
    for (const target of allowed) {
      const optionOrders = new Set<string>()
      const optionSets = new Set<string>()
      for (let seed = 0; seed < 24; seed++) {
        const options = clockReadOptions(target, level, seeded(seed * 131 + 1))
        assert.equal(new Set(options).size, 4)
        assert.equal(options.filter(time => time === target).length, 1)
        assert.ok(options.every(time => allowed.has(time)))
        assert.ok(hasHourAndMinuteContrast(target, options), `${level}, ${target}, ${options.join(', ')}`)
        const phrases = options.map(readPhraseParts)
        for (const part of ['namedHour', 'construction'] as const) {
          const parts = phrases.map(phrase => phrase[part])
          assert.equal(new Set(parts).size, 2)
          assert.equal(parts.filter(value => value === readPhraseParts(target)[part]).length, 2)
        }
        assert.deepEqual(options.map(time => greekClockTime(time)), options.map(time => clockReference[time / 5]!.greek))
        assert.ok(options.filter(time => time !== target).every(time =>
          !greekClockAlternatives(target).includes(greekClockTime(time))))
        optionOrders.add(options.join(','))
        optionSets.add([...options].sort((a, b) => a - b).join(','))
      }
      assert.ok(optionSets.size >= 3, `${level}, ${target}: ${optionSets.size} option sets`)
      assert.ok(optionOrders.size > optionSets.size)
    }
  }
})

test('T11 pairs και and παρά at 3:45 and across the twelve-to-one boundary', () => {
  const options = clockReadOptions(225, 'full', seeded(1))
  assert.deepEqual(new Set(options.map(time => greekClockTime(time))), new Set([
    'τέσσερις παρά τέταρτο', 'τρεις παρά τέταρτο', 'τέσσερις και τέταρτο', 'τρεις και τέταρτο',
  ]))
  assert.deepEqual(new Set(clockReadOptions(45, 'full', seeded(1))), new Set([45, 705, 75, 15]))
  assert.deepEqual(new Set(clockReadOptions(75, 'full', seeded(5))), new Set([75, 135, 105, 45]))
})

const modes: ClockMode[] = ['mixed', ...CLOCK_MECHANICS]
for (const mode of modes) {
  for (const level of ['basic', 'full'] as const) {
    test(`T11 ${mode}/${level}: 240 seeds preserve validated values, variety and one correct answer`, () => {
      const expected = mode === 'mixed' ? [4, 3, 3] : CLOCK_MECHANICS.map(kind => kind === mode ? 10 : 0)
      const eventKinds = new Set<string>()
      for (let seed = 0; seed < 240; seed++) {
        const session = startClockSession({ mode, level }, emptyClockHistory(), seeded(seed))
        const questions = session.rounds.flat().map(({ question }) => question)
        assert.deepEqual(session.rounds.map(round => round.length), [2, 2, 2, 2, 2])
        assert.deepEqual(CLOCK_MECHANICS.map(kind => questions.filter(q => q.mechanic === kind).length), expected)
        assert.equal(new Set(questions.map(({ context }) => context)).size, 10)
        const dials = questions.filter(q => q.mechanic !== 'event')
        assert.equal(new Set(dials.map(({ minute }) => minute)).size, dials.length)
        const events = questions.filter(q => q.mechanic === 'event')
        assert.equal(new Set(events.map(q => q.templateId)).size, events.length)
        if (level === 'full') assert.equal(events.filter(item => item.otherMinute !== undefined).length, events.length)
        for (const item of questions) {
          const ref = clockReference[item.minute % 720 / 5]!
          assert.ok(ref)
          if (level === 'basic') assert.ok(item.minute % 60 <= 30)
          if (item.mechanic === 'set') assert.notEqual(item.minute, item.initial)
          else {
            assert.equal(new Set(item.options).size, 4)
            assert.equal(item.options.filter(value => value === item.minute).length, 1)
          }
          if (item.mechanic === 'read') {
            assert.equal(greekClockTime(item.minute), ref.greek)
            for (const option of item.options) {
              assert.equal(greekClockTime(option), clockReference[option / 5]!.greek)
              if (option !== item.minute) assert.ok(!greekClockAlternatives(item.minute).includes(greekClockTime(option)))
            }
          }
          if (item.mechanic === 'event') {
            const reviewed = eventReference[item.templateId as keyof typeof eventReference]
            assert.equal(item.prompt, reviewed.prompt)
            assert.equal(item.dayClock, true)
            const phrase = (lead: string, value: number, period: string) =>
              lead + clockReference[value % 720 / 5]!.event + ' ' + period + '.'
            const main = phrase(reviewed.lead, item.minute, reviewed.periods[0])
            assert.ok((reviewed.hours[0] as readonly number[]).includes(hourOf(item.minute)))
            assert.ok(item.translation.includes(formatClockTime(item.minute, true)))
            assert.ok(item.explanation.includes(reviewed.labels[0]))
            assert.ok(item.options.every(value => value >= 0 && value < 1440))
            if (item.otherMinute !== undefined) {
              assert.notEqual(item.otherMinute, item.minute)
              assert.equal(item.otherMinute < item.minute, !reviewed.targetEarlier)
              assert.ok((reviewed.hours[1] as readonly number[]).includes(hourOf(item.otherMinute)))
              assert.ok(item.options.includes(item.otherMinute))
              assert.ok(item.translation.includes(formatClockTime(item.otherMinute, true)))
              assert.ok(item.explanation.includes(reviewed.labels[1]))
              assert.match(item.explanation, /Искомое событие/u)
              const other = phrase(reviewed.other, item.otherMinute, reviewed.periods[1])
              assert.equal(item.text, reviewed.targetFirst ? main + ' ' + other : other + ' ' + main)
            } else assert.equal(item.text, main)
            if (minutesOf(item.minute) > 30) assert.match(item.explanation, /Παρά.*остав|Παρά.*остал/u)
            eventKinds.add(item.templateId)
          }
        }
      }
      assert.equal(eventKinds.size, expected[2] ? 12 : 0)
    })
  }
}

test('T11 selection remains editable before check, history counts only checked answers, and advancement is explicit', () => {
  const settings = { mode: 'mixed', level: 'full' } as const
  const random = seeded(520)
  let history = emptyClockHistory()
  let session = startClockSession(settings, history, random)
  assert.equal(history.recent.length, 0)
  assert.equal(advanceClockSession(session), session)
  for (let index = 0; index < 10; index++) {
    const { question } = currentClockItem(session)!
    const wrong = question.mechanic === 'set' ? question.initial : question.options.find(value => value !== question.minute)!
    if (question.mechanic !== 'set') assert.equal(checkClockAnswer(session), session)
    session = selectClockAnswer(session, wrong)
    if (index !== 0) session = selectClockAnswer(session, question.minute)
    session = checkClockAnswer(session)
    assert.equal(currentClockItem(session)?.correct, index !== 0)
    assert.equal(checkClockAnswer(session), session)
    assert.equal(selectClockAnswer(session, question.minute), session)
    history = rememberClockQuestion(history, question)
    session = advanceClockSession(session)
  }
  assert.equal(session.completed, true)
  assert.deepEqual(Object.entries(clockResults(session)).slice(0, 5), [
    ['correct', 9], ['total', 10], ['errors', 1], ['accuracy', 90], ['rounds', 5],
  ])
  assert.equal(history.recent.length, 10)
  const restarted = startClockSession(settings, history, random)
  assert.equal(restarted.index, 0)
  assert.equal(restarted.round, 0)
  assert.equal(restarted.completed, false)
  assert.ok(restarted.rounds.flat().every(({ correct }) => correct === null))
  assert.ok(restarted.rounds.flat().every(({ question }) => !history.recent.some(entry => entry.context === question.context)))
})

test('T11 bounded history safely handles malformed and blocked storage', () => {
  const values = new Map<string, string>()
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) }
  let history = emptyClockHistory()
  const settings = { level: 'full', mode: 'read' } as const
  const random = seeded(99)
  for (let launch = 0; launch < 16; launch++) {
    for (const question of generateClockQuestions(settings, history, random)) history = rememberClockQuestion(history, question)
  }
  assert.equal(history.recent.length, CLOCK_HISTORY_LIMIT)
  saveClockHistory(history, storage)
  assert.deepEqual(loadClockHistory(storage), history)
  assert.deepEqual([...values.keys()], [CLOCK_HISTORY_KEY])
  storage.setItem(CLOCK_HISTORY_KEY, '{bad json')
  assert.deepEqual(loadClockHistory(storage), emptyClockHistory())
  storage.setItem(CLOCK_HISTORY_KEY, JSON.stringify({ version: 1, recent: [null, 8, { context: {}, signature: 'invalid' }] }))
  assert.deepEqual(loadClockHistory(storage), emptyClockHistory())
  const blocked = { getItem() { throw Error('blocked') }, setItem() { throw Error('blocked') } }
  assert.deepEqual(loadClockHistory(blocked), emptyClockHistory())
  assert.doesNotThrow(() => saveClockHistory(history, blocked))
})

test('T11 ten-session rotations measure actual positions and distinct event contexts', t => {
  for (const level of ['basic', 'full'] as const) {
    for (const mode of modes) {
      let history = emptyClockHistory()
      const dials = new Set<number>()
      const eventTemplates = new Set<string>()
      const eventContexts = new Set<string>()
      const contexts = new Set<string>()
      const random = seeded(84)
      let events = 0, multi = 0, read = 0, both = 0
      for (let launch = 0; launch < 10; launch++) {
        for (const question of generateClockQuestions({ mode, level }, history, random)) {
          contexts.add(question.context)
          if (question.mechanic === 'event') {
            events++
            if (question.otherMinute !== undefined) multi++
            eventTemplates.add(question.templateId)
            eventContexts.add(question.context)
          } else {
            dials.add(question.minute)
            if (question.mechanic === 'read') {
              read++
              if (hasHourAndMinuteContrast(question.minute, question.options)) both++
            }
          }
          history = rememberClockQuestion(history, question)
        }
      }
      t.diagnostic(`${mode}/${level}: ${dials.size} dial positions; ${eventTemplates.size} event templates; ${eventContexts.size} event/time contexts; ${contexts.size} all contexts; ${multi}/${events} multi-event; ${both}/${read} named hour + minute + dial hour`)
      assert.equal(both, read)
      if (mode === 'mixed' || mode === 'event') assert.equal(eventTemplates.size, 12)
      if (mode === 'read' || mode === 'set') assert.equal(dials.size, level === 'full' ? 100 : 84)
    }
  }
})

test('T11 has a concrete lazy route ahead of the generic topic route', () => {
  const router = createRouter({ history: createMemoryHistory(), routes: trainerRoutes })
  assert.equal(router.resolve('/trainers/clock-time').name, 'trainer-clock-time')
  assert.ok(trainerRoutes.findIndex(route => route.name === 'trainer-clock-time') <
    trainerRoutes.findIndex(route => route.name === 'trainer-session'))
})
