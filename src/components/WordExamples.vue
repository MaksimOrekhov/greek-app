<script setup lang="ts">
import { BookOpenText, Volume2 } from '@lucide/vue'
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
  <Card v-if="examples.length" role="region" class="study-examples" aria-labelledby="examples-title">
    <h2 id="examples-title"><BookOpenText :size="18" aria-hidden="true" />В контексте</h2>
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
.study-examples { padding: var(--ui-space-3) var(--ui-space-4); font-family: var(--font-app); }
.study-examples h2 { display: flex; align-items: center; gap: var(--ui-space-2); margin: 0 0 8px; font-size: 1rem; font-weight: 650; }
.study-examples h2 svg { flex-shrink: 0; color: var(--primary); }
.study-examples .example-item { padding: 8px 0 4px; margin: 0; border: 0; border-top: 1px solid var(--border); border-radius: 0; background: transparent; overflow-wrap: anywhere; }
.study-examples .example-item + .example-item { margin-top: 8px; }
.study-examples .example-greek-line { display: flex; align-items: center; justify-content: space-between; gap: var(--ui-space-2); }
.study-examples .example-greek { min-width: 0; font: 550 1.125rem/1.45 var(--font-app); color: var(--foreground); }
.study-examples .example-transliteration, .study-examples .example-locked { color: var(--muted-foreground); font-size: .875rem; }
.study-examples .example-translation { color: var(--foreground); font-size: .9375rem; }
.study-examples .speech-button { min-width: var(--ui-control); min-height: var(--ui-control); margin: 0; border-color: var(--control-border); }
</style>
