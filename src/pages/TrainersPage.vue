<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { Search, X } from '@lucide/vue'
import StandaloneTrainers from '../components/trainers/StandaloneTrainers.vue'
import TrainerTopicCard from '../components/trainers/TrainerTopicCard.vue'
import Card from '../components/ui/Card.vue'
import Input from '../components/ui/Input.vue'
import Button from '../components/ui/button/Button.vue'
import { searchTrainerTopics } from '../lib/trainers/catalog.ts'
import { readTrainerCatalogContext, rememberTrainerCatalogContext } from '../lib/trainers/catalogNavigation.ts'
import '../styles/trainers.css'

const storedContext = readTrainerCatalogContext()
const query = shallowRef(storedContext.query)
const search = useTemplateRef<InstanceType<typeof Input>>('search')
const expanded = shallowRef(new Set(storedContext.expanded))
const topics = computed(() => searchTrainerTopics(query.value))

function setExpanded(id: string, open: boolean) {
  const next = new Set(expanded.value)
  if (open) next.add(id)
  else next.delete(id)
  expanded.value = next
}

function clearSearch() {
  query.value = ''
  search.value?.$el.focus()
}

onBeforeRouteLeave(() => {
  rememberTrainerCatalogContext({ query: query.value, expanded: [...expanded.value], top: window.scrollY })
})
</script>

<template>
  <section class="study-area trainer-page trainer-catalog">
    <header class="trainer-heading">
      <h1>Тренажёры</h1>
      <p>Закрепляйте греческий в коротких тренировках.</p>
    </header>

    <StandaloneTrainers />

    <section class="trainer-catalog-section" aria-labelledby="trainer-topics-heading">
      <h2 id="trainer-topics-heading">Учебные темы</h2>
      <div class="trainer-search">
        <label for="trainer-topic-query"><Search :size="20" aria-hidden="true" /> Поиск по темам</label>
        <div class="trainer-search-row">
          <Input id="trainer-topic-query" ref="search" :model-value="query" @update:model-value="query = String($event)" />
          <Button variant="outline" size="icon" aria-label="Очистить поиск" :disabled="!query" @click="clearSearch">
            <X :size="20" aria-hidden="true" />
          </Button>
        </div>
        <p role="status">Найдено тем: {{ topics.length }}</p>
      </div>
      <div v-if="topics.length" class="trainer-topic-grid">
        <TrainerTopicCard v-for="topic in topics" :key="topic.id" :topic="topic" :open="expanded.has(topic.id)"
          @update:open="setExpanded(topic.id, $event)" />
      </div>
      <Card v-else class="trainer-panel"><p>По запросу ничего не найдено.</p></Card>
    </section>
  </section>
</template>
