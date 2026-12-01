<script setup lang="ts">
import type { practiceResult } from '../../lib/studyPractice'

defineProps<{ result: ReturnType<typeof practiceResult> }>()
</script>

<template>
  <h2 tabindex="-1" class="practice-result-title" data-ui-focus>Практика завершена</h2>
  <dl class="practice-result-counts">
    <div><dt>Слов в порции</dt><dd>{{ result.total }}</dd></div>
    <div><dt>Просмотрено</dt><dd>{{ result.seen }}</dd></div>
    <div><dt>Знаю</dt><dd>{{ result.known }}</dd></div>
    <div><dt>Не знаю</dt><dd>{{ result.unknown }}</dd></div>
    <div v-if="result.unrated"><dt>Просмотрено без оценки</dt><dd>{{ result.unrated }}</dd></div>
  </dl>
</template>
