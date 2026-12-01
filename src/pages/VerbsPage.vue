<script setup lang="ts">
import { ArrowLeft, ArrowRight, BookOpen } from '@lucide/vue'
import { computed, shallowRef } from 'vue'
import Alert from '../components/ui/Alert.vue'
import Card from '../components/ui/Card.vue'
import Combobox from '../components/ui/Combobox.vue'
import ToggleGroup from '../components/ui/ToggleGroup.vue'
import { Button } from '../components/ui/button'
import VerbParadigm from '../components/verbs/VerbParadigm.vue'
import { VERB_TENSES, verbs, type FutureAspect, type VerbTense } from '../data/verbs'
import { indexVerbs, searchVerbs, selectVerbFuture, verbFutureNote } from '../lib/verbCatalog'
import '../styles/verbs.css'

const index = indexVerbs(verbs)
const entries = new Map(index.map(item => [item.verb.lemma, item]))
const groups = [{ label: '', options: verbs.map(verb => ({ value: verb.lemma, label: verb.lemma })) }]
const tenseOptions = Object.entries(VERB_TENSES).map(([value, label]) => ({ value, label }))
const selectedLemma = shallowRef(verbs[0].lemma)
const pending = shallowRef(false)
const tense = shallowRef<VerbTense>('present')
const preferredFuture = shallowRef<FutureAspect>('continuous')

const selectedVerb = computed(() => entries.get(selectedLemma.value)!.verb)
const selectedReading = computed(() => entries.get(selectedLemma.value)!.reading)
const position = computed(() => verbs.indexOf(selectedVerb.value))
const future = computed(() => selectVerbFuture(selectedVerb.value, preferredFuture.value))
const futureOptions = computed(() => selectedVerb.value.future.map(form => ({ value: form.aspect, label: form.label })))
const forms = computed(() => tense.value === 'future' ? future.value.forms : selectedVerb.value.forms[tense.value])
const tenseLabel = computed(() => {
  if (tense.value === 'future') return future.value.label
  if (tense.value === 'past' && selectedVerb.value.pastLabel) return selectedVerb.value.pastLabel
  return VERB_TENSES[tense.value]
})
const futureNote = computed(() => tense.value === 'future' ? verbFutureNote(selectedVerb.value, future.value) : undefined)

function findVerbs(query: string) {
  return searchVerbs(index, query).map(verb => verb.lemma)
}

function move(step: -1 | 1) {
  const next = verbs[position.value + step]
  if (!next) return
  pending.value = false
  selectedLemma.value = next.lemma
}

function setTense(value: string | undefined) {
  if (value === 'present' || value === 'past' || value === 'future') tense.value = value
}

function setFuture(aspect: string | undefined) {
  const next = selectedVerb.value.future.find(form => form.aspect === aspect)
  if (next) preferredFuture.value = next.aspect
}
</script>

<template>
  <section class="study-area verbs-page" aria-labelledby="page-title">
    <header class="verbs-heading">
      <h1 id="page-title">Греческие глаголы</h1>
      <p>Выберите глагол и изучайте его формы по одному времени.</p>
    </header>

    <Card class="verb-picker">
      <div class="verb-search">
        <label for="verb-search">Глагол</label>
        <Combobox id="verb-search" v-model="selectedLemma" v-model:pending="pending" :groups="groups"
          :search="findVerbs" placeholder="Лемма, перевод или форма" clearable popover>
          <template #option="{ option }">
            <span v-if="entries.get(option.value)" class="verb-option">
              <strong lang="el">{{ option.label }}</strong>
              <span lang="ru">{{ entries.get(option.value)?.verb.meaning }}</span>
              <small lang="ru">≈ {{ entries.get(option.value)?.reading }}</small>
            </span>
          </template>
        </Combobox>
      </div>
      <nav class="verb-navigation" aria-label="Перейти к другому глаголу">
        <Button type="button" variant="ghost" aria-label="Предыдущий глагол" :disabled="position === 0" @click="move(-1)">
          <ArrowLeft :size="18" aria-hidden="true" /><span>Предыдущий</span>
        </Button>
        <span class="verb-position" aria-live="polite">{{ position + 1 }} из {{ verbs.length }}</span>
        <Button type="button" variant="ghost" aria-label="Следующий глагол" :disabled="position === verbs.length - 1" @click="move(1)">
          <span>Следующий</span><ArrowRight :size="18" aria-hidden="true" />
        </Button>
      </nav>
    </Card>

    <Card class="verb-card">
      <header class="verb-card-heading">
        <div>
          <h2 lang="el">{{ selectedVerb.lemma }}</h2>
          <span class="verb-lemma-reading" lang="ru">≈ {{ selectedReading }}</span>
        </div>
        <p class="verb-meaning" lang="ru">{{ selectedVerb.meaning }}</p>
      </header>

      <ToggleGroup :model-value="tense" :options="tenseOptions" label="Время глагола" class="verb-tense-options"
        @update:model-value="setTense" />
      <ToggleGroup v-if="tense === 'future' && futureOptions.length > 1"
        :model-value="future.aspect" :options="futureOptions" label="Вид будущего времени" class="verb-future-options"
        @update:model-value="setFuture" />
      <VerbParadigm :label="tenseLabel" :forms="forms" />

      <Alert v-if="futureNote && futureNote !== selectedVerb.note" class="verb-note">{{ futureNote }}</Alert>
      <section v-if="selectedVerb.note" class="verb-usage" aria-labelledby="verb-usage-heading">
        <h3 id="verb-usage-heading">Особенности употребления</h3>
        <p class="verb-note">{{ selectedVerb.note }}</p>
      </section>

      <Button v-if="tense === 'present'" as-child variant="outline" class="verb-theory">
        <RouterLink :to="{ name: 'theory-topic', params: { topicId: 'present-tense-verbs' } }">
          <BookOpen :size="18" aria-hidden="true" />Глаголы в настоящем времени
        </RouterLink>
      </Button>
    </Card>

    <p class="verbs-hint">Чтение дано приблизительно. Перед будущей формой ставится θα: длительное будущее показывает процесс или повторение, простое — действие как целое; у некоторых глаголов формы совпадают.</p>
  </section>
</template>
