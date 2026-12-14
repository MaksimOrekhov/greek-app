import { clockEvents, type ClockEventTemplate } from '../../../data/trainers/clockTimeContent.ts'
import { analogMinute, CLOCK_PERIOD, CLOCK_STEP, formatClockTime, greekClockTime } from './time.ts'
import type { ClockHistory } from './history.ts'
import { CLOCK_SESSION_SIZE, type ClockMechanic, type ClockQuestion, type ClockSettings } from './types.ts'

type Random = () => number
type Candidate = {
  minute: number
  context: string
  template?: ClockEventTemplate
}

function shuffled<T>(values: readonly T[], random: Random): T[] {
  const items = [...values]
  for (let index = items.length - 1; index > 0; index--) {
    const target = Math.floor(random() * (index + 1))
    ;[items[index], items[target]] = [items[target]!, items[index]!]
  }
  return items
}

export function supportedClockMinutes(settings: Pick<ClockSettings, 'level'>) {
  return Array.from({ length: CLOCK_PERIOD / CLOCK_STEP }, (_, i) => i * CLOCK_STEP)
    .filter(time => settings.level === 'full' || time % 60 <= 30)
}

const fullMinutes = Array.from({ length: 60 / CLOCK_STEP }, (_, i) => i * CLOCK_STEP)

export function initialClockPosition(target: number, allowed: readonly number[], random: Random) {
  const choices = allowed.filter(time => time !== target)
  return choices[Math.floor(random() * choices.length)]!
}

export function clockReadOptions(time: number, level: ClockSettings['level'], random: Random) {
  const minute = time % 60
  const direction = random() < 0.5 ? -60 : 60
  const contrasts = level === 'full'
    ? [...new Set([0, 15, 30, 45, 60 - minute])].filter(value => value < 60 && value !== minute)
    : [0, 15, 30, 5, 10, 20, 25].filter(value => value !== minute)
  const differentMinute = contrasts[Math.floor(random() * contrasts.length)]!
  const namedHourOffset = minute > 30 ? 60 : 0
  const contrastHourOffset = differentMinute > 30 ? 60 : 0
  const namedHour = time - minute + namedHourOffset
  // Across και / παρά, choose the neighbor whose contrast shares the target's dial hour.
  const neighboringNamedHour = namedHour + (contrastHourOffset - namedHourOffset || direction)
  return shuffled([
    time,
    analogMinute(neighboringNamedHour - namedHourOffset + minute),
    analogMinute(namedHour - contrastHourOffset + differentMinute),
    analogMinute(neighboringNamedHour - contrastHourOffset + differentMinute),
  ], random)
}

function eventOptions(time: number, other: number | undefined, level: ClockSettings['level'], random: Random) {
  const lastMinute = level === 'basic' ? 30 : 55
  const nearbyMinute = time + (time % 60 === lastMinute ? -5 : 5)
  const options = [...new Set([time, ...(other === undefined ? [] : [other]), time - 60, nearbyMinute, time + 60])]
  return shuffled(options.slice(0, 4), random)
}

function makeEventQuestion(minute: number, context: string, template: ClockEventTemplate, level: ClockSettings['level'], random: Random): ClockQuestion {
  const secondary = template.other
  const target = { line: template.target, time: minute }
  const includeOther = level === 'full'
  const otherMinute = includeOther
    ? secondary.hours[Math.floor(random() * secondary.hours.length)]! * 60 + fullMinutes[Math.floor(random() * fullMinutes.length)]!
    : undefined
  const other = otherMinute === undefined ? [] : [{ line: secondary, time: otherMinute }]
  const events = template.targetFirst ? [target, ...other] : [...other, target]
  const options = eventOptions(minute, otherMinute, level, random)
  const signature = `${context}:${[...options].sort((a, b) => a - b).join(',')}${otherMinute === undefined ? '' : ':' + otherMinute}`
  const explanation = events.map(({ line, time }) =>
    `«${line.cue}» — ${line.meaning} в ${formatClockTime(time, true)}.`).join(' ')
    + (includeOther ? ` Искомое событие — ${template.target.meaning}.` : '')
    + (minute % 60 > 30 ? ` Παρά значит «без»: до названного часа осталось ${60 - minute % 60} мин.` : '')
  return {
    mechanic: 'event', minute, context, signature, options, dayClock: true, templateId: template.id, otherMinute,
    text: events.map(({ line, time }) => line.greek.replace('{time}', greekClockTime(time, true))).join(' '),
    translation: events.map(({ line, time }) => line.russian.replace('{time}', formatClockTime(time, true))).join(' '),
    prompt: template.prompt,
    explanation,
  }
}

