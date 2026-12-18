import { inject, onScopeDispose, provide, shallowRef, watch, type InjectionKey, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { formats, openDraft } from '../lib/trainers/draftStorage.ts'
import type { DraftUI, Format, Sessions } from '../lib/trainers/draftValidation.ts'
import { trainerScopeKey } from './trainerScope.ts'

type Notice = 'conflict' | 'unavailable' | 'corrupt' | null
interface DraftControls {
  half: Ref<DraftUI['half']>
  expanded: Ref<boolean>
  notice: Ref<Notice>
  guard: (event: Event) => void
}
export const draftControls: InjectionKey<DraftControls> = Symbol('trainer draft')

// App keys the route by profile and path. Each instance owns exactly one immutable storage key.
export function useTrainerDraft<K extends Format>(format: K, session: Readonly<Ref<Sessions[K] | null>>,
  restore: (value: Sessions[K]) => void, start?: () => void) {
  const route = useRoute()
  const profile = inject(trainerScopeKey)!
  const scope = profile.value
  const topic = String(route.params.topicId ?? '')
  if (formats[String(route.name)] !== format) throw new Error('Unexpected trainer route')
  const store = openDraft(scope, format, topic)
  const saved = store.restore()
  const half = shallowRef(saved?.ui.half ?? null)
  const expanded = shallowRef(saved?.ui.expanded ?? false)
  const notice = shallowRef<Notice>(store.hasValue && !saved ? 'corrupt' : null)

  function check() {
    const status = store.status()
    if (profile.value !== scope || status === 'conflict') notice.value = 'conflict'
    else if (status === 'unavailable') notice.value = status
    return notice.value !== 'conflict'
  }
  function guard(event: Event) {
    if (check()) return
    event.preventDefault()
    event.stopPropagation()
  }
  function sync() {
    if (!check()) return
    const status = store.save(session.value, { half: half.value, expanded: expanded.value })
    if (status !== 'current') notice.value = status
    else if (notice.value === 'unavailable') notice.value = null
  }
  function changed(event: StorageEvent) {
    if (event.key === null || event.key === store.key) check()
  }

  provide(draftControls, { half, expanded, notice, guard })
  if (saved) restore(saved.session)
  else {
    start?.()
    if (session.value) sync()
  }
  watch(session, () => {
    if (notice.value === 'corrupt') notice.value = null
    if (expanded.value) expanded.value = false
    else sync()
  }, { flush: 'sync' })
  watch([half, expanded], sync, { flush: 'sync' })
  window.addEventListener('storage', changed)
  onScopeDispose(() => window.removeEventListener('storage', changed))
}
