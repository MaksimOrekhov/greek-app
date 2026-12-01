<script setup lang="ts">
import { ArrowLeft, Play, RotateCcw } from '@lucide/vue'
import { computed, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import PracticeResults from '../components/study/PracticeResults.vue'
import PracticeSession from '../components/study/PracticeSession.vue'
import Alert from '../components/ui/Alert.vue'
import Card from '../components/ui/Card.vue'
import Checkbox from '../components/ui/Checkbox.vue'
import Skeleton from '../components/ui/Skeleton.vue'
import { Button } from '../components/ui/button'
import { useSpacedRepetition } from '../composables/useSpacedRepetition'
import { useStudyPractice } from '../composables/useStudyPractice'

const props = defineProps<{ canStudy: () => boolean; syncWordPreferences: () => void }>()
const route = useRoute()
const {
  theme, storageKey, storageNotice, state, card, frequency, language, flipped, includePaused, availableIds, result,
  retryCount, actions,
} = useStudyPractice({
  ...props,
  themeKey: () => route.name === 'topic-practice' ? route.params.theme : undefined,
})
const { progress, now } = useSpacedRepetition()
const page = useTemplateRef('practice-page')
const back = computed(() => theme.value
  ? { name: 'topic', params: { theme: theme.value.key } }
  : { name: 'topics' })
const storageMessages = {
  unconfirmed: 'Практика доступна, но сохранение занятия на устройстве не подтверждено. После перезагрузки текущий сеанс может не восстановиться.',
  corrupt: 'Сохранённое занятие повреждено. Можно начать новую практику.',
  conflict: 'Сохранённое занятие изменилось в другой вкладке. Несохранённые действия этой вкладки не перенесены.',
}

watch([state, card, storageKey], ([current, word, key], [previous, previousWord, previousKey]) => {
  if (route.name !== 'topic-practice') return
  if (key === previousKey && (current === previous || (word === previousWord && word))) return
  const target = page.value?.querySelector<HTMLElement>(
    word ? '.card-flip' : current ? '.practice-result-title' : '#page-title',
  )
  target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'nearest' })
}, { flush: 'post' })
</script>

<template>
  <section ref="practice-page" class="study-area daily-study study-learning practice-page" aria-labelledby="page-title">
    <header class="practice-header">
      <Button v-if="!result || card" as-child variant="ghost" class="practice-back">
        <RouterLink :to="back"><ArrowLeft :size="18" aria-hidden="true" />{{ theme ? 'К теме' : 'К темам' }}</RouterLink>
      </Button>
      <p v-if="theme" class="practice-topic">{{ theme.name }}</p>
      <h1 id="page-title" tabindex="-1" data-ui-focus>Свободная практика</h1>
    </header>

    <Alert v-if="storageNotice" variant="warning">{{ storageMessages[storageNotice] }}</Alert>
    <template v-if="!canStudy()">
      <Alert>Загружаем темы</Alert>
      <Skeleton class="practice-loading" />
    </template>
    <Alert v-else-if="!theme">Тема недоступна. Можно вернуться к списку тем.</Alert>
    <PracticeSession v-else-if="card && state" :key="storageKey + ':' + card.greek" :card="card" :state="state"
      :language="language" :flipped="flipped" :frequency="frequency" :progress="progress[card.greek]" :now="now"
      :actions="actions" />
    <Card v-else-if="!theme.ids.size && !result" class="practice-summary">
      <Alert>В этой теме пока нет слов. Добавьте слова на странице темы.</Alert>
    </Card>
    <Card v-else class="practice-summary">
      <PracticeResults v-if="result" :result="result" />
      <template v-else>
        <p class="practice-word-count">Доступно слов <strong>{{ availableIds.size }}</strong></p>
        <p class="practice-note">Оценки действуют только в этой практике. Дневной план и расписание повторений сохраняются.</p>
      </template>
      <label v-if="theme.ids.size" class="practice-paused">
        <Checkbox :model-value="includePaused" label="Включить исключённые слова"
          v-on="{ 'update:modelValue': actions.setIncludePaused }" />
        <span>Включить исключённые слова</span>
      </label>
      <Alert v-if="theme.ids.size && !availableIds.size">Все слова исключены из повторения. Их можно включить на время практики.</Alert>
      <Alert v-else-if="!theme.ids.size">В этой теме больше нет слов.</Alert>
      <div class="practice-summary-actions">
        <template v-if="result">
          <Button v-if="retryCount" type="button" v-on="{ click: actions.repeat }">
            <RotateCcw :size="18" aria-hidden="true" />Повторить незнакомые · {{ retryCount }}
          </Button>
          <Button type="button" :variant="retryCount ? 'outline' : 'primary'" :disabled="!availableIds.size"
            v-on="{ click: actions.start }">Начать заново</Button>
          <Button as-child variant="ghost"><RouterLink :to="back">К теме</RouterLink></Button>
        </template>
        <Button v-else type="button" :disabled="!availableIds.size" v-on="{ click: actions.start }">
          <Play :size="18" aria-hidden="true" />Начать практику
        </Button>
      </div>
      <p v-if="result" class="practice-note">Дневной план не изменён</p>
    </Card>
  </section>
</template>

<style src="../styles/study-learning.css"></style>
<style src="../styles/study-practice.css"></style>
