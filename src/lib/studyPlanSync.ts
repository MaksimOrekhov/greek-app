import { DAY_MS, isStudyReview, isStudySettings, studyDay, type StudyReview, type StudyReviewRecord, type StudySettings } from './dailyStudy.ts'
import type { WordProgress } from './studyRules.ts'

export function progressRow(userId: string, wordId: string, item: WordProgress) {
  return {
    user_id: userId,
    word_id: wordId,
    due_at: new Date(item.dueAt).toISOString(),
    interval_days: item.intervalDays,
    repetitions: item.repetitions,
    lapses: item.lapses,
    last_reviewed_at: new Date(item.lastReviewedAt).toISOString(),
    introduced_at: item.introducedAt === undefined ? null : new Date(item.introducedAt).toISOString(),
    review_id: item.reviewId ?? null,
  }
}

type ReviewRow = ReturnType<typeof progressRow> & { study_day: string; kind: StudyReview['kind'] }

export interface StudyPlanTransport {
  mergeSettings: (settings: StudySettings) => Promise<StudySettings>
  mergeBudget: (day: string, extra: number) => Promise<number>
  sendReviews: (rows: ReviewRow[]) => Promise<void>
  readReviews: (since: number) => Promise<StudyReview[]>
}

export async function syncDailyStudy(options: {
  transport: StudyPlanTransport
  userId: string
  now: number
  isActive: () => boolean
  settings: StudySettings
  getBudget: (day: string) => number
  getReviews: () => Iterable<StudyReviewRecord>
  onSettings: (settings: StudySettings) => void
  onBudget: (day: string, extra: number) => void
  onReviews: (reviews: StudyReview[]) => void
}) {
  const { transport, userId, now, isActive } = options
  if (!isActive()) return
  const remoteSettings = await transport.mergeSettings(options.settings)
  if (!isStudySettings(remoteSettings)) throw new Error('Invalid cloud study settings')
  if (!isActive()) return
  options.onSettings(remoteSettings)
  const day = studyDay(now, remoteSettings.timeZone)
  const initialDay = studyDay(now, options.settings.timeZone)
  // Store budget under its original calendar day when the account timezone wins.
  const budget = await transport.mergeBudget(day, options.getBudget(day))
  if (!isActive()) return
  options.onBudget(day, budget)
  if (initialDay !== day && options.getBudget(initialDay) > 0) {
    // Preserve allocations for the date originally selected on the offline device.
    await transport.mergeBudget(initialDay, options.getBudget(initialDay))
    if (!isActive()) return
  }
  const pending = Array.from(options.getReviews()).filter((record) => record.progress !== undefined)
  for (let offset = 0; offset < pending.length; offset += 100) {
    const batch = pending.slice(offset, offset + 100)
    await transport.sendReviews(batch.map((record) => ({
      ...progressRow(userId, record.wordId, record.progress!),
      study_day: record.day,
      kind: record.kind,
    })))
    if (!isActive()) return
    options.onReviews(batch.map(({ id, wordId, at, day, kind }) => ({ id, wordId, at, day, kind })))
  }
  const remote = await transport.readReviews(now - 3 * DAY_MS)
  if (isActive()) options.onReviews(remote.filter(isStudyReview))
}
