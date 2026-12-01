<script setup lang="ts">
import { Check, Minus, X } from '@lucide/vue'

defineProps<{ state: 'selected' | 'correct' | 'wrong' | 'missed' }>()
</script>

<template>
  <span class="trainer-option-line trainer-option-status">
    <X v-if="state === 'wrong'" :size="16" aria-hidden="true" />
    <Minus v-else-if="state === 'missed'" :size="16" aria-hidden="true" />
    <Check v-else :size="16" aria-hidden="true" />
    <span v-if="state === 'correct'">Правильно</span>
    <span v-else-if="state === 'wrong'">Ошибка</span>
    <span v-else-if="state === 'missed'">Пропущен правильный ответ</span>
    <span v-else aria-hidden="true">Выбрано</span>
  </span>
</template>
