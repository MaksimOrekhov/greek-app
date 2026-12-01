import { getTheoryTopic } from './topics'

const sources = import.meta.glob<string>('./content/**/*.md', { query: '?raw', import: 'default' })
const pending = new Map<string, Promise<{ summary: string; explanation: string }>>()

export function loadTheoryArticle(id: string) {
  const topic = getTheoryTopic(id)
  if (!topic) return Promise.resolve(null)
  const cached = pending.get(id)
  if (cached) return cached

  const result = Promise.all([sources['./' + topic.summary](), sources['./' + topic.explanation]()])
    .then(([summary, explanation]) => ({ summary, explanation }))
    .catch(error => {
      pending.delete(id)
      throw error
    })
  pending.set(id, result)
  return result
}
