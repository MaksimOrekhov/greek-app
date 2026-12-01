<script setup lang="ts">
import TheoryCatalog from '../components/theory/TheoryCatalog.vue'
import '../styles/theory.css'
</script>

<template>
  <section class="study-area theory-page theory-index" aria-labelledby="theory-title">
    <header class="theory-page-heading">
      <h1 id="theory-title">Теория по полочкам</h1>
      <p>Короткие шпаргалки и подробные объяснения грамматики.</p>
    </header>
    <TheoryCatalog />
  </section>
</template>
