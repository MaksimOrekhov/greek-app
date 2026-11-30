import { parseCollections, type CollectionSnapshot, type StudyCollection, type ThemePriority } from './studyCollections.ts'
import { comparePreferenceVersion, type PreferenceField } from './wordPreferences.ts'

export interface CollectionRows {
  collections: (StudyCollection & { id: string })[]
  words: { collection_id: string; word_id: string; membership: PreferenceField<boolean> }[]
  categories: { category: string; priority: PreferenceField<ThemePriority> }[]
}

export function collectionsFromRows(rows: CollectionRows): CollectionSnapshot {
  const membership = new Map<string, Map<string, PreferenceField<boolean>>>()
  for (const row of rows.words) {
    if (!membership.has(row.collection_id)) membership.set(row.collection_id, new Map())
    membership.get(row.collection_id)!.set(row.word_id, row.membership)
  }
  return parseCollections({
    collections: Object.fromEntries(rows.collections.map(({ id, ...topic }) => [id, topic])),
    words: Object.fromEntries([...membership].map(([id, members]) => [id, Object.fromEntries(members)])),
    categories: Object.fromEntries(rows.categories.map(({ category, priority }) => [category, priority])),
  })
}

const changed = (local?: PreferenceField<unknown>, remote?: PreferenceField<unknown>) =>
  !!local && (!remote || comparePreferenceVersion(local, remote) > 0)

export function pendingCollectionRows(local: CollectionSnapshot, remote: CollectionSnapshot): CollectionRows {
  return {
    collections: Object.entries(local.collections).flatMap(([id, item]) => {
      const current = remote.collections[id]
      if (current?.deleted || (!changed(item.name, current?.name)
        && !changed(item.priority, current?.priority) && !changed(item.deleted, current?.deleted))) return []
      return [{ id, ...item }]
    }),
    words: Object.entries(local.words).flatMap(([id, members]) => {
      if (!local.collections[id] || local.collections[id].deleted || remote.collections[id]?.deleted) return []
      return Object.entries(members).flatMap(([wordId, membership]) => changed(membership, remote.words[id]?.[wordId])
        ? [{ collection_id: id, word_id: wordId, membership }] : [])
    }),
    categories: Object.entries(local.categories).flatMap(([category, priority]) => changed(priority, remote.categories[category])
      ? [{ category, priority }] : []),
  }
}

export async function synchronizeCollections(options: {
  read: () => Promise<CollectionRows>
  send: (kind: keyof CollectionRows, rows: CollectionRows[keyof CollectionRows]) => Promise<void>
  reconcile: (snapshot: CollectionSnapshot) => CollectionSnapshot
  onLoaded: (snapshot: CollectionSnapshot) => void
  isActive: () => boolean
}) {
  if (!options.isActive()) return
  const remote = collectionsFromRows(await options.read())
  if (!options.isActive()) return
  const snapshot = options.reconcile(remote)
  options.onLoaded(snapshot)
  const pending = pendingCollectionRows(snapshot, remote)
  let sent = false
  for (const kind of ['collections', 'categories', 'words'] as const) {
    const rows = pending[kind]
    for (let offset = 0; offset < rows.length; offset += 100) {
      await options.send(kind, rows.slice(offset, offset + 100))
      if (!options.isActive()) return
      sent = true
    }
  }
  if (sent) {
    const confirmed = await options.read()
    if (options.isActive()) options.reconcile(collectionsFromRows(confirmed))
  }
}
