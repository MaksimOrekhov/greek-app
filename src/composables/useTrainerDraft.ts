import { computed, inject, provide, shallowRef, watch, type InjectionKey, type Ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useRoute } from 'vue-router'
import { mistakeSession } from '../lib/trainers/mistakeReview.ts'
import { mistakeReport, reviewOf, type Review } from '../lib/trainers/reviewState.ts'
import { draftProgress, formats, openDraft } from '../lib/trainers/draftStorage.ts'
import type { DraftUI, Format, Sessions } from '../lib/trainers/draftValidation.ts'
import { trainerScopeKey } from './trainerScope.ts'

type Notice = 'conflict' | 'unavailable' | 'corrupt' | null
interface DraftControls {
  half: Ref<DraftUI['half']>
  expanded: Ref<boolean>
  notice: Ref<Notice>
  guard: (event: Event) => void
  stage: Readonly<Ref<Review['stage'] | undefined>>
  reviewLabel: Readonly<Ref<string>>
  report: Readonly<Ref<ReturnType<typeof mistakeReport> | null>>
  begin: (stage: Review['stage']) => void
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
    if (store.owns(event.key)) check()
  }

  const stage = computed(() => reviewOf(session.value)?.stage)
  const report = computed(() => session.value?.completed ? mistakeReport(session.value) : null)
  const reviewLabel = computed(() => {
    if (stage.value !== 'review' || !session.value) return ''
    const [position, total] = draftProgress(session.value)
    return position === total ? 'Повторить задания' : 'Дальше'
  })

  function begin(next: Review['stage']) {
    if (!session.value?.completed || !check()) return
    const practice = mistakeSession(session.value, next)
    if (practice) restore(practice)
  }

  provide(draftControls, { half, expanded, notice, guard, stage, report, begin, reviewLabel })
  if (saved) restore(saved.session)
  else {
    start?.()
    if (session.value) sync()
  }
  watch(session, state => {
    // The last review action explicitly starts the retry. A finished retry
    // stays on its own result screen until the learner chooses what to do.
    if (state?.completed && reviewOf(state)?.stage === 'review') {
      begin('retry')
      return
    }
    if (notice.value === 'corrupt') notice.value = null
    if (expanded.value) expanded.value = false
    else sync()
  }, { flush: 'sync' })
  watch([half, expanded], sync, { flush: 'sync' })
  useEventListener('storage', changed)
  return { reviewLabel }
}
