<script setup lang="ts">
import type { ArticleGenderResults } from '../../lib/trainers/articleGender/articleGenderSession.ts'
import TrainerResultSummary from './TrainerResultSummary.vue'

defineProps<{ results: ArticleGenderResults }>()
defineEmits<{ restart: []; catalog: [] }>()
</script>

<template>
  <TrainerResultSummary
    :metrics="[
      { label: 'Слов обработано', value: results.totalWords },
      { label: 'Правильные ответы', value: results.correctAnswers },
      { label: 'Ошибки', value: results.errors },
      { label: 'Точность', value: `${results.accuracyPercent}%` },
    ]"
    @restart="$emit('restart')"
    @catalog="$emit('catalog')"
  >
    <section v-if="results.mistakes.length" class="article-gender-mistakes" aria-labelledby="article-gender-mistakes-title">
      <h3 id="article-gender-mistakes-title">Слова для повторения</h3>
      <ul>
        <li v-for="mistake in results.mistakes" :key="mistake.wordId">
          <span class="article-gender-mistake-word" lang="el">{{ mistake.correctArticle }} {{ mistake.greek }}</span>
          <span>{{ mistake.russian }}</span>
          <span class="article-gender-mistake-selected">Ты выбрал <span lang="el">{{ mistake.selectedArticle }}</span></span>
        </li>
      </ul>
    </section>
    <p v-else class="article-gender-no-mistakes">Все ответы верны. Отличная работа!</p>
  </TrainerResultSummary>
</template>

<style scoped>
.article-gender-mistakes ul { display: grid; gap: var(--ui-space-2); list-style: none; padding: 0; margin: var(--ui-space-2) 0 0; }
.article-gender-mistakes li { display: grid; gap: var(--ui-space-1); padding: var(--ui-space-3); background: var(--muted); border-radius: var(--ui-radius-control); }
.article-gender-mistake-word { font-size: 1.125rem; font-weight: 700; }
.article-gender-mistake-selected { font-size: .9375rem; color: var(--muted-foreground); }
.article-gender-no-mistakes { color: var(--success); }
</style>
