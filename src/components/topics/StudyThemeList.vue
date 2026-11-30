<script setup lang="ts">
import { THEME_PRIORITIES, type StudyTheme, type ThemeKey } from '../../lib/studyCollections'

defineProps<{
  title: string
  themes: StudyTheme[]
  stats: ReadonlyMap<ThemeKey, { due: number; fresh: number }>
}>()
</script>

<template>
  <section class="study-theme-list">
    <h2>{{ title }}</h2>
    <p v-if="!themes.length" class="study-small-note">Тем пока нет.</p>
    <ul v-else>
      <li v-for="theme in themes" :key="theme.key">
        <RouterLink :to="{ name: 'topic', params: { theme: theme.key } }">
          <div>
            <strong>{{ theme.name }}</strong>
            <span>Слов {{ theme.ids.size }} · к повтору {{ stats.get(theme.key)?.due ?? 0 }} · новых {{ stats.get(theme.key)?.fresh ?? 0 }}</span>
          </div>
          <span class="study-theme-priority">{{ THEME_PRIORITIES[theme.priority] }}</span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
