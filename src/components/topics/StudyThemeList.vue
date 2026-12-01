<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import type { TopicAction } from '../../composables/useTopicEditor'
import { wordCount, type TopicMatch } from '../../lib/topicCatalog'
import { THEME_PRIORITIES, type StudyTheme, type ThemeKey } from '../../lib/studyCollections'
import type { TopicStats } from '../../lib/topicStats'
import Card from '../ui/Card.vue'
import TopicActions from './TopicActions.vue'
import { themeIcon } from './topicIcons'

defineProps<{ items: readonly TopicMatch[]; stats: ReadonlyMap<ThemeKey, TopicStats> }>()
const emit = defineEmits<{ manage: [theme: StudyTheme, action: TopicAction, trigger: HTMLElement] }>()
</script>

<template>
  <ul class="topic-grid">
    <li v-for="{ theme, matchedWords } in items" :key="theme.key">
      <Card class="topic-list-card">
        <RouterLink class="topic-card-link" :to="{ name: 'topic', params: { theme: theme.key } }" data-ui-focus>
          <span class="topic-icon"><component :is="themeIcon(theme)" :size="18" aria-hidden="true" /></span>
          <span class="topic-card-text">
            <strong>{{ theme.name }}</strong>
            <span class="topic-card-counts">
              <span>{{ wordCount(theme.ids.size) }}</span>
              <span v-if="stats.get(theme.key)?.due">К повтору {{ stats.get(theme.key)?.due }}</span>
              <span v-if="stats.get(theme.key)?.fresh">Новых {{ stats.get(theme.key)?.fresh }}</span>
            </span>
            <span v-if="theme.priority !== 'normal'" class="topic-priority">{{ THEME_PRIORITIES[theme.priority] }}</span>
            <span v-if="matchedWords" class="topic-match">Совпадения · {{ wordCount(matchedWords) }}</span>
          </span>
          <ChevronRight v-if="theme.kind === 'category'" :size="16" aria-hidden="true" class="topic-card-chevron" />
        </RouterLink>
        <TopicActions v-if="theme.kind === 'collection'" :name="theme.name"
          @select="(action, trigger) => emit('manage', theme, action, trigger)" />
      </Card>
    </li>
  </ul>
</template>
