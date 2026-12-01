<script setup lang="ts">
import { CalendarDays, LibraryBig, Plus } from '@lucide/vue'
import type { StudyTheme } from '../../lib/studyCollections'
import Card from '../ui/Card.vue'
import { Button } from '../ui/button'

defineProps<{ theme: StudyTheme; ready: boolean; scheduled: boolean; planNote: string }>()
</script>

<template>
  <div v-if="theme.ids.size" class="topic-study-options">
    <Card class="topic-study-option">
      <Button v-if="scheduled" as-child>
        <RouterLink :to="{ name: 'cards', query: { theme: theme.key } }"><CalendarDays :size="18" aria-hidden="true" />Учить по плану</RouterLink>
      </Button>
      <Button v-else type="button" disabled><CalendarDays :size="18" aria-hidden="true" />Учить по плану</Button>
      <p>{{ planNote }}</p>
    </Card>
    <Card class="topic-study-option">
      <Button v-if="ready" as-child variant="outline">
        <RouterLink :to="{ name: 'topic-practice', params: { theme: theme.key } }"><LibraryBig :size="18" aria-hidden="true" />Свободная практика</RouterLink>
      </Button>
      <Button v-else variant="outline" type="button" disabled><LibraryBig :size="18" aria-hidden="true" />Свободная практика</Button>
      <p>Практика по теме без изменений дневного плана и расписания повторений.</p>
    </Card>
  </div>
  <Card v-else class="topic-empty">В этой теме пока нет слов. Добавьте слова из словаря, чтобы начать занятие.</Card>
  <Button v-if="theme.kind === 'collection' && ready" as-child variant="outline" class="topic-add-words">
    <RouterLink :to="{ name: 'dictionary', query: { addTo: theme.id } }"><Plus :size="18" aria-hidden="true" />Добавить слова</RouterLink>
  </Button>
</template>
