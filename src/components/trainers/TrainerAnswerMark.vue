<script setup lang="ts">
import { Check, Minus, X } from '@lucide/vue'

defineProps<{ state: 'selected' | 'correct' | 'wrong' | 'missed' }>()
</script>

<template>
  <span class="trainer-option-line trainer-option-status">
    <X v-if="state === 'wrong'" :size="16" aria-hidden="true" />
    <Minus v-else-if="state === 'missed'" :size="16" aria-hidden="true" />
    <Check v-else :size="16" aria-hidden="true" />
    <span v-if="state === 'correct'" class="visually-hidden">Правильно</span>
    <span v-else-if="state === 'wrong'" class="visually-hidden">Ошибка</span>
    <span v-else-if="state === 'missed'" class="visually-hidden">Пропущен правильный ответ</span>
  </span>
</template>
