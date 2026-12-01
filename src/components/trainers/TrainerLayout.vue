<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import Badge from '../ui/Badge.vue'
import Card from '../ui/Card.vue'
import Progress from '../ui/Progress.vue'
import Button from '../ui/button/Button.vue'
import '../../styles/trainers.css'

defineProps<{
  title: string
  topic?: string
  message?: string
  progress?: { label: string; value: number; max: number; round?: string; detail?: string }
}>()
</script>

<template>
  <section class="study-area trainer-page trainer-session">
    <Button as-child variant="ghost" class="trainer-back">
      <RouterLink :to="{ name: 'trainers' }"><ArrowLeft :size="16" aria-hidden="true" /> К тренажёрам</RouterLink>
    </Button>
    <header class="trainer-heading">
      <p v-if="topic" class="trainer-topic-heading">{{ topic }}</p>
      <h1>{{ title }}</h1>
    </header>
    <div v-if="progress" class="trainer-progress">
      <div class="trainer-progress-meta" aria-live="polite">
        <span>{{ progress.label }}</span>
        <Badge v-if="progress.round">{{ progress.round }}</Badge>
        <span v-if="progress.detail">{{ progress.detail }}</span>
      </div>
      <Progress :value="progress.value" :max="progress.max" :label="progress.label" />
    </div>
    <Card v-if="message" class="trainer-panel"><p>{{ message }}</p></Card>
    <slot v-else />
  </section>
</template>