function makeQuestion(mechanic: ClockMechanic, candidate: Candidate, settings: ClockSettings, times: readonly number[], random: Random): ClockQuestion {
  const { minute, template, context } = candidate
  if (mechanic === 'set') {
    return { mechanic, minute, context, signature: context, initial: initialClockPosition(minute, times, random) }
  }
  if (template) return makeEventQuestion(minute, context, template, settings.level, random)
  const options = clockReadOptions(minute, settings.level, random)
  return { mechanic: 'read', minute, context, signature: `${context}:${[...options].sort((a, b) => a - b).join(',')}`, options }
}

function candidates(mechanic: ClockMechanic, times: readonly number[]): Candidate[] {
  if (mechanic !== 'event') return times.map(minute => ({ minute, context: mechanic + ':' + minute }))
  const minutes = times.filter(time => time < 60)
  return clockEvents.flatMap(template => template.target.hours.flatMap(hour => minutes.map(part => {
    const minute = hour * 60 + part
    return { minute, context: `event:${template.id}:${minute}`, template }
  })))
}

export function generateClockQuestions(settings: ClockSettings, history: ClockHistory, random: Random): ClockQuestion[] {
  const mode = settings.mode
  const order = mode === 'mixed'
    ? shuffled<ClockMechanic>(['read', 'read', 'read', 'read', 'set', 'set', 'set', 'event', 'event', 'event'], random)
    : Array.from({ length: CLOCK_SESSION_SIZE }, () => mode)
  const times = supportedClockMinutes(settings)
  const contextAge = new Map(history.recent.map(({ context }, index) => [context, index]))
  const templateAge = new Map(history.recent.flatMap(({ context }, index) =>
    context.startsWith('event:') ? [[context.split(':')[1]!, index] as const] : []))
  const recentSignatures = new Set(history.recent.map(({ signature }) => signature))
  const usedContexts = new Set<string>()
  const usedTemplates = new Set<string>()
  const usedDialTimes = new Set<number>()

  return order.map(mechanic => {
    const pool = shuffled(candidates(mechanic, times), random).filter(candidate => !usedContexts.has(candidate.context))
    const preferred = pool.filter(candidate => candidate.template
      ? !usedTemplates.has(candidate.template.id)
      : !usedDialTimes.has(candidate.minute))
    const ranked = (preferred.length ? preferred : pool).sort((a, b) =>
      (contextAge.get(a.context) ?? -1) - (contextAge.get(b.context) ?? -1) ||
      (templateAge.get(a.template?.id ?? '') ?? -1) - (templateAge.get(b.template?.id ?? '') ?? -1))
    // Inspect a finite shortlist. Prefer the least recently seen semantic
    // context, and use the exact signature to break ties between equally recent candidates.
    const options = ranked.slice(0, 8).map(candidate => makeQuestion(mechanic, candidate, settings, times, random))
    const oldest = contextAge.get(options[0]!.context)
    const question = options.find(item => contextAge.get(item.context) === oldest && !recentSignatures.has(item.signature)) ?? options[0]!
    usedContexts.add(question.context)
    if (question.mechanic === 'event') usedTemplates.add(question.templateId)
    else usedDialTimes.add(question.minute)
    return question
  })
}
