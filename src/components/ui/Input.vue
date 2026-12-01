<script setup lang="ts">
const model = defineModel<string | number>({ required: true })
</script>

<template>
  <input
    v-model="model"
    data-slot="input"
    class="min-h-control w-full min-w-0 rounded-control border border-solid border-control-border bg-surface px-3 py-2 text-base text-foreground placeholder:text-muted-foreground disabled:opacity-55"
  >
</template>
