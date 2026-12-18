<script setup lang="ts">
import { computed, inject, shallowRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { ArrowRight, RotateCcw } from '@lucide/vue'
import { trainerScopeKey } from '../../composables/trainerScope.ts'
import { draftProgress, formats, openDraft } from '../../lib/trainers/draftStorage.ts'
import ResponsiveDialog from '../ui/ResponsiveDialog.vue'
import Button from '../ui/button/Button.vue'

const props = defineProps<{ route: string; title: string; topic?: string }>()
const router = useRouter()
const profile = inject(trainerScopeKey)!
const target = computed(() => ({ name: props.route, params: props.topic ? { topicId: props.topic } : {} }))
const confirm = shallowRef(false)
const warning = shallowRef('')
function read() {
  const store = openDraft(profile.value, formats[props.route]!, props.topic)
  const draft = store.restore()
  return { store, review: draft && 'review' in draft.session, progress: draft && draftProgress(draft.session) }
}
const preview = shallowRef(read())
const label = computed(() => (preview.value.review ? 'Продолжить работу над ошибками' : 'Продолжить')
  + ' · ' + preview.value.progress?.join(' из '))

function refresh(event: StorageEvent) {
  if (!preview.value.store.owns(event.key)) return
  if (confirm.value) warning.value = 'Тренировка изменилась в другой вкладке.'
  confirm.value = false
  preview.value = read()
}
useEventListener('storage', refresh)

function restart() {
  confirm.value = false
  if (preview.value.store.save(null) !== 'current') {
    warning.value = 'Не удалось сбросить тренировку. Обновите страницу.'
    preview.value = read()
    return
  }
  preview.value = read()
  void router.push(target.value)
}
</script>

<template>
  <div v-if="preview.progress" class="trainer-draft">
    <strong v-if="topic">{{ title }}</strong>
    <div class="draft-actions">
      <Button as-child variant="primary">
        <RouterLink :to="target" :aria-label="label + ' — ' + title">
          {{ label }} <ArrowRight :size="16" aria-hidden="true" />
        </RouterLink>
      </Button>
      <ResponsiveDialog v-model:open="confirm" title="Начать заново?"
        :description="'Прогресс «' + title + '» в этой тренировке будет потерян.'">
        <template #trigger>
          <Button type="button" variant="ghost" :aria-label="'Начать заново — ' + title">
            <RotateCcw :size="16" aria-hidden="true" /> Начать заново
          </Button>
        </template>
        <div class="draft-actions">
          <Button type="button" variant="outline" @click="confirm = false">Отмена</Button>
          <Button type="button" variant="primary" @click="restart">Начать заново</Button>
        </div>
      </ResponsiveDialog>
    </div>
  </div>
  <slot v-else />
  <p v-if="warning" role="status">{{ warning }}</p>
</template>

<style scoped>
.trainer-draft {
  grid-column: 1 / -1;
  width: 100%;
  min-width: 0;
  display: grid;
  gap: var(--ui-space-2);
  border-top: 1px solid var(--border);
  padding-top: var(--ui-space-3);
}
.draft-actions { display: flex; flex-wrap: wrap; gap: var(--ui-space-2); }
.draft-actions :is(a, button) {
  min-height: 44px;
  min-width: 44px;
  height: auto;
  white-space: normal;
  flex: 1 1 max-content;
  justify-content: center;
}
</style>
