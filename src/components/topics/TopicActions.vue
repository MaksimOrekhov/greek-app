<script setup lang="ts">
import { computed } from 'vue'
import type { TopicAction } from '../../composables/useTopicEditor'
import DropdownMenu from '../ui/DropdownMenu.vue'

const props = withDefaults(defineProps<{ name: string; disabled?: boolean; showPriority?: boolean }>(), { showPriority: true })
const emit = defineEmits<{ select: [action: TopicAction, trigger: HTMLElement] }>()
const choices = [
  { id: 'rename', label: 'Переименовать' },
  { id: 'priority', label: 'Изменить приоритет' },
  { id: 'delete', label: 'Удалить тему', destructive: true },
] as const
const items = computed(() => props.showPriority ? choices : choices.filter(item => item.id !== 'priority'))
</script>

<template>
  <DropdownMenu :label="'Действия темы: ' + name" :items="items" :disabled="disabled"
    @select="(action, trigger) => emit('select', action, trigger)" />
</template>
