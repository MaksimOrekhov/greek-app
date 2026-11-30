import type { WordCard } from '../data/words.ts'
import { comparePreferenceVersion, isPreferenceVersion, type PreferenceField } from './wordPreferences.ts'

export const THEME_PRIORITIES = { focus: 'Изучать сейчас', normal: 'Обычно', later: 'Изучать позже' } as const
export type ThemePriority = keyof typeof THEME_PRIORITIES
export type ThemeKey = `category:${string}` | `collection:${string}`
export type ThemePriorities = ReadonlyMap<string, ThemePriority>
export const MAX_THEME_NAME = 60

export interface StudyCollection {
  name: PreferenceField<string>
  priority?: PreferenceField<ThemePriority>
  deleted?: PreferenceField<true>
}
export interface CollectionSnapshot {
  collections: Record<string, StudyCollection>
  words: Record<string, Record<string, PreferenceField<boolean>>>
  categories: Record<string, PreferenceField<ThemePriority>>
}
export interface StudyTheme {
  key: ThemeKey
  id: string
  kind: 'category' | 'collection'
  name: string
  priority: ThemePriority
  ids: ReadonlySet<string>
}

export const emptyCollections = (): CollectionSnapshot => ({ collections: {}, words: {}, categories: {} })
const validId = (value: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
export const isThemePriority = (value: unknown): value is ThemePriority =>
  typeof value === 'string' && Object.hasOwn(THEME_PRIORITIES, value)

export function normalizeThemeName(value: string) {
  const name = value.trim()
  return name && Array.from(name).length <= MAX_THEME_NAME ? name : null
}

function newer<T>(left?: PreferenceField<T>, right?: PreferenceField<T>) {
  if (!left || !right) return left ?? right
  return comparePreferenceVersion(left, right) < 0 ? right : left
}

function mergeFields<T>(left: Record<string, PreferenceField<T>>, right: Record<string, PreferenceField<T>>) {
  const merged = new Map(Object.entries(left))
  for (const [key, field] of Object.entries(right)) merged.set(key, newer(merged.get(key), field)!)
  return Object.fromEntries(merged)
}

export function mergeCollections(left: CollectionSnapshot, right: CollectionSnapshot): CollectionSnapshot {
  const collections = new Map(Object.entries(left.collections))
  for (const [id, topic] of Object.entries(right.collections)) {
    const previous = collections.get(id)
    if (topic.deleted || previous?.deleted) {
      collections.set(id, newer(previous?.deleted, topic.deleted) === topic.deleted ? topic : previous!)
      continue
    }
    collections.set(id, {
      name: newer(previous?.name, topic.name)!,
      priority: newer(previous?.priority, topic.priority),
    })
  }
  const words = new Map(Object.entries(left.words))
  for (const [id, membership] of Object.entries(right.words)) {
    if (!collections.get(id)?.deleted) words.set(id, mergeFields(words.get(id) ?? {}, membership))
  }
  for (const [id, topic] of collections) if (topic.deleted) words.delete(id)
  return { collections: Object.fromEntries(collections), words: Object.fromEntries(words),
    categories: mergeFields(left.categories, right.categories) }
}

function records(value: unknown): [string, unknown][] {
  return value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : []
}

function field<T>(value: unknown, check: (value: unknown) => boolean): PreferenceField<T> | undefined {
  if (!isPreferenceVersion(value) || !check(value.value)) return
  return { value: value.value as T, at: value.at, revision: value.revision }
}

export function parseCollections(value: unknown): CollectionSnapshot {
  const source = value as Partial<CollectionSnapshot> | null
  const collections = records(source?.collections).flatMap(([id, raw]) => {
    if (!validId(id) || !raw || typeof raw !== 'object') return []
    const topic = raw as StudyCollection
    const name = field<string>(topic.name, (value) => typeof value === 'string' && normalizeThemeName(value) === value)
    if (!name) return []
    return [[id, { name, priority: field<ThemePriority>(topic.priority, isThemePriority),
      deleted: field<true>(topic.deleted, value => value === true) }]]
  })
  const words = records(source?.words).flatMap(([id, raw]) => {
    if (!validId(id)) return []
    return [[id, Object.fromEntries(records(raw).flatMap(([wordId, value]) => {
      const membership = field<boolean>(value, value => typeof value === 'boolean')
      return membership && wordId && Array.from(wordId).length <= 256 ? [[wordId, membership]] : []
    }))]]
  })
  const categories = records(source?.categories).flatMap(([category, raw]) => {
    const priority = field<ThemePriority>(raw, isThemePriority)
    return priority && category && Array.from(category).length <= 120 ? [[category, priority]] : []
  })
  return mergeCollections(emptyCollections(), {
    collections: Object.fromEntries(collections), words: Object.fromEntries(words), categories: Object.fromEntries(categories),
  })
}

export function buildStudyThemes(words: readonly Pick<WordCard, 'greek' | 'category'>[], snapshot: CollectionSnapshot): StudyTheme[] {
  const categories = new Map<string, Set<string>>()
  const valid = new Set<string>()
  for (const word of words) {
    if (!categories.has(word.category)) categories.set(word.category, new Set())
    categories.get(word.category)!.add(word.greek)
    valid.add(word.greek)
  }
  const builtIn = [...categories].map(([id, ids]): StudyTheme => ({
    key: `category:${id}`, id, kind: 'category', name: id, ids, priority: snapshot.categories[id]?.value ?? 'normal',
  }))
  const personal = Object.entries(snapshot.collections).flatMap(([id, topic]): StudyTheme[] => topic.deleted ? [] : [{
    key: `collection:${id}`, id, kind: 'collection', name: topic.name.value, priority: topic.priority?.value ?? 'normal',
    ids: new Set(Object.entries(snapshot.words[id] ?? {}).filter(([id, item]) => item.value && valid.has(id)).map(([id]) => id)),
  }])
  return [...personal, ...builtIn]
}

export function effectiveThemePriorities(themes: readonly StudyTheme[]): ThemePriorities {
  const priorities = new Map<string, ThemePriority>()
  for (const theme of themes) {
    if (theme.priority === 'normal') continue
    for (const id of theme.ids) {
      if (priorities.get(id) !== 'focus') priorities.set(id, theme.priority)
    }
  }
  return priorities
}

export function createThemeChange(id: string, name: string, at: number, revision: string): CollectionSnapshot | null {
  const normalized = normalizeThemeName(name)
  if (!normalized || !validId(id)) return null
  return { ...emptyCollections(), collections: { [id]: { name: { value: normalized, at, revision } } } }
}
