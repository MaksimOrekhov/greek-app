<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import CollectionDialog from '../components/topics/CollectionDialog.vue'
import StudyThemeList from '../components/topics/StudyThemeList.vue'
import { useStudyThemes } from '../composables/useStudyThemes'
import { collectionSyncMessage, createCollection, studyThemes } from '../composables/studyCollectionState'
import { planStorageScope } from '../composables/studyPlanState'

const props = defineProps<{ canStudy: () => boolean; syncStudyCollections: () => void }>()
const router = useRouter()
const { themeStats } = useStudyThemes()
const collections = computed(() => studyThemes.value.filter(theme => theme.kind === 'collection'))
const categories = computed(() => studyThemes.value.filter(theme => theme.kind === 'category'))
const editor = useTemplateRef('collection-editor')

function create(name: string) {
  if (!props.canStudy()) return
  const id = createCollection(name)
  if (!id) return
  props.syncStudyCollections()
  void router.push({ name: 'topic', params: { theme: `collection:${id}` } })
}

watch([props.canStudy, planStorageScope], () => editor.value?.close())
</script>

<template>
  <section class="study-area study-topic-page" aria-labelledby="page-title">
    <header class="daily-heading">
      <h1 id="page-title">Темы</h1>
      <button type="button" class="primary-action" :disabled="!canStudy()" @click="editor?.open()">Создать тему</button>
    </header>
    <p v-if="collectionSyncMessage" class="study-small-note" role="status">{{ collectionSyncMessage }}</p>
    <StudyThemeList title="Мои темы" :themes="collections" :stats="themeStats" />
    <StudyThemeList title="Все категории" :themes="categories" :stats="themeStats" />
    <CollectionDialog ref="collection-editor" mode="create" @save="create" />
  </section>
</template>
