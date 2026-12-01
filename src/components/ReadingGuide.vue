<script setup lang="ts">
import { ArrowDown, ArrowRight, Info } from '@lucide/vue'
import { useRoute } from 'vue-router'
import { consonantPairs, doubleConsonants, vowelLetters, vowelPairs } from '../data/readingRules'
import Alert from './ui/Alert.vue'
import Card from './ui/Card.vue'
import { Button } from './ui/button'
import '../styles/reading-guide.css'

const route = useRoute()
const sections = [
  { id: 'vowels', mark: 'α', title: 'Гласные', description: 'Одна буква — один простой звук', rules: vowelLetters },
  { id: 'vowel-pairs', mark: 'αι', title: 'Сочетания гласных', description: 'Некоторые сочетания передают один звук, другие — сочетание звуков', rules: vowelPairs },
  { id: 'consonant-pairs', mark: 'μπ', title: 'Сочетания согласных', description: 'Некоторые пары обозначают особый звук', rules: consonantPairs },
]
</script>

<template>
  <div class="reading-guide">
    <nav class="theory-jumps" aria-label="Разделы правил чтения">
      <Button v-for="section in sections" :key="section.id" as-child variant="outline">
        <RouterLink :to="{ path: route.path, query: route.query, hash: '#' + section.id }"
          :aria-current-value="route.hash === '#' + section.id ? 'location' : 'false'">
          {{ section.title }}<ArrowDown :size="16" aria-hidden="true" />
        </RouterLink>
      </Button>
    </nav>
    <Card v-for="section in sections" :key="section.id" role="region" class="guide-panel" :aria-labelledby="section.id">
      <header class="guide-heading">
        <span class="guide-icon" lang="el">{{ section.mark }}</span>
        <div>
          <h2 :id="section.id" tabindex="-1" data-ui-focus>{{ section.title }}</h2>
          <p>{{ section.description }}</p>
        </div>
      </header>
      <ul class="rule-grid">
        <li v-for="rule in section.rules" :key="rule.letters" class="rule-card">
          <div class="rule-card-top">
            <span class="rule-letters" lang="el">{{ rule.letters }}</span>
            <ArrowRight :size="16" aria-hidden="true" />
            <span class="rule-sound">{{ rule.sound }}</span>
          </div>
          <strong class="rule-example-word" lang="el">{{ rule.example }}</strong>
          <span class="rule-transcription">{{ rule.pronunciation }}</span>
          <span v-if="rule.note" class="rule-note">{{ rule.note }}</span>
        </li>
      </ul>
      <p v-if="section.id === 'vowel-pairs'" class="guide-footnote"><span>¨</span> Две точки над <span lang="el">ι</span> или <span lang="el">υ</span> показывают, что гласные читаются раздельно: <span lang="el">αϊ</span> — «а-и».</p>
      <p v-if="section.id === 'consonant-pairs'" class="guide-footnote"><span lang="el">{{ doubleConsonants }}</span> — в стандартном новогреческом удвоенные согласные обычно звучат как один. В кипрской речи некоторые из них произносятся дольше.</p>
    </Card>
    <Alert class="guide-tip" variant="info">
      <Info :size="20" aria-hidden="true" />
      <p>Транскрипция приблизительная. <span lang="el">Θ</span> и <span lang="el">Δ</span> — межзубные звуки: русские «с» и «з» лишь приближения. <span lang="el">Γ</span> перед «э» и «и» смягчается (в записи примерно «й»); точного русского аналога нет.</p>
    </Alert>
  </div>
</template>
