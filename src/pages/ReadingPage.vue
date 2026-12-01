<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import ReadingGuide from '../components/ReadingGuide.vue'
import { Button } from '../components/ui/button'
import '../styles/theory.css'
</script>

<template>
  <section class="study-area theory-page theory-reading" aria-labelledby="page-title">
    <Button as-child variant="ghost" class="theory-back">
      <RouterLink :to="{ name: 'theory' }"><ArrowLeft :size="18" aria-hidden="true" />К каталогу теории</RouterLink>
    </Button>
    <header class="theory-page-heading">
      <h1 id="page-title">Читаем по-гречески</h1>
      <p>Сочетания букв и их примерное чтение по-русски.</p>
    </header>
    <ReadingGuide />
  </section>
</template>
