<script setup lang="ts">
import { CircleUserRound } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { screens, type Screen } from '../content'
import LabDialog from './LabDialog.vue'

defineProps<{ screen: Screen }>()
const emit = defineEmits<{ navigate: [screen: Screen] }>()
</script>

<template>
  <header class="product-header">
    <Button class="product-logo" type="button" variant="ghost" aria-label="λέξη — карточки" @click="emit('navigate', 'study')">
      <span class="lambda" aria-hidden="true">λ</span>
      <span lang="el">λέξη</span>
    </Button>

    <nav class="product-menu" aria-label="Разделы прототипа">
      <Button
        v-for="item in screens"
        :key="item.id"
        type="button"
        variant="ghost"
        :aria-current="screen === item.id ? 'page' : undefined"
        @click="emit('navigate', item.id)"
      >
        <component :is="item.icon" :size="19" aria-hidden="true" />
        <span>{{ item.title }}</span>
      </Button>
    </nav>

    <div class="product-account">
      <LabDialog title="Гостевой режим" description="Демонстрационная сессия для сравнения дизайнов.">
        <template #trigger>
          <Button variant="outline" type="button" aria-label="Аккаунт, гость"><CircleUserRound :size="18" aria-hidden="true" />Гость</Button>
        </template>
      </LabDialog>
    </div>
  </header>
</template>
