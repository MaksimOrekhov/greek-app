<script setup lang="ts">
import type { ArticleGenderResults } from '../../lib/trainers/articleGender/articleGenderSession.ts'
import TrainerResultSummary from './TrainerResultSummary.vue'

defineProps<{ results: ArticleGenderResults }>()
defineEmits<{ restart: []; catalog: [] }>()
</script>

<template>
  <TrainerResultSummary
    :metrics="[
      { label: 'Правильные ответы', value: `${results.correctAnswers} из ${results.totalWords}` },
    ]"
    @restart="$emit('restart')"
    @catalog="$emit('catalog')"
  >
    <details v-if="results.mistakes.length" class="article-gender-mistakes">
      <summary>Слова для повторения</summary>
      <ul>
        <li v-for="mistake in results.mistakes" :key="mistake.wordId">
          <span class="article-gender-mistake-word" lang="el">{{ mistake.correctArticle }} {{ mistake.greek }}</span>
          <span>{{ mistake.russian }}</span>
          <span class="article-gender-mistake-selected">Ты выбрал <span lang="el">{{ mistake.selectedArticle }}</span></span>
        </li>
      </ul>
    </details>
  </TrainerResultSummary>
</template>

<style scoped>
.article-gender-mistakes ul { display: grid; gap: var(--ui-space-2); list-style: none; padding: 0; margin: var(--ui-space-2) 0 0; }
.article-gender-mistakes li { display: grid; gap: var(--ui-space-1); padding: var(--ui-space-3); background: var(--muted); border-radius: var(--ui-radius-control); }
.article-gender-mistake-word { font-size: 1.125rem; font-weight: 700; }
.article-gender-mistake-selected { font-size: .9375rem; color: var(--muted-foreground); }
.article-gender-mistakes summary { padding-block: 12px; min-height: 44px; cursor: pointer; font-weight: 650; color: var(--primary-hover); }
</style>
