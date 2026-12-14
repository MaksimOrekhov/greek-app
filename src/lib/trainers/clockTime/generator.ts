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

function analogOptions(time: number, settings: ClockSettings, random: Random) {
  const minutes = time % 60
  const nearbyHours = shuffled([-60, 60, 120, -120], random).map(delta => analogMinute(time + delta))
  // For whole/half/quarter hours, every choice can use the same structure.
  // For other times, keep two options on each side of the hour in full mode.
  if (minutes % 15 === 0) return shuffled([time, ...nearbyHours.slice(0, 3)], random)
  const firstHour = time - minutes
  const otherMinutes = shuffled(settings.level === 'full'
    ? [60 - minutes, 35, 40, 50, 55, 5, 10, 20, 25].filter(value => (value > 30) !== (minutes > 30))
    : [5, 10, 20, 25].filter(value => value !== minutes), random)
  const contrast = firstHour + otherMinutes[0]!
  return shuffled([time, nearbyHours[0]!, contrast, analogMinute(contrast + 60)], random)
}

function eventOptions(time: number, dayClock: boolean, random: Random) {
  const hourAlternative = time + (dayClock ? -60 : 60)
  const minuteAlternative = time + (time % 60 === 55 ? -10 : 5)
  const thirdAlternative = dayClock ? (time + 720) % 1440 : minuteAlternative - 60
  const values = [time, hourAlternative, minuteAlternative, thirdAlternative]
  return shuffled(dayClock ? values : values.map(analogMinute), random)
}

function makeQuestion(mechanic: ClockMechanic, candidate: Candidate, settings: ClockSettings, random: Random): ClockQuestion {
  const { minute, template, context } = candidate
  if (mechanic === 'set') {
    return { mechanic, minute, context, signature: context, initial: analogMinute(minute - minute % 60 + 60) }
  }
  const options = template ? eventOptions(minute, Boolean(template.dayClock), random) : analogOptions(minute, settings, random)
  const signature = `${context}:${[...options].sort((a, b) => a - b).join(',')}`
  if (!template) return { mechanic: 'read', minute, context, signature, options }
  const dayClock = Boolean(template.dayClock)
  return {
    mechanic: 'event', minute, context, signature, options, dayClock, templateId: template.id,
    text: template.greek.replace('{time}', greekClockTime(minute, true)),
    prompt: template.prompt,
    translation: template.russian.replace('{time}', formatClockTime(minute, dayClock)),
  }
}

function candidates(mechanic: ClockMechanic, times: readonly number[]): Candidate[] {
  if (mechanic !== 'event') return times.map(minute => ({ minute, context: mechanic + ':' + minute }))
  const minutes = times.filter(time => time < 60)
  return clockEvents.flatMap(template => template.hours.flatMap(hour => minutes.map(part => {
    const minute = template.dayClock ? hour * 60 + part : analogMinute(hour * 60 + part)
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
    const options = ranked.slice(0, 8).map(candidate => makeQuestion(mechanic, candidate, settings, random))
    const oldest = contextAge.get(options[0]!.context)
    const question = options.find(item => contextAge.get(item.context) === oldest && !recentSignatures.has(item.signature)) ?? options[0]!
    usedContexts.add(question.context)
    if (question.mechanic === 'event') usedTemplates.add(question.templateId)
    else usedDialTimes.add(question.minute)
    return question
  })
}
