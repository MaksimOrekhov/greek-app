<script setup lang="ts">
withDefaults(defineProps<{ variant?: 'info' | 'warning' | 'error'; role?: 'status' | 'alert' }>(), {
  variant: 'info',
  role: 'status',
})
</script>

<template>
  <div
    data-slot="alert"
    :role="role"
    class="flex min-w-0 flex-wrap items-center gap-2 rounded-control border border-solid border-border px-3 py-2 text-sm [overflow-wrap:anywhere]"
    :class="{
      'bg-secondary text-foreground': variant === 'info',
      'bg-(--warning-surface) text-(--warning)': variant === 'warning',
      'bg-surface text-destructive': variant === 'error',
    }"
  >
    <slot />
  </div>
</template>
