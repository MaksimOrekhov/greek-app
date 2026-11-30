import { computed, shallowRef } from 'vue'
import { words } from '../data/words'
import { getBrowserStorage } from '../lib/studyPlanStorage'
import { buildStudyThemes, createThemeChange, effectiveThemePriorities, emptyCollections, mergeCollections,
  normalizeThemeName, type CollectionSnapshot, type StudyCollection, type StudyTheme, type ThemePriority } from '../lib/studyCollections'
import { cacheLoadedCollections, hasLoadedCollections, readCollections, writeCollections } from '../lib/studyCollectionStorage'
import { nextPreferenceField, type PreferenceField } from '../lib/wordPreferences'

let activeUserId: string | null = null
const cloudLoaded = shallowRef(false)
const collections = shallowRef(readCollections(getBrowserStorage(), null))
export const studyThemes = computed(() => buildStudyThemes(words, collections.value))
export const themePriorities = computed(() => effectiveThemePriorities(studyThemes.value))
const syncStatus = shallowRef<'idle' | 'local' | 'legacy'>('idle')
export const collectionSyncMessage = computed(() => {
  if (syncStatus.value === 'legacy') return 'Синхронизация тем недоступна. Темы сохранены на устройстве.'
  if (syncStatus.value === 'local') return cloudLoaded.value
    ? 'Синхронизация тем ожидается. Используется локальная версия.'
    : 'Темы ещё не загружались из облака. Пока используются локальные темы.'
  return ''
})

export function activateCollections(id: string | null) {
  activeUserId = id
  const storage = getBrowserStorage()
  collections.value = readCollections(storage, id)
  cloudLoaded.value = id !== null && hasLoadedCollections(storage, id)
  syncStatus.value = 'idle'
}

export function reconcileCollections(remote = emptyCollections()) {
  const storage = getBrowserStorage()
  const saved = readCollections(storage, activeUserId)
  const merged = mergeCollections(mergeCollections(collections.value, saved), remote)
  if (JSON.stringify(collections.value) !== JSON.stringify(merged)) collections.value = merged
  if (JSON.stringify(saved) !== JSON.stringify(merged)) writeCollections(storage, activeUserId, merged)
  return merged
}

export function confirmCollectionLoad(id: string, snapshot: CollectionSnapshot) {
  if (activeUserId !== id) return
  cloudLoaded.value = true
  cacheLoadedCollections(getBrowserStorage(), id, snapshot)
}

export function showCollectionSyncStatus(status: 'idle' | 'local' | 'legacy') {
  syncStatus.value = status
}

const version = <T>(value: T, previous?: PreferenceField<T>) => nextPreferenceField(value, previous, Date.now(), crypto.randomUUID())

export function createCollection(name: string) {
  const id = crypto.randomUUID()
  const change = createThemeChange(id, name, Date.now(), crypto.randomUUID())
  if (!change) return null
  reconcileCollections(change)
  return id
}

function updateCollection(id: string, update: (topic: StudyCollection) => StudyCollection) {
  const topic = reconcileCollections().collections[id]
  if (!topic || topic.deleted) return false
  reconcileCollections({ ...emptyCollections(), collections: { [id]: update(topic) } })
  return true
}

export function renameCollection(id: string, value: string) {
  const name = normalizeThemeName(value)
  return !!name && updateCollection(id, topic => ({ ...topic, name: version(name, topic.name) }))
}

export function removeCollection(id: string) {
  return updateCollection(id, topic => ({ ...topic, deleted: version(true, topic.deleted) }))
}

export function changeThemePriority(theme: StudyTheme, priority: ThemePriority) {
  if (theme.kind === 'collection') return updateCollection(theme.id, topic => ({ ...topic, priority: version(priority, topic.priority) }))
  const current = reconcileCollections().categories[theme.id]
  reconcileCollections({ ...emptyCollections(), categories: { [theme.id]: version(priority, current) } })
  return true
}

const dictionaryIds = new Set(words.map(word => word.greek))

export function updateCollectionWords(id: string, wordIds: Iterable<string>, included: boolean) {
  const current = reconcileCollections()
  const topic = current.collections[id]
  if (!topic || topic.deleted) return 0
  const membership = current.words[id] ?? {}
  const changes = [...new Set(wordIds)].flatMap(wordId => {
    const previous = membership[wordId]
    return dictionaryIds.has(wordId) && (previous?.value ?? false) !== included
      ? [[wordId, version(included, previous)] as const] : []
  })
  if (changes.length) reconcileCollections({ ...emptyCollections(), words: { [id]: Object.fromEntries(changes) } })
  return changes.length
}
