import type { StudyTheme } from './studyCollections.ts'
import type { IntroductionsByWord, ProgressByWord } from './studyRules.ts'
import { effectiveSchedule, wordFrequency, type WordPreferences } from './wordPreferences.ts'

export interface TopicStats {
  total: number
  fresh: number
  due: number
  paused: number
}

export function topicStats(themes: readonly StudyTheme[], progress: ProgressByWord, introductions: IntroductionsByWord,
  preferences: WordPreferences, now: number) {
  const statuses = new Map<string, 'due' | 'fresh' | 'paused' | null>()
  return new Map(themes.map(theme => {
    const stats: TopicStats = { total: theme.ids.size, due: 0, fresh: 0, paused: 0 }
    for (const id of theme.ids) {
      if (!statuses.has(id)) {
        const frequency = wordFrequency(preferences, id)
        const item = progress[id]
        const schedule = item && effectiveSchedule(item, frequency)
        const status = frequency === 'paused' ? 'paused'
          : schedule && schedule.dueAt <= now ? 'due'
          : !item && introductions[id] === undefined ? 'fresh' : null
        statuses.set(id, status)
      }
      const status = statuses.get(id)
      if (status) stats[status]++
    }
    return [theme.key, stats] as const
  }))
}
