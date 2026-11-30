<script setup lang="ts">
import { reactive, useTemplateRef } from 'vue'
import StudyModeToggle, { type StudyLanguage } from '../StudyModeToggle.vue'
import { DEFAULT_STUDY_LIMITS, type StudyLimits } from '../../lib/dailyStudy'

const props = defineProps<{ settings: StudyLimits }>()
const language = defineModel<StudyLanguage>('language', { required: true })
const emit = defineEmits<{ save: [limits: StudyLimits] }>()
const dialog = useTemplateRef<HTMLDialogElement>('settings-dialog')
const draft = reactive({ ...DEFAULT_STUDY_LIMITS })

function open() {
  const { reviewLimit, newLimit, adaptive } = props.settings
  Object.assign(draft, { reviewLimit, newLimit, adaptive })
  dialog.value?.showModal()
}

function save() {
  emit('save', { ...draft })
  dialog.value?.close()
}
</script>

<template>
  <button class="secondary-action plan-settings" type="button" aria-haspopup="dialog" @click="open">
    <svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="white"/><circle cx="15" cy="17" r="2.5" fill="white"/>
    </svg>
    Настройки
  </button>
  <dialog ref="settings-dialog" class="study-settings-dialog" aria-labelledby="study-settings-title">
    <form class="study-settings-form" @submit.prevent="save">
      <header>
        <h2 id="study-settings-title">Настройки обучения</h2>
        <button type="button" class="secondary-action settings-close" aria-label="Закрыть настройки" autofocus @click="dialog?.close()">×</button>
      </header>
      <label for="review-goal">Повторений в день</label>
      <input id="review-goal" v-model.number="draft.reviewLimit" type="number" min="10" max="200" step="5" inputmode="numeric" required>
      <label for="new-goal">Новых слов в день</label>
      <input id="new-goal" v-model.number="draft.newLimit" type="number" min="0" max="30" step="1" inputmode="numeric" required>
      <label class="adaptive-control">
        <input v-model="draft.adaptive" type="checkbox" aria-describedby="adaptive-help">
        Адаптивное обучение
      </label>
      <p id="adaptive-help">При большой очереди повторений новые слова подождут.</p>
      <StudyModeToggle v-model="language" />
      <div class="settings-actions">
        <button type="button" class="secondary-action" @click="Object.assign(draft, DEFAULT_STUDY_LIMITS)">Сбросить</button>
        <button class="primary-action" type="submit">Сохранить</button>
      </div>
    </form>
  </dialog>
</template>
