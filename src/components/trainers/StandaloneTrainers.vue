<script setup lang="ts">
import TrainerDraftActions from './TrainerDraftActions.vue'
import { ArrowRight, BookOpen, CaseSensitive, Clock, Link2, MessagesSquare } from '@lucide/vue'
import { CLOCK_ROUNDS, CLOCK_SESSION_SIZE } from '../../lib/trainers/clockTime/types.ts'
import { readingTrainingSize } from '../../lib/trainers/catalog.ts'
import { words } from '../../data/words.ts'
import { ARTICLE_GENDER_ROUND_COUNT, ARTICLE_GENDER_SESSION_SIZE } from '../../lib/trainers/articleGender/articleGenderSession.ts'
import { DIALOGUE_ROUND_COUNT, DIALOGUE_SESSION_QUESTION_COUNT } from '../../lib/trainers/dialogue/sessionSize.ts'
import { TRAINER_ROUND_COUNT } from '../../lib/trainers/session.ts'
import { adaptWordsToTrainerPairs, VOCABULARY_MATCH_SESSION_PAIR_COUNT } from '../../lib/trainers/vocabularyMatch.ts'
import Badge from '../ui/Badge.vue'
import Card from '../ui/Card.vue'
import Button from '../ui/button/Button.vue'

const standalone = [
  {
    route: 'trainer-vocabulary-match-pairs', icon: Link2, title: 'Соедини пары: весь словарь',
    description: 'Находи соответствия между греческими словами и русскими переводами.',
    size: `${VOCABULARY_MATCH_SESSION_PAIR_COUNT} пар · ${TRAINER_ROUND_COUNT} раундов`,
    amount: `${adaptWordsToTrainerPairs(words).length} слов и выражений в словаре`,
  },
  {
    route: 'trainer-dialogues', icon: MessagesSquare, title: 'Продолжи диалог',
    description: 'Прочитай короткий разговор и выбери подходящую реплику.',
    size: `${DIALOGUE_SESSION_QUESTION_COUNT} заданий · ${DIALOGUE_ROUND_COUNT} раундов`,
  },
  {
    route: 'trainer-reading-comprehension', icon: BookOpen, title: 'Прочитай и пойми',
    description: 'Читай тексты на греческом и отвечай на вопросы по содержанию.',
    size: readingTrainingSize,
  },
  {
    route: 'trainer-noun-articles', icon: CaseSensitive, title: 'Выбери правильный артикль',
    description: 'Запоминай греческие существительные вместе с определённым артиклем.',
    size: `${ARTICLE_GENDER_SESSION_SIZE} слов · ${ARTICLE_GENDER_ROUND_COUNT} раундов`,
  },
  {
    route: 'trainer-clock-time', icon: Clock, title: 'Который час?',
    description: 'Читай часы, выставляй стрелки и узнавай время событий по-гречески.',
    size: `${CLOCK_SESSION_SIZE} заданий · ${CLOCK_ROUNDS} раундов`,
  },
]
</script>

<template>
  <section class="trainer-catalog-section" aria-labelledby="standalone-trainers">
    <h2 id="standalone-trainers">Самостоятельные тренировки</h2>
    <div class="trainer-standalone-grid">
      <Card v-for="trainer in standalone" :key="trainer.route" class="trainer-standalone-card">
        <h3><component :is="trainer.icon" :size="20" aria-hidden="true" /><span>{{ trainer.title }}</span></h3>
        <p>{{ trainer.description }}</p>
        <div class="trainer-standalone-size">
          <Badge>{{ trainer.size }}</Badge>
          <span v-if="trainer.amount">{{ trainer.amount }}</span>
        </div>
        <TrainerDraftActions :route="trainer.route" :title="trainer.title">
          <Button as-child variant="outline">
            <RouterLink :to="{ name: trainer.route }" :aria-label="`Начать: ${trainer.title}`">
              Начать <ArrowRight :size="16" aria-hidden="true" />
            </RouterLink>
          </Button>
        </TrainerDraftActions>
      </Card>
    </div>
  </section>
</template>
