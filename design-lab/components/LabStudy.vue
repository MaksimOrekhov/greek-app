<script setup lang="ts">
import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Ellipsis, Layers, Plus, Quote, RefreshCw, Settings2, Shuffle, Volume2 } from '@lucide/vue'
import { computed } from 'vue'
import { RadioGroupIndicator, RadioGroupItem, RadioGroupRoot, SwitchRoot, SwitchThumb } from 'reka-ui'
import { Button } from '@/components/ui/button'
import Progress from '@/components/ui/Progress.vue'
import { useGreekSpeech } from '../../src/composables/useGreekSpeech'
import { frequencies, type Frequency } from '../content'
import type { FrontLanguage, useLabStudy } from '../useLabStudy'
import LabDialog from './LabDialog.vue'

const props = defineProps<{ study: ReturnType<typeof useLabStudy> }>()
const {
  word, position, flipped, mode, practicing, showLong, frontLanguage, counts, preferences, retryDeck,
} = props.study
const { isSpeechSupported, speechMessage, speakGreek } = useGreekSpeech()

const modes = [
  { id: 'today', label: 'Сегодня', icon: CalendarDays },
  { id: 'review', label: 'Повторить', icon: RefreshCw },
  { id: 'new', label: 'Новые', icon: Plus },
] as const
const ratings = [
  { title: 'Не знаю', interval: '10 минут' },
  { title: 'Знаю слабо', interval: '1 день' },
  { title: 'Знаю', interval: '3 дня' },
  { title: 'Знаю отлично', interval: '7 дней' },
] as const

const first = computed(() => frontLanguage.value === 'greek' ? word.value?.greek : word.value?.russian)
const second = computed(() => frontLanguage.value === 'greek' ? word.value?.russian : word.value?.greek)
const firstLanguage = computed(() => frontLanguage.value === 'greek' ? 'el' : 'ru')
const secondLanguage = computed(() => firstLanguage.value === 'el' ? 'ru' : 'el')
const example = computed(() => word.value?.examples[0])
const frequency = computed(() => word.value ? preferences.value[word.value.greek] ?? 'normal' : 'normal')
</script>

