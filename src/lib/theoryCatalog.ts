import { theoryResources, theoryTopics, type TheoryResource, type TheoryTopic } from '../data/theory/topics.ts'
import { normalizeSearchText } from './searchNormalization.ts'

export interface TheoryEntry extends TheoryResource {
  greekTitle?: string
  id: string
  order: number
}

const grammarGroups = [
  ['Артикли', ['definite-article', 'indefinite-article']],
  ['Существительные', ['noun-gender', 'noun-cases', 'noun-masculine', 'noun-feminine', 'noun-neuter']],
  ['Местоимения', ['personal-pronouns-genitive', 'personal-pronouns-accusative']],
  ['Глаголы', ['present-tense-verbs']],
  ['Прилагательные', ['adjective-agreement']],
  ['Практическая грамматика', ['directions-and-movement', 'days-and-parts-of-day', 'basic-prepositions', 'time-frequency-and-reason', 'telling-time']],
] as const

export function theoryEntries(topics: readonly TheoryTopic[] = theoryTopics, resources = theoryResources): TheoryEntry[] {
  return [
    ...topics.map(topic => ({ ...topic, to: '/theory/' + topic.id })),
    ...resources.map((resource, index) => ({ ...resource, id: resource.to, order: index + 1 })),
  ]
}

export function groupTheoryEntries(entries: readonly TheoryEntry[]) {
  const remaining = new Set(entries)
  const groups = grammarGroups.flatMap<{ key: string; label: string; items: TheoryEntry[] }>(([label, ids]) => {
    const items = entries.filter(entry => entry.category === 'Грамматика' && ids.some(id => id === entry.id))
    for (const item of items) remaining.delete(item)
    return items.length ? [{ key: label, label, items: items.sort((a, b) => a.order - b.order) }] : []
  })
  const fallback = new Map<string, TheoryEntry[]>()
  for (const entry of remaining) {
    const items = fallback.get(entry.category) ?? []
    items.push(entry)
    fallback.set(entry.category, items)
  }
  for (const [label, items] of fallback) groups.push({ key: label, label, items: items.sort((a, b) => a.order - b.order) })
  return groups
}

export type TheorySearchIndex = Record<string, { headings: string; text: string }>

export function searchTheoryEntries(entries: readonly TheoryEntry[], query: string, index: TheorySearchIndex) {
  const term = normalizeSearchText(query)
  const matches = (value: string) => normalizeSearchText(value).includes(term)
  return entries.flatMap(entry => {
    if (!term || matches(entry.title) || (entry.greekTitle && matches(entry.greekTitle))) return [{ entry, rank: 0 }]
    const article = index[entry.id]
    if (entry.keywords.some(matches) || article?.headings.includes(term)) return [{ entry, rank: 1 }]
    if (matches(entry.description) || article?.text.includes(term)) return [{ entry, rank: 2 }]
    return []
  }).sort((a, b) => a.rank - b.rank || a.entry.order - b.entry.order).map(({ entry }) => entry)
}
