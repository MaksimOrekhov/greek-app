import { computed, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { normalizeSearchText } from '../lib/searchNormalization'
import { groupTheoryEntries, searchTheoryEntries, theoryEntries, type TheorySearchIndex } from '../lib/theoryCatalog'
import { rememberTheoryCatalogScroll } from '../lib/theoryNavigation'

const entries = theoryEntries()
const query = shallowRef('')
const category = shallowRef<string | undefined>('all')
const expanded = shallowRef<ReadonlySet<string>>(new Set())
const index = shallowRef<TheorySearchIndex>()
const indexFailed = shallowRef(false)

export function useTheoryCatalog() {
  const searchable = computed(() => Boolean(normalizeSearchText(query.value)))
  const visible = computed(() => category.value === 'all' ? entries : entries.filter(entry => entry.category === category.value))
  const groups = computed(() => groupTheoryEntries(visible.value))
  const loading = computed(() => searchable.value && !index.value && !indexFailed.value)
  const results = computed(() => searchTheoryEntries(visible.value, query.value, index.value ?? {}))

  watch(searchable, async (searching) => {
    if (!searching || index.value) return
    indexFailed.value = false
    try { index.value = (await import('virtual:theory-search')).default }
    catch { indexFailed.value = true }
  }, { immediate: true })
  onBeforeRouteLeave(() => rememberTheoryCatalogScroll(window.scrollY))

  function setExpanded(key: string, open: boolean) {
    const next = new Set(expanded.value)
    if (open) next.add(key)
    else next.delete(key)
    expanded.value = next
  }

  return { query, category, expanded, setExpanded, searchable, groups, loading, results, indexFailed }
}
