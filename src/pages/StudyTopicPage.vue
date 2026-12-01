<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CollectionDialog from '../components/topics/CollectionDialog.vue'
import TopicActions from '../components/topics/TopicActions.vue'
import TopicPrioritySelect from '../components/topics/TopicPrioritySelect.vue'
import TopicStudyActions from '../components/topics/TopicStudyActions.vue'
import { themeIcon } from '../components/topics/topicIcons'
import Card from '../components/ui/Card.vue'
import { Button } from '../components/ui/button'
import VocabularyDictionary from '../components/VocabularyDictionary.vue'
import { useStudyThemes } from '../composables/useStudyThemes'
import { changeThemePriority, collectionSyncMessage, reconcileCollections, studyThemes, themePriorities } from '../composables/studyCollectionState'
import { extraBudget, planStorageScope, studyReviews, studySettings } from '../composables/studyPlanState'
import { useTopicEditor, type TopicAction, type TopicEditSession } from '../composables/useTopicEditor'
import { wordPreferences } from '../composables/wordPreferenceState'
import { words } from '../data/words'
import { completedReviews, dailyAvailability, studyDay } from '../lib/dailyStudy'
import { isThemePriority } from '../lib/studyCollections'
import '../styles/topic-pages.css'

const props = defineProps<{ canStudy: () => boolean; syncStudyCollections: () => void; syncWordPreferences: () => void }>()
const route = useRoute()
const router = useRouter()
const theme = computed(() => studyThemes.value.find(item => item.key === route.params.theme &&
  (item.kind === 'category' || props.canStudy())))
const items = computed(() => words.filter(word => theme.value?.ids.has(word.greek)))
const { getWordLearningStatus, introductions, now, progress, themeStats } = useStudyThemes()
const stats = computed(() => theme.value && themeStats.value.get(theme.value.key))
const { editor, open, close, submit } = useTopicEditor(props.canStudy, props.syncStudyCollections, () => theme.value?.key)

const availability = computed(() => {
  const topic = theme.value
  if (!props.canStudy() || !topic?.ids.size) return
  const settings = studySettings.value
  const day = studyDay(now.value, settings.timeZone)
  const extra = extraBudget.value?.day === day ? extraBudget.value.value : 0
  const completed = completedReviews(studyReviews.value.values(), day, settings.timeZone, introductions.value)
  return dailyAvailability(words.map(word => word.greek), progress.value, introductions.value, completed,
    settings, extra, now.value, wordPreferences.value, { ids: topic.ids, priorities: themePriorities.value })
})
const scheduled = computed(() => {
  const plan = availability.value
  return Boolean(plan && (plan.primary.length || plan.unfinished.length || plan.fresh.length || plan.retries.length))
})
const planNote = computed(() => {
  const plan = availability.value
  if (!plan) return 'Дневной план доступен после загрузки профиля.'
  if (plan.primary.length && !plan.remainingReviews && !plan.unfinished.length && !plan.fresh.length && !plan.retries.length) {
    return 'Дневной лимит повторений исчерпан. В плане можно открыть дополнительную порцию.'
  }
  if (scheduled.value) return 'По расписанию повторений и с общими дневными лимитами.'
  if (plan.newPaused) return 'Новые слова подождут, пока не сократится очередь повторений.'
  if (stats.value?.fresh && plan.newCount >= studySettings.value.newLimit) return 'Дневной лимит новых слов исчерпан.'
  return 'Сейчас в этой теме нет слов для занятия по плану.'
})

const priorityChange = computed(() => {
  const scope = planStorageScope.value
  const key = theme.value?.key
  return (value: string) => {
    if (!props.canStudy() || planStorageScope.value !== scope || theme.value?.key !== key || !isThemePriority(value)) return
    reconcileCollections()
    const topic = theme.value
    if (topic && topic.key === key && changeThemePriority(topic, value)) props.syncStudyCollections()
  }
})
const hasIntroduced = (id: string) => introductions.value[id] !== undefined

function manage(action: TopicAction, trigger: HTMLElement) {
  open(action, trigger, theme.value)
}

async function save(session: TopicEditSession, value: string) {
  if (!submit(session, value)?.deleted) return
  await router.push({ name: 'topics' })
  if (route.name === 'topics') document.getElementById('page-title')?.focus({ preventScroll: true })
}
</script>

<template>
  <section class="study-area study-topic-page topics-page" aria-labelledby="page-title">
    <Button as-child variant="ghost" class="topic-back">
      <RouterLink :to="{ name: 'topics' }"><ArrowLeft :size="18" aria-hidden="true" />К темам</RouterLink>
    </Button>
    <template v-if="theme">
      <header class="topic-page-heading topic-detail-heading">
        <span class="topic-icon"><component :is="themeIcon(theme)" :size="24" aria-hidden="true" /></span>
        <div>
          <p>{{ theme.kind === 'collection' ? 'Моя тема' : 'Категория' }}</p>
          <h1 id="page-title">{{ theme.name }}</h1>
        </div>
        <TopicActions v-if="theme.kind === 'collection'" :key="planStorageScope + theme.key"
          :name="theme.name" :show-priority="false" :disabled="!canStudy()" @select="manage" />
      </header>
      <p v-if="collectionSyncMessage" class="topic-note" role="status">{{ collectionSyncMessage }}</p>
      <dl v-if="stats && items.length" class="topic-detail-stats" aria-label="Статистика темы">
        <div><dt>Всего слов</dt><dd>{{ stats.total }}</dd></div>
        <div><dt>К повтору</dt><dd>{{ stats.due }}</dd></div>
        <div><dt>Новых</dt><dd>{{ stats.fresh }}</dd></div>
        <div v-if="stats.paused"><dt>Исключено</dt><dd>{{ stats.paused }}</dd></div>
      </dl>
      <TopicStudyActions :theme="theme" :ready="canStudy()" :scheduled="scheduled" :plan-note="planNote" />
      <Card class="topic-detail-priority">
        <TopicPrioritySelect :key="planStorageScope + theme.key" :model-value="theme.priority" :disabled="!canStudy()"
          v-on="{ 'update:modelValue': priorityChange }" />
      </Card>
      <section v-if="items.length" class="topic-section" aria-labelledby="topic-words-title">
        <h2 id="topic-words-title">Слова темы</h2>
        <VocabularyDictionary
          :key="planStorageScope + theme.key"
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
      </section>
      <CollectionDialog v-if="editor" :session="editor" @close="close" @submit="save" />
    </template>
    <h1 v-else id="page-title">{{ canStudy() ? 'Тема недоступна' : 'Загружаем темы' }}</h1>
  </section>
</template>
