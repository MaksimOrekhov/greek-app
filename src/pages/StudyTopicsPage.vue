<script setup lang="ts">
import { FolderPlus, Plus } from '@lucide/vue'
import { nextTick, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import CollectionDialog from '../components/topics/CollectionDialog.vue'
import StudyThemeList from '../components/topics/StudyThemeList.vue'
import TopicCatalogFilters from '../components/topics/TopicCatalogFilters.vue'
import { topicGroupIcons } from '../components/topics/topicIcons'
import Card from '../components/ui/Card.vue'
import CollapsiblePanel from '../components/ui/CollapsiblePanel.vue'
import { Button } from '../components/ui/button'
import { useStudyThemes } from '../composables/useStudyThemes'
import { collectionSyncMessage } from '../composables/studyCollectionState'
import { planStorageScope } from '../composables/studyPlanState'
import { useTopicCatalog } from '../composables/useTopicCatalog'
import { useTopicEditor, type TopicAction, type TopicEditSession } from '../composables/useTopicEditor'
import { categoryCount, themeCount, wordCount } from '../lib/topicCatalog'
import type { StudyTheme } from '../lib/studyCollections'
import '../styles/topic-pages.css'

const props = defineProps<{ canStudy: () => boolean; syncStudyCollections: () => void }>()
const router = useRouter()
const heading = useTemplateRef('catalog-heading')
const { themeStats } = useStudyThemes()
const { query, display, expanded, setExpanded, collections, groups, searching, results } = useTopicCatalog(props.canStudy)
const { editor, open, close, submit } = useTopicEditor(props.canStudy, props.syncStudyCollections)

function create(event: MouseEvent) {
  if (event.currentTarget instanceof HTMLElement) open('create', event.currentTarget)
}

function manage(theme: StudyTheme, action: TopicAction, trigger: HTMLElement) {
  open(action, trigger, theme)
}

async function save(session: TopicEditSession, value: string) {
  const result = submit(session, value)
  if (result?.created) void router.push({ name: 'topic', params: { theme: `collection:${result.created}` } })
  if (result?.deleted) {
    await nextTick()
    heading.value?.focus({ preventScroll: true })
  }
}
</script>

<template>
  <section class="study-area study-topic-page topics-page" aria-labelledby="page-title">
    <header class="topic-page-heading">
      <div>
        <h1 id="page-title" ref="catalog-heading" tabindex="-1">Темы</h1>
        <p>Найдите нужные слова в категориях или соберите их в свою тему.</p>
      </div>
      <Button type="button" :disabled="!canStudy()" @click="create"><Plus :size="18" aria-hidden="true" />Создать тему</Button>
    </header>
    <p v-if="collectionSyncMessage" class="topic-note" role="status">{{ collectionSyncMessage }}</p>
    <TopicCatalogFilters v-model:query="query" v-model:display="display" />
    <section v-if="searching" class="topic-section" aria-labelledby="topic-results-title">
      <h2 id="topic-results-title" aria-live="polite">Найдено · {{ themeCount(results.length) }}</h2>
      <StudyThemeList v-if="results.length" :key="planStorageScope" :items="results" :stats="themeStats" @manage="manage" />
      <p v-else class="topic-empty">Темы не найдены. Попробуйте другое слово или измените фильтр.</p>
    </section>
    <template v-else>
      <section v-if="display !== 'categories'" class="topic-section" aria-labelledby="my-topics-title">
        <h2 id="my-topics-title">Мои темы</h2>
        <StudyThemeList v-if="collections.length" :key="planStorageScope"
          :items="collections.map(theme => ({ theme }))" :stats="themeStats" @manage="manage" />
        <p v-else-if="!canStudy()" class="topic-empty" role="status">Загружаем темы…</p>
        <Card v-else class="topic-empty topic-empty-create">
          <span class="topic-icon"><FolderPlus :size="20" aria-hidden="true" /></span>
          <p>Создай свою тему, чтобы собрать слова с урока или нужную лексику.</p>
          <Button type="button" variant="outline" @click="create"><Plus :size="18" aria-hidden="true" />Создать тему</Button>
        </Card>
      </section>
      <section v-if="display !== 'mine'" class="topic-section" aria-labelledby="category-title">
        <h2 id="category-title">Категории</h2>
        <CollapsiblePanel v-for="group in groups" :key="group.id" :open="expanded.has(group.id)"
          @update:open="setExpanded(group.id, $event)">
          <template #heading>
            <span class="topic-icon"><component :is="topicGroupIcons[group.id]" :size="20" aria-hidden="true" /></span>
            <span class="topic-group-label">
              <strong>{{ group.name }}</strong>
              <span>{{ categoryCount(group.categories.length) }} · {{ wordCount(group.total) }}</span>
            </span>
          </template>
          <StudyThemeList :items="group.categories.map(theme => ({ theme }))" :stats="themeStats" />
        </CollapsiblePanel>
      </section>
    </template>
    <CollectionDialog v-if="editor" :session="editor" @close="close" @submit="save" />
  </section>
</template>
