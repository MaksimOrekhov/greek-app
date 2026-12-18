<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { ArrowRight, Check, X } from '@lucide/vue'
import type { NominativeArticle } from '../../lib/trainers/articleGender/articleGenderTypes.ts'
import type { ArticleGenderQuestion } from '../../lib/trainers/articleGender/articleGenderSession.ts'
import Button from '../ui/button/Button.vue'
import TrainerFeedback from './TrainerFeedback.vue'

const props = defineProps<{ question: ArticleGenderQuestion; continueLabel: string }>()
const emit = defineEmits<{ answer: [article: NominativeArticle]; advance: [] }>()
const promptHeading = useTemplateRef<HTMLHeadingElement>('promptHeading')
const nextAction = useTemplateRef<InstanceType<typeof Button>>('nextAction')
const genderNames: Record<NominativeArticle, string> = { ο: 'мужского', η: 'женского', το: 'среднего' }

watch(() => props.question.answered, (answered) => {
  if (answered) nextAction.value?.$el.focus({ preventScroll: true })
}, { flush: 'post' })

function selectArticle(article: NominativeArticle): void {
  if (!props.question.answered) emit('answer', article)
}

function focusPrompt(): void {
  promptHeading.value?.focus()
}

defineExpose({ focusPrompt })
</script>

<template>
  <div class="trainer-exercise article-gender-exercise" aria-labelledby="article-gender-word">
    <div class="article-gender-prompt">
      <h2 id="article-gender-word" ref="promptHeading" tabindex="-1" lang="el">{{ question.noun.greek }}</h2>
      <p class="article-gender-translation" lang="ru">{{ question.noun.russian }}</p>
      <p class="trainer-instruction">Выбери подходящий артикль</p>
    </div>

    <div class="article-gender-options" role="group" aria-label="Варианты артикля">
      <Button
        v-for="article in question.optionOrder" :key="article"
        class="trainer-option article-gender-option" variant="outline" type="button"
        :class="{
          'is-correct': question.answered && article === question.noun.article,
          'is-wrong': question.answered && article === question.selectedArticle && !question.isCorrect,
        }"
        :disabled="question.answered" :aria-pressed="question.selectedArticle === article"
        @click="selectArticle(article)"
      >
        <span class="visually-hidden" lang="ru">Артикль </span><span lang="el">{{ article }}</span>
        <template v-if="question.answered && article === question.noun.article">
          <Check :size="16" aria-hidden="true" /><span class="visually-hidden">Правильно</span>
        </template>
        <template v-else-if="question.answered && article === question.selectedArticle">
          <X :size="16" aria-hidden="true" /><span class="visually-hidden">Ошибка</span>
        </template>
      </Button>
    </div>

    <template v-if="question.answered">
      <TrainerFeedback :tone="question.isCorrect ? 'success' : 'error'" :title="question.isCorrect ? 'Правильно!' : 'Пока неверно'" :autofocus="false">
        <p class="article-gender-answer"><strong lang="el">{{ question.noun.article }} {{ question.noun.greek }}</strong> — <span lang="ru">{{ question.noun.russian }}</span></p>
        <p v-if="question.isCorrect">Правильно. Это слово {{ genderNames[question.noun.article] }} рода; запоминай сочетание целиком.</p>
        <p v-else>Ты выбрал <span lang="el">{{ question.selectedArticle }}</span>. Правильный артикль — <span lang="el">{{ question.noun.article }}</span>; слово {{ genderNames[question.noun.article] }} рода.</p>
        <p v-if="question.noun.noteRu" class="article-gender-note">{{ question.noun.noteRu }}</p>
      </TrainerFeedback>
      <Button ref="nextAction" class="trainer-action article-gender-next" variant="primary" type="button" @click="$emit('advance')">
        {{ continueLabel }} <ArrowRight :size="16" aria-hidden="true" />
      </Button>
    </template>
  </div>
</template>

<style scoped>
.article-gender-prompt { display: grid; gap: var(--ui-space-1); text-align: center; }
.article-gender-prompt h2 { font-size: clamp(1.75rem, 6vw, 2rem); text-wrap: balance; }
.article-gender-translation { color: var(--muted-foreground); font-size: 1.125rem; }
.article-gender-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--ui-space-2); }
.article-gender-exercise .article-gender-option {
  position: relative;
  min-height: 54px;
  padding-inline: var(--ui-space-1) var(--ui-space-5);
  text-align: center;
}
.article-gender-option > svg { position: absolute; inset-inline-end: var(--ui-space-1); }
.article-gender-option [lang='el'] { font-size: 1.5rem; }
.article-gender-answer strong { font-size: 1.125rem; }
</style>
