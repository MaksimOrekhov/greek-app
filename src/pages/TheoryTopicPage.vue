<script setup lang="ts">
import { ArrowDown, ArrowLeft, ChevronRight } from '@lucide/vue'
import { computed, nextTick, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MarkdownArticle from '../components/theory/MarkdownArticle.vue'
import TheoryContents from '../components/theory/TheoryContents.vue'
import Alert from '../components/ui/Alert.vue'
import Badge from '../components/ui/Badge.vue'
import Card from '../components/ui/Card.vue'
import CollapsiblePanel from '../components/ui/CollapsiblePanel.vue'
import Skeleton from '../components/ui/Skeleton.vue'
import { Button } from '../components/ui/button'
import { loadTheoryArticle } from '../data/theory/loadArticle'
import { parseTheoryMarkdown } from '../data/theory/markdown'
import { getTheoryTopic } from '../data/theory/topics'
import { shouldOpenTheoryExplanation } from '../lib/scrollBehavior'
import '../styles/theory.css'

const route = useRoute()
const router = useRouter()
const topic = computed(() => getTheoryTopic(String(route.params.topicId ?? '')))
const content = shallowRef<{
  summary: ReturnType<typeof parseTheoryMarkdown>
  explanation: ReturnType<typeof parseTheoryMarkdown>
}>()
const failed = shallowRef(false)
const relatedTopics = computed(() => topic.value?.related.map(getTheoryTopic).filter(item => item !== undefined) ?? [])
const explanationOpen = computed(() => shouldOpenTheoryExplanation(route.query.explanation, route.hash))
const sections = computed(() => content.value ? [
  { label: 'Шпаргалка', headings: content.value.summary.headings },
  { label: 'Подробное объяснение', headings: content.value.explanation.headings },
] : [])
const hasContents = computed(() => sections.value.reduce((sum, section) => sum + section.headings.length, 0) > 1)

watch(topic, async (current, _, onCleanup) => {
  let stale = false
  onCleanup(() => { stale = true })
  content.value = undefined
  failed.value = false
  if (!current) return
  try {
    const article = await loadTheoryArticle(current.id)
    if (stale || !article) return
    content.value = {
      summary: parseTheoryMarkdown(article.summary, 'summary'),
      explanation: parseTheoryMarkdown(article.explanation, 'explanation'),
    }
  } catch {
    if (!stale) failed.value = true
  }
}, { immediate: true })

function target(id: string) {
  const hash = '#' + id
  return { path: route.path, hash, query: hash !== route.hash && shouldOpenTheoryExplanation(undefined, hash)
    ? { ...route.query, explanation: '1' } : route.query }
}

async function setExplanation(open: boolean) {
  const path = route.path
  const top = window.scrollY
  await router.replace({
    query: { ...route.query, explanation: open ? '1' : undefined },
    hash: open || !shouldOpenTheoryExplanation(undefined, route.hash) ? route.hash : '',
  })
  await nextTick()
  if (route.path === path && explanationOpen.value === open) window.scrollTo({ top, behavior: 'instant' })
}
</script>

<template>
  <section class="study-area theory-page theory-article" :aria-labelledby="topic ? 'topic-title' : 'theory-not-found'">
    <Button as-child variant="ghost" class="theory-back">
      <RouterLink :to="{ name: 'theory' }"><ArrowLeft :size="18" aria-hidden="true" />К каталогу теории</RouterLink>
    </Button>

    <template v-if="topic">
      <header class="theory-page-heading">
        <Badge>{{ topic.category }}</Badge>
        <h1 id="topic-title" tabindex="-1" data-ui-focus>{{ topic.title }}</h1>
        <p v-if="topic.greekTitle" class="theory-topic-greek" lang="el">{{ topic.greekTitle }}</p>
        <p>{{ topic.description }}</p>
      </header>

      <Alert v-if="failed" variant="error" role="alert">Не удалось загрузить статью. Вернитесь в каталог или перезагрузите страницу.</Alert>
      <template v-else-if="!content">
        <Alert>Загружаем статью…</Alert>
        <Skeleton class="theory-loading" />
      </template>
      <template v-else>
        <nav class="theory-jumps" aria-label="Разделы статьи">
          <Button as-child variant="outline">
            <RouterLink :to="target('summary-title')" :aria-current-value="route.hash === '#summary-title' ? 'location' : 'false'">
              Шпаргалка<ArrowDown :size="16" aria-hidden="true" />
            </RouterLink>
          </Button>
          <Button as-child variant="outline">
            <RouterLink :to="target('explanation')" :aria-current-value="explanationOpen ? 'location' : 'false'">
              Подробное объяснение<ArrowDown :size="16" aria-hidden="true" />
            </RouterLink>
          </Button>
        </nav>

        <div class="theory-article-layout" :class="{ 'has-contents': hasContents }">
          <TheoryContents v-if="hasContents" :key="topic.id" :sections="sections" :target="target" />
          <div class="theory-article-body">
            <Card class="theory-summary">
              <h2 id="summary-title" tabindex="-1" data-ui-focus>Шпаргалка</h2>
              <MarkdownArticle :html="content.summary.html" />
            </Card>

            <CollapsiblePanel id="explanation" tabindex="-1" data-ui-focus class="theory-explanation"
              :open="explanationOpen" @update:open="setExplanation">
              <template #heading>
                <span id="explanation-title">{{ explanationOpen ? 'Скрыть подробное объяснение' : 'Показать подробное объяснение' }}</span>
              </template>
              <div id="explanation-content" tabindex="-1" data-ui-focus>
                <MarkdownArticle :html="content.explanation.html" />
              </div>
            </CollapsiblePanel>

            <nav v-if="relatedTopics.length" class="theory-related" aria-label="Связанные темы">
              <h2>Связанные темы</h2>
              <ul>
                <li v-for="related in relatedTopics" :key="related.id">
                  <RouterLink class="theory-link" :to="{ name: 'theory-topic', params: { topicId: related.id } }" data-ui-focus>
                    {{ related.title }}<ChevronRight :size="18" aria-hidden="true" />
                  </RouterLink>
                </li>
              </ul>
            </nav>
          </div>
        </div>
      </template>
    </template>
    <Card v-else class="theory-summary" role="status">
      <h1 id="theory-not-found">Тема не найдена</h1>
      <p>В каталоге пока нет статьи с таким адресом.</p>
    </Card>
  </section>
</template>
