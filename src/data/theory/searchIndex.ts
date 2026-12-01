import { normalizeSearchText } from '../../lib/searchNormalization.ts'
import type { TheorySearchIndex } from '../../lib/theoryCatalog.ts'
import { theoryMarkdownText } from './markdown.ts'
import { theoryTopics } from './topics.ts'

export function buildTheorySearchIndex(read: (path: string) => string): TheorySearchIndex {
  return Object.fromEntries(theoryTopics.map(topic => {
    const sections = [topic.summary, topic.explanation].map(path => theoryMarkdownText(read(path)))
    const join = (lines: string[]) => lines.map(normalizeSearchText).join('\n')
    return [topic.id, {
      headings: join(sections.flatMap(section => section.headings)),
      text: join(sections.flatMap(section => section.text)),
    }]
  }))
}
