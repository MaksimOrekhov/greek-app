<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'
import { useMutationObserver, useResizeObserver } from '@vueuse/core'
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

const session = useTemplateRef<HTMLElement>('session')
const action = shallowRef<HTMLElement | null>(null)

// Exercises replace the button between steps. Reserve its rendered height, including wrapped labels.
function findAction() {
  const button = session.value?.querySelector<HTMLElement>('.trainer-active .trainer-action') ?? null
  if (action.value === button) return
  action.value = button
  measureAction()
}

function measureAction() {
  const root = document.documentElement.style
  if (action.value) root.setProperty('--trainer-action-height', `${action.value.offsetHeight}px`)
  else root.removeProperty('--trainer-action-height')
}

onMounted(findAction)
useMutationObserver(session, findAction, { childList: true, subtree: true })
useResizeObserver(action, measureAction, { box: 'border-box' })
onBeforeUnmount(() => document.documentElement.style.removeProperty('--trainer-action-height'))
</script>

<template>
  <section ref="session" class="study-area trainer-page trainer-session" :class="{ 'trainer-active': progress }">
    <Button as-child :size="progress ? 'icon' : 'default'" variant="ghost" class="trainer-back">
      <RouterLink :to="{ name: 'trainers' }" aria-label="К тренажёрам" title="К тренажёрам">
        <ArrowLeft :size="20" aria-hidden="true" /><span v-if="!progress">К тренажёрам</span>
      </RouterLink>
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