<template>
  <section class="study-screen" aria-labelledby="study-title">
    <header class="screen-heading study-heading">
      <h1 id="study-title">План на сегодня</h1>
      <LabDialog title="Настройки обучения">
        <template #trigger>
          <Button type="button" class="settings-trigger" variant="outline"><Settings2 :size="18" aria-hidden="true" />Настройки</Button>
        </template>
        <div class="dialog-field">
          <p id="front-language-label">Лицевая сторона</p>
          <RadioGroupRoot
            class="lab-radio-group language-choice"
            aria-labelledby="front-language-label"
            :model-value="frontLanguage"
            @update:model-value="study.setFront($event as FrontLanguage)"
          >
            <RadioGroupItem value="greek"><RadioGroupIndicator class="radio-dot" />Греческий</RadioGroupItem>
            <RadioGroupItem value="russian"><RadioGroupIndicator class="radio-dot" />Русский</RadioGroupItem>
          </RadioGroupRoot>
        </div>
        <div class="long-setting">
          <div><label for="long-deck">Длинные карточки</label><small>Выражения и переводы из словаря</small></div>
          <SwitchRoot id="long-deck" class="lab-switch" :model-value="showLong" :disabled="practicing" @update:model-value="study.setLong">
            <SwitchThumb />
          </SwitchRoot>
        </div>
      </LabDialog>
    </header>

    <section class="study-metrics" aria-label="Дневной план">
      <div class="metric metric-reviews">
        <span class="metric-label">Повторения</span>
        <strong>{{ counts.reviews }} <small>/ 30</small></strong>
        <Progress :value="counts.reviews" :max="30" label="Выполнено повторений" />
      </div>
      <div class="metric metric-new">
        <span class="metric-label">Новые слова</span>
        <strong>{{ counts.newWords }} <small>/ 5</small></strong>
        <Progress :value="counts.newWords" :max="5" label="Изучено новых слов" />
      </div>
      <div class="metric metric-queue">
        <span class="metric-label">В очереди</span>
        <strong>{{ counts.due }}</strong>
      </div>
    </section>

    <div class="study-deck">
      <div v-if="practicing" class="retry-heading">
        <div><RefreshCw :size="18" aria-hidden="true" /><h2>Закрепление слов</h2></div>
        <span>{{ Math.min(position + 1, retryDeck.length) }} из {{ retryDeck.length }}</span>
        <Progress :value="Math.min(position + 1, retryDeck.length)" :max="retryDeck.length" label="Позиция в закреплении" />
      </div>
      <div v-else class="study-modes" role="group" aria-label="Режим занятий">
        <Button
          v-for="item in modes"
          :key="item.id"
          type="button"
          variant="ghost"
          :aria-pressed="mode === item.id"
          @click="study.selectMode(item.id)"
        ><component :is="item.icon" :size="17" aria-hidden="true" /><span>{{ item.label }}</span></Button>
      </div>

      <template v-if="word">
        <div :key="word.greek + frontLanguage" class="study-card" :class="{ 'is-flipped': flipped }" role="group" aria-label="Карточка слова">
          <div class="study-card-sides">
            <div class="study-face front" :inert="flipped">
              <div class="card-category">{{ word.category }}</div>
              <div class="face-content">
                <span class="face-language">{{ firstLanguage === 'el' ? 'Греческий' : 'Русский' }}</span>
                <strong class="card-word" :lang="firstLanguage">{{ first }}</strong>
                <span v-if="firstLanguage === 'el'" class="transliteration">{{ word.transliteration }}</span>
              </div>
            </div>
            <div class="study-face back" :inert="!flipped">
              <div class="card-category">{{ word.category }}</div>
              <div class="face-content">
                <span class="face-language">{{ secondLanguage === 'el' ? 'Греческий' : 'Русский' }}</span>
                <strong class="card-word" :lang="secondLanguage">{{ second }}</strong>
                <span v-if="secondLanguage === 'el'" class="transliteration">{{ word.transliteration }}</span>
              </div>
            </div>
          </div>
          <button type="button" class="flip-trigger" :aria-expanded="flipped" @click="flipped = !flipped">
            <span><RefreshCw :size="16" aria-hidden="true" />{{ flipped ? 'Лицевая сторона' : 'Показать перевод' }}</span>
          </button>
          <div class="card-corner-actions">
            <Button v-if="isSpeechSupported && (frontLanguage === 'greek' || flipped)" type="button" variant="ghost" size="icon" aria-label="Озвучить слово" @click="speakGreek(word.greek)">
              <Volume2 :size="20" aria-hidden="true" />
            </Button>
            <LabDialog title="Частота повторения">
              <template #trigger>
                <Button type="button" variant="ghost" size="icon" aria-label="Частота повторения"><Ellipsis :size="21" aria-hidden="true" /></Button>
              </template>
              <p class="dialog-word" lang="el">{{ word.greek }}</p>
              <RadioGroupRoot class="lab-radio-group frequency-choices" aria-label="Частота повторения" :model-value="frequency" @update:model-value="study.setFrequency($event as Frequency)">
                <RadioGroupItem v-for="item in frequencies" :key="item.id" :value="item.id">
                  <RadioGroupIndicator class="radio-dot" />
                  <span><strong>{{ item.label }}</strong><small>{{ item.detail }}</small></span>
                </RadioGroupItem>
              </RadioGroupRoot>
            </LabDialog>
          </div>
        </div>
        <p v-if="speechMessage" class="study-status" role="status">{{ speechMessage }}</p>

        <div v-if="flipped" class="study-ratings" role="group" aria-label="Оценка карточки">
          <Button v-for="rating in ratings" :key="rating.title" type="button" variant="outline" @click="study.rate">
            <strong>{{ rating.title }}</strong><span>{{ rating.interval }}</span>
          </Button>
        </div>

        <nav class="deck-actions" aria-label="Карточки в порции">
          <Button type="button" variant="ghost" :disabled="practicing && position === 0" @click="study.move(-1)"><ChevronLeft :size="19" aria-hidden="true" />Назад</Button>
          <Button type="button" variant="ghost" size="icon" :disabled="practicing" aria-label="Перемешать" @click="study.shuffle"><Shuffle :size="20" aria-hidden="true" /></Button>
          <Button type="button" variant="ghost" @click="study.move(1)">Дальше<ChevronRight :size="19" aria-hidden="true" /></Button>
        </nav>
      </template>
      <div v-else class="retry-complete">
        <h2>Закрепление завершено</h2>
      </div>
    </div>

    <aside class="study-context" aria-label="Закрепление и употребление">
      <div class="retry-action">
        <Button v-if="practicing" type="button" variant="outline" @click="study.returnToPlan"><ArrowLeft :size="18" aria-hidden="true" />Вернуться к основному плану</Button>
        <Button v-else type="button" variant="secondary" :disabled="!counts.retries" @click="study.startRetry">
          <RefreshCw :size="18" aria-hidden="true" />Закрепить слова <strong>{{ counts.retries }}</strong><ArrowRight :size="17" class="retry-arrow" aria-hidden="true" />
        </Button>
      </div>
      <section v-if="word && example && (frontLanguage === 'greek' || flipped)" class="study-example" aria-labelledby="example-title">
        <h2 id="example-title"><Quote :size="20" aria-hidden="true" />В контексте</h2>
        <blockquote lang="el">{{ example.greek }}</blockquote>
        <p class="transliteration">{{ example.transliteration }}</p>
        <p v-if="flipped" class="example-meaning">{{ example.russian }}</p>
      </section>
      <Button v-if="!practicing" class="long-control" variant="ghost" type="button" :aria-pressed="showLong" @click="study.setLong(!showLong)">
        <Layers :size="17" aria-hidden="true" />{{ showLong ? 'Обычная порция' : 'Длинные карточки' }}
      </Button>
    </aside>
  </section>
</template>
