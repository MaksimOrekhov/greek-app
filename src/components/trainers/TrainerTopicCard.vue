<script setup lang="ts">
import TrainerDraftActions from './TrainerDraftActions.vue'
import { ArrowRight, BookOpen } from '@lucide/vue'
import type { TrainerTopic } from '../../data/trainers/types.ts'
import { trainerExercises } from '../../lib/trainers/catalog.ts'
import Button from '../ui/button/Button.vue'
import CollapsiblePanel from '../ui/CollapsiblePanel.vue'

defineProps<{ topic: TrainerTopic }>()
const open = defineModel<boolean>('open', { required: true })
</script>

<template>
  <article class="trainer-topic-card">
    <h3 class="visually-hidden">{{ topic.title }}</h3>
    <CollapsiblePanel v-model:open="open">
      <template #heading>
        <BookOpen :size="20" aria-hidden="true" />
        <span class="trainer-topic-copy">
          <strong>{{ topic.title }}</strong>
          <span class="trainer-topic-description">{{ topic.description }}</span>
          <span class="trainer-topic-count">Упражнений: {{ topic.availableExercises.length }}</span>
        </span>
      </template>

      <ul class="trainer-topic-links">
        <li v-for="exercise in topic.availableExercises" :key="exercise">
          <TrainerDraftActions :route="trainerExercises[exercise].route" :title="trainerExercises[exercise].title" :topic="topic.id">
            <Button as-child variant="outline">
              <RouterLink :to="{ name: trainerExercises[exercise].route, params: { topicId: topic.id } }">
                <span>{{ trainerExercises[exercise].title }}</span>
                <ArrowRight :size="16" aria-hidden="true" />
              </RouterLink>
            </Button>
          </TrainerDraftActions>
        </li>
      </ul>
    </CollapsiblePanel>
  </article>
</template>
