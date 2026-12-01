import { computed, onMounted, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { words } from '../data/words'
import { groupCategories, indexTopicWords, searchTopics, type TopicGroupId } from '../lib/topicCatalog'
import { normalizeSearchText } from '../lib/searchNormalization'
import { studyThemes } from './studyCollectionState'
import { planStorageScope } from './studyPlanState'

const wordIndex = indexTopicWords(words)
const query = shallowRef('')
const display = shallowRef<string | undefined>('all')
const expanded = shallowRef<ReadonlySet<TopicGroupId>>(new Set())
let scrollTop = 0

watch(planStorageScope, () => {
  query.value = ''
  display.value = 'all'
  expanded.value = new Set()
  scrollTop = 0
}, { flush: 'sync' })

export function useTopicCatalog(canStudy: () => boolean) {
  const collections = computed(() => canStudy() ? studyThemes.value.filter(theme => theme.kind === 'collection') : [])
  const groups = computed(() => groupCategories(studyThemes.value))
  const searching = computed(() => Boolean(normalizeSearchText(query.value)))
  const results = computed(() => searchTopics([
    ...(display.value !== 'categories' ? collections.value : []),
    ...(display.value !== 'mine' ? groups.value.flatMap(group => group.categories) : []),
  ], query.value, wordIndex))

  function setExpanded(id: TopicGroupId, open: boolean) {
    const next = new Set(expanded.value)
    if (open) next.add(id)
    else next.delete(id)
    expanded.value = next
  }

  onBeforeRouteLeave(() => { scrollTop = window.scrollY })
  onMounted(() => {
    const saved = scrollTop
    const scope = planStorageScope.value
    if (saved) requestAnimationFrame(() => {
      if (planStorageScope.value === scope) window.scrollTo({ top: saved, behavior: 'instant' })
    })
  })

  return { query, display, expanded, setExpanded, collections, groups, searching, results }
}
