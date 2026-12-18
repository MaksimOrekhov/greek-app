<script setup lang="ts">
import { draftControls } from '../../composables/useTrainerDraft.ts'
import { inject, nextTick, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { useEventListener, useMutationObserver, useResizeObserver } from '@vueuse/core'
import { ArrowLeft } from '@lucide/vue'
import Badge from '../ui/Badge.vue'
import Card from '../ui/Card.vue'
import Progress from '../ui/Progress.vue'
import Button from '../ui/button/Button.vue'
import '../../styles/trainers.css'

const props = defineProps<{
  title: string
  topic?: string
  message?: string
  progress?: { label: string; value: number; max: number; round?: string; detail?: string }
}>()

const { notice, guard, stage } = inject(draftControls)!
function reload() { window.location.reload() }
const session = useTemplateRef<HTMLElement>('session')
const action = shallowRef<HTMLElement | null>(null)
const titleElement = useTemplateRef<HTMLHeadingElement>('titleElement')

// Start each explanation at its context, not at the feedback below the fold.
watch(() => [stage.value, props.progress?.label, props.progress?.round] as const, async ([phase], previous) => {
  if (!props.progress || !phase || (phase !== 'review' && previous?.[0] === phase && previous?.[1])) return
  await nextTick()
  if (phase === 'review') titleElement.value?.focus({ preventScroll: true })
  else session.value?.querySelector<HTMLElement>('.trainer-exercise h2[tabindex], .match-option:enabled')?.focus({ preventScroll: true })
  session.value?.scrollIntoView({ block: 'start', behavior: 'instant' })
}, { flush: 'post', immediate: true })

// Native capture leaves Vue's event timestamp untouched, even when the clock is fixed.
useEventListener(session, ['click', 'keydown'], event => {
  if (notice.value !== 'conflict') guard(event)
}, { capture: true })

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
  <section ref="session" class="study-area trainer-page trainer-session" :class="{ 'trainer-active': progress, 'trainer-review': progress && stage === 'review' }">
    <Button as-child :size="progress ? 'icon' : 'default'" variant="ghost" class="trainer-back">
      <RouterLink :to="{ name: 'trainers' }" aria-label="К тренажёрам" title="К тренажёрам">
        <ArrowLeft :size="20" aria-hidden="true" /><span v-if="!progress">К тренажёрам</span>
      </RouterLink>
    </Button>
    <header class="trainer-heading">
      <p v-if="stage && progress" class="trainer-topic-heading">{{ topic || title }}</p>
      <p v-else-if="topic" class="trainer-topic-heading">{{ topic }}</p>
      <h1 ref="titleElement" tabindex="-1">{{ stage && progress ? (stage === 'review' ? 'Разбор ошибок' : 'Работа над ошибками') : title }}</h1>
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
    <Card v-else-if="notice === 'conflict'" class="trainer-panel" role="alert">
      <p>Тренировка изменилась в другой вкладке. Откройте актуальную версию.</p>
      <Button type="button" variant="outline" @click="reload">Обновить</Button>
    </Card>
    <template v-else>
      <p v-if="notice" role="status" class="trainer-storage-note">
        {{ notice === 'corrupt' ? 'Не удалось восстановить предыдущую тренировку.'
          : 'Не удалось сохранить тренировку на устройстве. После выхода прогресс может потеряться.' }}
      </p>
      <slot />
    </template>
  </section>
</template>
