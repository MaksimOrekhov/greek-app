<script setup lang="ts">
import { Settings2 } from '@lucide/vue'
import { reactive, shallowRef, watch } from 'vue'
import StudyModeToggle, { type StudyLanguage } from '../StudyModeToggle.vue'
import Input from '../ui/Input.vue'
import ResponsiveDialog from '../ui/ResponsiveDialog.vue'
import Switch from '../ui/Switch.vue'
import { Button } from '../ui/button'
import { DEFAULT_STUDY_LIMITS, type StudyLimits } from '../../lib/dailyStudy'

const props = defineProps<{ settings: StudyLimits; language: StudyLanguage }>()
const emit = defineEmits<{ save: [limits: StudyLimits, language: StudyLanguage] }>()
const open = shallowRef(false)
const restoreFocus = shallowRef<HTMLElement | null>(null)
const draft = reactive({ ...DEFAULT_STUDY_LIMITS })
const draftLanguage = shallowRef<StudyLanguage>('greek')

watch(open, (isOpen) => {
  if (isOpen) {
    const { reviewLimit, newLimit, adaptive } = props.settings
    Object.assign(draft, { reviewLimit, newLimit, adaptive })
    draftLanguage.value = props.language
  }
}, { flush: 'sync' })

function save() {
  emit('save', { ...draft }, draftLanguage.value)
  open.value = false
}

function reset() {
  Object.assign(draft, DEFAULT_STUDY_LIMITS)
  draftLanguage.value = 'greek'
}

function openFrom(trigger: HTMLElement) {
  restoreFocus.value = trigger
  open.value = true
}

defineExpose({ openFrom })
</script>

<template>
  <ResponsiveDialog v-model:open="open" title="Настройки обучения" close-label="Закрыть настройки" :restore-focus="restoreFocus">
    <template #trigger>
      <Button variant="outline" type="button" class="plan-settings" @click="restoreFocus = null">
        <Settings2 :size="18" aria-hidden="true" />Настройки
      </Button>
    </template>
    <form class="study-limits-form" @submit.prevent="save">
      <div class="study-limit-fields">
        <label>Повторений в день
          <Input id="review-goal" v-model.number="draft.reviewLimit" type="number" min="10" max="200" step="5" inputmode="numeric" required />
        </label>
        <label>Новых слов в день
          <Input id="new-goal" v-model.number="draft.newLimit" type="number" min="0" max="30" step="1" inputmode="numeric" required />
        </label>
      </div>
      <div class="study-adaptive-setting">
        <div>
          <label for="adaptive-study">Адаптивное обучение</label>
          <p id="adaptive-help">При большой очереди повторений новые слова подождут.</p>
        </div>
        <Switch id="adaptive-study" v-model="draft.adaptive" aria-describedby="adaptive-help" />
      </div>
      <div>
        <StudyModeToggle v-model="draftLanguage" />
        <p class="study-language-help">Направление действует на этом устройстве.</p>
      </div>
      <div class="study-settings-actions">
        <Button type="button" variant="outline" @click="reset">Сбросить</Button>
        <Button type="submit">Сохранить</Button>
      </div>
    </form>
  </ResponsiveDialog>
</template>

<style scoped>
.study-limits-form, .study-limit-fields { display: grid; gap: var(--ui-space-4); }
.study-limit-fields { grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); }
.study-limits-form label { min-width: 0; font-size: .875rem; font-weight: 600; }
.study-limit-fields label { display: grid; align-content: end; gap: var(--ui-space-1); overflow-wrap: normal; }
.study-adaptive-setting { display: flex; align-items: center; justify-content: space-between; gap: var(--ui-space-2); }
#adaptive-help, .study-language-help { margin: 2px 0 0; color: var(--muted-foreground); font-size: .8125rem; }
.study-settings-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--ui-space-2); }
</style>
