<script setup lang="ts">
import { Quote, Volume2 } from '@lucide/vue'
import Card from './ui/Card.vue'
import type { WordExample } from '../data/words'
import { useGreekSpeech } from '../composables/useGreekSpeech'

defineProps<{
  examples: WordExample[]
  frontLanguage: 'greek' | 'russian'
  revealed: boolean
}>()

const { isSpeechSupported, speechMessage, speakGreek } = useGreekSpeech()
</script>

<template>
  <Card v-if="examples.length" role="region" class="examples-panel study-examples" aria-labelledby="examples-title">
    <h2 id="examples-title" class="examples-heading">
      <span class="examples-icon"><Quote :size="17" aria-hidden="true" /></span>В контексте
    </h2>
    <template v-if="frontLanguage === 'greek' || revealed">
      <article v-for="(example, index) in examples" :key="`${example.greek}-${index}`" class="example-item">
        <div class="example-greek-line">
          <p class="example-greek" lang="el">{{ example.greek }}</p>
          <button v-if="isSpeechSupported" type="button" class="speech-button" :aria-label="`Прослушать пример: ${example.greek}`" title="Прослушать пример по-гречески" @click="speakGreek(example.greek)">
            <Volume2 :size="20" aria-hidden="true" />
          </button>
        </div>
        <p class="example-transliteration">{{ example.transliteration }}</p>
        <p v-if="speechMessage" class="speech-message" role="status">{{ speechMessage }}</p>
        <p v-if="revealed" class="example-translation">{{ example.russian }}</p>
      </article>
    </template>
    <p v-else class="example-locked">Переверните карточку, чтобы увидеть пример</p>
  </Card>
</template>


<style scoped>
.study-examples { margin-top: 0; font-family: var(--font-app); }
.study-examples h2 { margin: 0 0 8px; font: 700 1rem/1.3 var(--font-heading); }
.study-examples .examples-icon { flex: none; padding: 0; color: var(--primary); }
.study-examples .example-item { overflow-wrap: anywhere; }
.study-examples .example-greek { min-width: 0; font: 500 1.1875rem/1.4 var(--font-greek); color: var(--foreground); }
.study-examples .example-transliteration, .study-examples .example-locked { color: var(--muted-foreground); font-size: .875rem; }
.study-examples .example-translation { color: var(--foreground); font-size: .9375rem; }
.study-examples .speech-button { min-width: var(--ui-control); min-height: var(--ui-control); margin: 0; border-color: var(--control-border); }
</style>
