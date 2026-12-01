import { shallowRef, watch } from 'vue'
import {
  changeThemePriority, createCollection, reconcileCollections, removeCollection, renameCollection, studyThemes,
} from './studyCollectionState'
import { planStorageScope } from './studyPlanState'
import { isThemePriority, type StudyTheme, type ThemeKey } from '../lib/studyCollections'

export type TopicEditorMode = 'create' | 'rename' | 'priority' | 'delete'
export type TopicAction = Exclude<TopicEditorMode, 'create'>

export interface TopicEditSession {
  mode: TopicEditorMode
  scope: string
  target: ThemeKey | undefined
  name: string
  priority: string
  trigger: HTMLElement
}

export function useTopicEditor(canStudy: () => boolean, sync: () => void, currentTarget?: () => ThemeKey | undefined) {
  const editor = shallowRef<TopicEditSession | null>(null)

  function eligible(session: TopicEditSession) {
    return canStudy() && planStorageScope.value === session.scope &&
      (session.target === undefined || ((!currentTarget || currentTarget() === session.target) &&
        studyThemes.value.some(theme => theme.key === session.target && theme.kind === 'collection')))
  }

  function open(mode: TopicEditorMode, trigger: HTMLElement, theme?: StudyTheme) {
    if (mode !== 'create' && theme?.kind !== 'collection') return
    const session = {
      mode, scope: planStorageScope.value, trigger, target: theme?.key,
      name: theme?.name ?? '', priority: theme?.priority ?? 'normal',
    }
    if (eligible(session)) editor.value = session
  }

  function close(session: TopicEditSession) {
    if (editor.value === session) editor.value = null
  }

  function submit(session: TopicEditSession, value: string): { created?: string; deleted?: boolean } | undefined {
    if (editor.value !== session || !eligible(session)) return
    reconcileCollections()
    if (editor.value !== session || !eligible(session)) return

    if (session.mode === 'create') {
      const created = createCollection(value)
      if (!created) return
      close(session)
      sync()
      return { created }
    }
    const topic = studyThemes.value.find(theme => theme.key === session.target)
    if (!topic) return
    const changed = session.mode === 'rename' ? renameCollection(topic.id, value)
      : session.mode === 'delete' ? removeCollection(topic.id)
      : isThemePriority(value) && changeThemePriority(topic, value)
    if (!changed) return
    close(session)
    sync()
    return { deleted: session.mode === 'delete' }
  }

  watch(() => editor.value && eligible(editor.value), available => {
    if (!available) editor.value = null
  }, { flush: 'sync' })
  return { editor, open, close, submit }
}
