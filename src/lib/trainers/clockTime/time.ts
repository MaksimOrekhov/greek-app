import { clockHours, clockMinuteLabels, eventHours, joinedHalfHours } from '../../../data/trainers/clockTimeContent.ts'

export const CLOCK_PERIOD = 12 * 60
export const CLOCK_STEP = 5

export function analogMinute(minute: number): number {
  return ((minute % CLOCK_PERIOD) + CLOCK_PERIOD) % CLOCK_PERIOD
}

export function clockTimeParts(minute: number) {
  const hour = Math.floor(analogMinute(minute) / 60)
  return { hour: hour || 12, minute: analogMinute(minute) % 60 }
}

export function getClockAngles(time: number) {
  const { hour, minute } = clockTimeParts(time)
  return { hour: (hour % 12) * 30 + minute * 0.5, minute: minute * 6 }
}

export function formatClockTime(time: number, dayClock = false) {
  const parts = clockTimeParts(time)
  const hour = dayClock ? String(Math.floor(time / 60)).padStart(2, '0') : parts.hour
  return hour + ':' + String(parts.minute).padStart(2, '0')
}

export function greekClockTime(time: number, event = false) {
  const { hour, minute } = clockTimeParts(time)
  const names = event ? eventHours : clockHours
  const head = names[(hour + Number(minute > 30)) % 12]
  if (!minute) return head + (event ? '' : ' ακριβώς')
  if (minute === 30) return head + ' και μισή'
  if (minute === 15 || minute === 45) return head + (minute === 15 ? ' και τέταρτο' : ' παρά τέταρτο')
  if (minute > 30) return head + ' παρά ' + clockMinuteLabels[(60 - minute) / CLOCK_STEP]
  return head + ' και ' + clockMinuteLabels[minute / CLOCK_STEP]
}

export function greekClockAlternatives(time: number): string[] {
  const { hour, minute } = clockTimeParts(time)
  const name = clockHours[hour % 12]
  if (minute > 30) return [name + ' και ' + clockMinuteLabels[minute / CLOCK_STEP]]
  if (!minute) return [name]
  if (minute === 15) return [name + ' και δεκαπέντε']
  if (minute === 30 && joinedHalfHours[hour]) return [joinedHalfHours[hour]]
  return []
}

const russianHours = ['двенадцать', 'час', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать']
const russianNextHour = ['первого', 'второго', 'третьего', 'четвёртого', 'пятого', 'шестого', 'седьмого', 'восьмого', 'девятого', 'десятого', 'одиннадцатого', 'двенадцатого']
const russianMinuteCounts: Readonly<Record<number, string>> = { 5: 'пять минут', 10: 'десять минут', 20: 'двадцать минут', 25: 'двадцать пять минут' }
const russianBefore: Readonly<Record<number, string>> = { 5: 'пяти', 10: 'десяти', 15: 'четверти', 20: 'двадцати', 25: 'двадцати пяти' }

export function russianClockTime(time: number) {
  const { hour, minute } = clockTimeParts(time)
  const name = russianHours[hour % 12]
  if (!minute) return 'ровно ' + name
  if (minute === 15) return 'четверть ' + russianNextHour[hour % 12]
  if (minute === 30) return 'половина ' + russianNextHour[hour % 12]
  if (minute > 30) return 'без ' + russianBefore[60 - minute] + ' ' + russianHours[(hour + 1) % 12]
  return name + ' ' + russianMinuteCounts[minute]
}

export function explainClockTime(time: number) {
  const { hour, minute } = clockTimeParts(time)
  if (minute === 0) return 'Ακριβώς означает «ровно».'
  if (minute === 30) return 'Και μισή означает «и половина часа».'
  if (minute > 30) return `Παρά означает «без». До отметки ${hour % 12 + 1}:00 осталось ${60 - minute} мин.`
  if (minute === 15) return 'Και τέταρτο означает «и четверть часа», то есть ещё 15 минут.'
  return `После και названы минуты, которые прошли с ${hour}:00.`
}
