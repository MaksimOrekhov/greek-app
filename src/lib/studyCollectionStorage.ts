import { readLocalValue, studyScopeKey, writeLocalValue } from './studyPlanStorage.ts'
import { parseCollections, type CollectionSnapshot } from './studyCollections.ts'

export const collectionStorageKey = (id: string | null) => studyScopeKey(id) + 'collections'
const loadedKey = (id: string) => collectionStorageKey(id) + '-cloud-loaded'

export function readCollections(storage: Storage | undefined, id: string | null) {
  return parseCollections(readLocalValue(storage, collectionStorageKey(id)))
}

export function writeCollections(storage: Storage | undefined, id: string | null, snapshot: CollectionSnapshot) {
  return writeLocalValue(storage, collectionStorageKey(id), snapshot)
}

export function hasLoadedCollections(storage: Storage | undefined, id: string) {
  if (readLocalValue(storage, loadedKey(id)) !== true) return false
  const value = readLocalValue(storage, collectionStorageKey(id)) as Partial<CollectionSnapshot> | null
  return !!value && [value.collections, value.words, value.categories]
    .every(record => !!record && typeof record === 'object' && !Array.isArray(record))
}

export function cacheLoadedCollections(storage: Storage | undefined, id: string, snapshot: CollectionSnapshot) {
  return hasLoadedCollections(storage, id)
    || (writeCollections(storage, id, snapshot) && writeLocalValue(storage, loadedKey(id), true))
}
