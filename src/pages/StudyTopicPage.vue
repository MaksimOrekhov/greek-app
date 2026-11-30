<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CollectionDialog from '../components/topics/CollectionDialog.vue'
import VocabularyDictionary from '../components/VocabularyDictionary.vue'
import { useStudyThemes } from '../composables/useStudyThemes'
import { changeThemePriority, removeCollection, renameCollection, studyThemes } from '../composables/studyCollectionState'
import { planStorageScope } from '../composables/studyPlanState'
import { words } from '../data/words'
import { isThemePriority, THEME_PRIORITIES } from '../lib/studyCollections'

const props = defineProps<{ canStudy: () => boolean; syncStudyCollections: () => void; syncWordPreferences: () => void }>()
const route = useRoute()
const router = useRouter()
const theme = computed(() => studyThemes.value.find(theme => theme.key === route.params.theme))
const items = computed(() => words.filter(word => theme.value?.ids.has(word.greek)))
const { getWordLearningStatus, introductions, now, progress, themeStats } = useStudyThemes()
const stats = computed(() => theme.value && themeStats.value.get(theme.value.key))
const editorMode = shallowRef<'rename' | 'delete'>('rename')
const editor = useTemplateRef('collection-editor')

async function openEditor(mode: 'rename' | 'delete') {
  if (!props.canStudy()) return
  editorMode.value = mode
  await nextTick()
  editor.value?.open()
}
function save(name: string) {
  const topic = theme.value
  if (props.canStudy() && topic?.kind === 'collection' && renameCollection(topic.id, name)) props.syncStudyCollections()
}
function remove() {
  const topic = theme.value
  if (!props.canStudy() || topic?.kind !== 'collection' || !removeCollection(topic.id)) return
  props.syncStudyCollections()
  void router.push({ name: 'topics' })
}
function changePriority(event: Event) {
  const priority = (event.target as HTMLSelectElement).value
  if (props.canStudy() && theme.value && isThemePriority(priority) && changeThemePriority(theme.value, priority)) props.syncStudyCollections()
}
const hasIntroduced = (id: string) => introductions.value[id] !== undefined
watch([planStorageScope, () => route.params.theme, props.canStudy], () => editor.value?.close())
</script>

<template>
  <section class="study-area study-topic-page" aria-labelledby="page-title">
    <nav class="study-topic-links" aria-label="Темы обучения">
      <RouterLink :to="{ name: 'topics' }">← Темы</RouterLink>
    </nav>
    <template v-if="theme">
      <h1 id="page-title">{{ theme.name }}</h1>
      <p class="study-small-note">Слов {{ items.length }} · к повтору {{ stats?.due ?? 0 }} · новых {{ stats?.fresh ?? 0 }}</p>
      <div class="theme-page-actions">
        <RouterLink class="primary-action study-link-button" :to="{ name: 'cards', query: { theme: theme.key } }">Учить по расписанию</RouterLink>
        <RouterLink class="secondary-action study-link-button" :to="{ name: 'topic-practice', params: { theme: theme.key } }">Свободная практика</RouterLink>
        <RouterLink v-if="theme.kind === 'collection'" class="secondary-action study-link-button" :to="{ name: 'dictionary', query: { addTo: theme.id } }">Добавить слова</RouterLink>
        <button v-if="theme.kind === 'collection'" type="button" class="secondary-action" :disabled="!canStudy()" @click="openEditor('rename')">Переименовать</button>
        <button v-if="theme.kind === 'collection'" type="button" class="secondary-action" :disabled="!canStudy()" @click="openEditor('delete')">Удалить тему</button>
      </div>
      <div class="theme-priority-settings">
        <label for="topic-priority">Приоритет новых слов</label>
        <select id="topic-priority" :value="theme.priority" :disabled="!canStudy()" aria-describedby="topic-priority-help" @change="changePriority">
          <option v-for="(label, value) in THEME_PRIORITIES" :key="value" :value="value">{{ label }}</option>
        </select>
        <p id="topic-priority-help" class="study-small-note">Для общих слов «Изучать сейчас» имеет преимущество. Затем действует «Изучать позже».</p>
      </div>
      <VocabularyDictionary
        :key="theme.key"
        :topic="theme"
        :words="items"
        :has-introduced="hasIntroduced"
        :get-word-learning-status="getWordLearningStatus"
        :progress="progress"
        :now="now"
        :can-manage="canStudy"
        @preferences-changed="syncWordPreferences"
        @collections-changed="syncStudyCollections"
      />
      <CollectionDialog ref="collection-editor" :mode="editorMode" :initial-name="theme.name" @save="save" @remove="remove" />
    </template>
    <h1 v-else id="page-title">{{ canStudy() ? 'Тема недоступна' : 'Загружаем темы' }}</h1>
  </section>
</template>
