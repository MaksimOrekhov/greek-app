<script setup lang="ts">
import { computed } from 'vue'
import { Button } from './ui/button'
import type { ReviewRating } from '../composables/useSpacedRepetition'
import { formatInterval } from '../composables/useSpacedRepetition'

const props = defineProps<{
  wordId: string
  getNextIntervalDays: (wordId: string, rating: ReviewRating) => number
}>()

const emit = defineEmits<{ rate: [rating: ReviewRating] }>()

const ratings: { value: ReviewRating; label: string }[] = [
  { value: 'again', label: 'Не знаю' },
  { value: 'hard', label: 'Знаю слабо' },
  { value: 'good', label: 'Знаю' },
  { value: 'easy', label: 'Знаю отлично' },
]

const intervalLabels = computed(() => Object.fromEntries(
  ratings.map(({ value }) => [value, formatInterval(props.getNextIntervalDays(props.wordId, value))]),
) as Record<ReviewRating, string>)
</script>

<template>
  <section class="review-ratings" aria-label="Оценка знания слова">
    <div class="rating-buttons">
      <Button
        variant="outline"
        v-for="rating in ratings"
        :key="rating.value"
        type="button"
        class="rating-button"
        :class="`rating-${rating.value}`"
        @click="emit('rate', rating.value)"
      >
        <strong>{{ rating.label }}</strong>
        <span>{{ intervalLabels[rating.value] }}</span>
      </Button>
    </div>
  </section>
</template>


<style scoped>
.rating-buttons {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ui-space-2);
}
.rating-buttons .rating-button[data-slot='button'] {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-height: 52px;
  padding: 4px;
  background: var(--surface);
  border-color: var(--control-border);
  color: var(--foreground);
  font: 600 .875rem/1.25 var(--font-app);
}
.rating-buttons .rating-button[data-slot='button']:hover { background: var(--secondary); border-color: var(--primary); }
.rating-buttons .rating-button[data-slot='button']:active { background: var(--accent); }
.rating-buttons .rating-button strong { font-size: .75rem; }
.rating-buttons .rating-button span { color: var(--muted-foreground); font-size: .75rem; font-weight: 500; }
@media (min-width: 600px) {
  .rating-buttons { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
</style>
