<script setup lang="ts">
import { computed } from 'vue'
import { RefreshCw, Volume2 } from '@lucide/vue'
import Badge from './ui/Badge.vue'
import type { WordCard } from '../data/words'
import { useGreekSpeech } from '../composables/useGreekSpeech'
import type { StudyLanguage } from './StudyModeToggle.vue'

const props = defineProps<{
  word: WordCard
  frontLanguage: StudyLanguage
  flipped: boolean
}>()

const emit = defineEmits<{ flip: [] }>()
const { isSpeechSupported, speechMessage, speakGreek } = useGreekSpeech()

const frontWord = computed(() => props.frontLanguage === 'greek' ? props.word.greek : props.word.russian)
const backWord = computed(() => props.frontLanguage === 'greek' ? props.word.russian : props.word.greek)
const frontLanguageName = computed(() => props.frontLanguage === 'greek' ? 'Греческий' : 'Русский')
const backLanguageName = computed(() => props.frontLanguage === 'greek' ? 'Русский' : 'Греческий')
</script>

<template>
  <div
    class="flashcard"
    :class="{ 'is-flipped': flipped }"
    role="group"
    aria-label="Карточка слова"
    @click="emit('flip')"
  >
    <span class="card-face card-front" :inert="flipped" :aria-hidden="flipped || undefined">
      <span class="card-topline">
        <Badge class="card-category">{{ word.category }}</Badge>
        <span class="face-label">{{ frontLanguageName }}</span>
      </span>
      <span class="card-center">
        <span class="word-text" :class="{ 'is-greek': frontLanguage === 'greek' }" :lang="frontLanguage === 'greek' ? 'el' : 'ru'">{{ frontWord }}</span>
        <span v-if="frontLanguage === 'greek'" class="pronunciation">
          <button v-if="isSpeechSupported" type="button" class="speech-button" :aria-label="`Прослушать: ${word.greek}`" title="Прослушать по-гречески" @click.stop="speakGreek(word.greek)" @keydown.stop>
            <Volume2 :size="20" aria-hidden="true" />
          </button>
          примерно: {{ word.transliteration }}
        </span>
        <span v-if="speechMessage" class="speech-message" role="status">{{ speechMessage }}</span>
      </span>
      <span class="card-hint"><RefreshCw :size="16" aria-hidden="true" />Показать ответ</span>
    </span>
    <span class="card-face card-back" :inert="!flipped" :aria-hidden="!flipped || undefined">
      <span class="card-topline">
        <Badge class="card-category">{{ word.category }}</Badge>
        <span class="face-label">{{ backLanguageName }}</span>
      </span>
      <span class="card-center">
        <span class="word-text" :class="{ 'is-greek': frontLanguage === 'russian' }" :lang="frontLanguage === 'russian' ? 'el' : 'ru'">{{ backWord }}</span>
        <span v-if="frontLanguage === 'russian'" class="pronunciation">
          <button v-if="isSpeechSupported" type="button" class="speech-button" :aria-label="`Прослушать: ${word.greek}`" title="Прослушать по-гречески" @click.stop="speakGreek(word.greek)" @keydown.stop>
            <Volume2 :size="20" aria-hidden="true" />
          </button>
          примерно: {{ word.transliteration }}
        </span>
        <span v-if="speechMessage" class="speech-message" role="status">{{ speechMessage }}</span>
      </span>
      <span class="card-hint"><RefreshCw :size="16" aria-hidden="true" />Лицевая сторона</span>
    </span>
    <button
      type="button"
      class="card-flip"
      data-ui-focus
      :aria-label="flipped ? `${backWord}. Вернуться к лицевой стороне` : `${frontWord}. Показать ответ`"
      :aria-expanded="flipped"
      @click.stop="emit('flip')"
    >
      <span class="visually-hidden">{{ flipped ? 'Вернуться к лицевой стороне' : 'Показать ответ' }}</span>
    </button>
  </div>
</template>
