<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import type { TheoryEntry } from '../../lib/theoryCatalog'

defineProps<{ items: readonly TheoryEntry[] }>()
</script>

<template>
  <ul class="theory-links">
    <li v-for="entry in items" :key="entry.id">
      <RouterLink class="theory-link" :to="entry.to" data-ui-focus>
        <span class="theory-link-text">
          <strong>{{ entry.title }}</strong>
          <span v-if="entry.greekTitle" lang="el">{{ entry.greekTitle }}</span>
          <small>{{ entry.description }}</small>
        </span>
        <ChevronRight :size="18" aria-hidden="true" />
      </RouterLink>
    </li>
  </ul>
</template>
