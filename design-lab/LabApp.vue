<script setup lang="ts">
import { Expand, Laptop, RotateCcw, Smartphone } from '@lucide/vue'
import { shallowRef } from 'vue'
import { Button } from '@/components/ui/button'
import LabNav from './components/LabNav.vue'
import LabStudy from './components/LabStudy.vue'
import LabDictionary from './components/LabDictionary.vue'
import LabTheory from './components/LabTheory.vue'
import LabTrainer from './components/LabTrainer.vue'
import { concepts, screens, type Concept, type Screen } from './content'
import { useLabStudy } from './useLabStudy'

const concept = shallowRef<Concept>('a')
const screen = shallowRef<Screen>('study')
const preview = shallowRef<'desktop' | 'phone' | 'full'>('desktop')
const revision = shallowRef(0)
const study = shallowRef(useLabStudy())
const viewModes = [
  { id: 'desktop', label: 'Десктоп', icon: Laptop },
  { id: 'phone', label: '390 px', icon: Smartphone },
  { id: 'full', label: 'На всю ширину', icon: Expand },
] as const

function reset() {
  study.value = useLabStudy()
  revision.value++
}
</script>

<template>
  <header class="lab-tools">
    <div class="lab-tools-inner">
      <div class="lab-title"><strong>GreekApp</strong><span>Design Lab</span></div>
      <div class="lab-switches" role="group" aria-label="Концепция">
        <Button
          v-for="item in concepts"
          :key="item.id"
          type="button"
          variant="ghost"
          :aria-pressed="concept === item.id"
          @click="concept = item.id"
        ><span class="concept-letter">{{ item.id.toUpperCase() }}</span>{{ item.name }}</Button>
      </div>
      <div class="lab-switches lab-tools-views" role="group" aria-label="Размер просмотра">
        <Button
          v-for="item in viewModes"
          :key="item.id"
          type="button"
          variant="ghost"
          :aria-pressed="preview === item.id"
          @click="preview = item.id"
        ><component :is="item.icon" :size="16" aria-hidden="true" />{{ item.label }}</Button>
        <Button type="button" size="icon" variant="ghost" aria-label="Сбросить демонстрационные данные" @click="reset">
          <RotateCcw :size="18" aria-hidden="true" />
        </Button>
      </div>
      <label class="lab-screen-select">
        <span>Экран</span>
        <select v-model="screen">
          <option v-for="item in screens" :key="item.id" :value="item.id">{{ item.title }}</option>
        </select>
      </label>
    </div>
  </header>

  <div class="lab-stage" :data-concept="concept" :data-preview="preview">
    <div id="lab-dialog-host"></div>
    <div class="product-shell">
      <LabNav :screen="screen" @navigate="screen = $event" />
      <main :key="revision" class="product-content">
        <LabStudy v-if="screen === 'study'" :study="study" />
        <LabDictionary v-else-if="screen === 'dictionary'" :preferences="study.preferences.value" />
        <LabTheory v-else-if="screen === 'theory'" />
        <LabTrainer v-else />
      </main>
    </div>
  </div>
</template>
