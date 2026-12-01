<script setup lang="ts">
import { List } from '@lucide/vue'
import { useMediaQuery } from '@vueuse/core'
import { computed, shallowRef, watch } from 'vue'
import { useRoute, type RouteLocationRaw } from 'vue-router'
import type { TheoryHeading } from '../../data/theory/markdown'
import CollapsiblePanel from '../ui/CollapsiblePanel.vue'

const props = defineProps<{
  sections: readonly { label: string; headings: readonly TheoryHeading[] }[]
  target: (id: string) => RouteLocationRaw
}>()
const route = useRoute()
const wide = useMediaQuery('(min-width: 1024px)')
const open = shallowRef(false)
watch(wide, value => { open.value = value }, { immediate: true })

const sections = computed(() => props.sections.filter(section => section.headings.length).map(section => {
  const groups: { heading: TheoryHeading; children: TheoryHeading[] }[] = []
  for (const heading of section.headings) {
    const parent = groups.at(-1)
    if (heading.level === 3 && parent?.heading.level === 2) parent.children.push(heading)
    else groups.push({ heading, children: [] })
  }
  return { label: section.label, groups }
}))
function follow(event: MouseEvent) {
  if (!wide.value && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) open.value = false
}
</script>

<template>
  <CollapsiblePanel v-model:open="open" class="theory-toc">
    <template #heading>
      <List :size="19" aria-hidden="true" />
      <strong>Содержание</strong>
    </template>
    <nav class="theory-toc-nav" aria-label="Содержание статьи">
      <section v-for="section in sections" :key="section.label" class="theory-toc-section">
        <h2>{{ section.label }}</h2>
        <ul>
          <li v-for="group in section.groups" :key="group.heading.id">
            <RouterLink :to="target(group.heading.id)" :aria-current-value="route.hash === '#' + group.heading.id ? 'location' : 'false'"
              data-ui-focus @click="follow">{{ group.heading.text }}</RouterLink>
            <ul v-if="group.children.length">
              <li v-for="child in group.children" :key="child.id">
                <RouterLink :to="target(child.id)" :aria-current-value="route.hash === '#' + child.id ? 'location' : 'false'"
                  data-ui-focus @click="follow">{{ child.text }}</RouterLink>
              </li>
            </ul>
          </li>
        </ul>
      </section>
    </nav>
  </CollapsiblePanel>
</template>
