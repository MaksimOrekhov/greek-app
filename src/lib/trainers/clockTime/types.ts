export const CLOCK_MECHANICS = ['read', 'set', 'event'] as const
export type ClockMechanic = typeof CLOCK_MECHANICS[number]
export type ClockMode = 'mixed' | ClockMechanic
export type ClockLevel = 'basic' | 'full'

export interface ClockSettings {
  mode: ClockMode
  level: ClockLevel
}

interface ClockQuestionBase {
  context: string
  signature: string
  minute: number
}

export type ClockQuestion =
  | (ClockQuestionBase & { mechanic: 'read'; options: readonly number[] })
  | (ClockQuestionBase & { mechanic: 'set'; initial: number })
  | (ClockQuestionBase & {
    mechanic: 'event'
    options: readonly number[]
    templateId: string
    otherMinute?: number
    text: string
    translation: string
    explanation: string
    prompt: string
    dayClock: boolean
  })

export const CLOCK_ROUNDS = 5
export const CLOCK_PER_ROUND = 2
export const CLOCK_SESSION_SIZE = CLOCK_ROUNDS * CLOCK_PER_ROUND
