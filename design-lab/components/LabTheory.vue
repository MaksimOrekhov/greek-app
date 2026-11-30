<script setup lang="ts">
import { BookOpen, Lightbulb } from '@lucide/vue'
import { renderTheoryMarkdown } from '../../src/data/theory/markdown'
import article from '../../src/data/theory/content/definite-article/summary.md?raw'

const blocks = article.trim().split('\n\n')
const intro = renderTheoryMarkdown(blocks[0], 'summary')
const cases = renderTheoryMarkdown(blocks[1], 'summary')
const rule = renderTheoryMarkdown(blocks[2], 'summary')
const examples = renderTheoryMarkdown(blocks.slice(3).join('\n\n'), 'summary')
</script>

<template>
  <article class="theory-screen" aria-labelledby="theory-title">
    <header class="screen-heading">
      <div>
        <p class="screen-topic"><BookOpen :size="17" aria-hidden="true" />Теория · Грамматика</p>
        <h1 id="theory-title">Определённый артикль</h1>
      </div>
      <span class="article-sample" lang="el" aria-hidden="true">ο · η · το</span>
    </header>
    <div class="theory-layout">
      <div class="theory-intro theory-prose" v-html="intro"></div>
      <section class="theory-table">
        <h2>Формы артикля</h2>
        <div class="theory-prose" v-html="cases"></div>
      </section>
      <aside class="theory-rule">
        <h2><Lightbulb :size="20" aria-hidden="true" />Важное правило</h2>
        <div class="theory-prose" v-html="rule"></div>
      </aside>
      <section class="theory-examples">
        <div class="theory-prose" v-html="examples"></div>
      </section>
    </div>
  </article>
</template>
