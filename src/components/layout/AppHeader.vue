<script setup lang="ts">
import { BookOpen, BookOpenText, BookText, Brain, ChevronRight, Ellipsis, Folders, GraduationCap, Layers } from '@lucide/vue'
import { useResizeObserver } from '@vueuse/core'
import { computed, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import ResponsiveDialog from '../ui/ResponsiveDialog.vue'
import { Button } from '../ui/button'

const sections = [
  { to: '/cards', label: 'Карточки', icon: Layers },
  { to: '/dictionary', label: 'Словарь', icon: BookOpen },
  { to: '/topics', label: 'Темы', icon: Folders },
  { to: '/theory', label: 'Теория', icon: GraduationCap },
  { to: '/verbs', label: 'Глаголы', icon: BookText },
  { to: '/trainers', label: 'Тренажёры', icon: Brain },
] as const
const mobileSections = sections.slice(0, 4)
const moreSections = [...sections.slice(4), { to: '/theory/reading', label: 'Правила чтения', icon: BookOpenText }]
const route = useRoute()
const moreOpen = shallowRef(false)
const mobileNav = useTemplateRef<HTMLElement>('mobile-nav')
let openedAt: string | undefined
const mobileMoreActive = computed(() => sections.slice(4).some(item => isCurrent(item.to)))

function isCurrent(path: string) {
  return route.path === path || route.path.startsWith(path + '/')
}
function setMoreOpen(open: boolean) {
  openedAt = open ? window.location.href : undefined
  moreOpen.value = open
}

watch(() => route.fullPath, () => {
  // The browser URL can already be current while Vue resolves a lazy route.
  if (moreOpen.value && window.location.href !== openedAt) setMoreOpen(false)
})

useResizeObserver(mobileNav, () => {
  const height = mobileNav.value?.offsetHeight ?? 0
  document.documentElement.style.setProperty('--ui-nav-height', `${height}px`)
}, { box: 'border-box' })

onBeforeUnmount(() => document.documentElement.style.removeProperty('--ui-nav-height'))
</script>

<template>
  <header class="app-header">
    <div class="app-header-content">
      <RouterLink class="app-brand" to="/cards" aria-label="Λέξη — карточки" data-ui-focus>
        <span class="app-brand-mark" aria-hidden="true">λ</span>
        <span lang="el" aria-hidden="true">λέξη</span>
      </RouterLink>

      <nav class="app-desktop-nav" aria-label="Главное меню">
        <RouterLink
          v-for="item in sections"
          :key="item.to"
          :to="item.to"
          :data-selected="isCurrent(item.to)"
          :aria-current="isCurrent(item.to) ? (route.path === item.to ? 'page' : 'location') : undefined"
          data-ui-focus
        >
          <component :is="item.icon" :size="18" aria-hidden="true" />{{ item.label }}
        </RouterLink>
      </nav>

      <div class="app-header-account"><slot /></div>
    </div>
  </header>
  <nav ref="mobile-nav" class="app-mobile-nav" aria-label="Главное меню">
    <RouterLink
      v-for="item in mobileSections"
      :key="item.to"
      :to="item.to"
      :data-selected="isCurrent(item.to)"
      :aria-current="isCurrent(item.to) ? (route.path === item.to ? 'page' : 'location') : undefined"
      data-ui-focus
    >
      <component :is="item.icon" :size="20" aria-hidden="true" />
      <span>{{ item.label }}</span>
    </RouterLink>
    <ResponsiveDialog :open="moreOpen" title="Ещё разделы" @update:open="setMoreOpen">
      <template #trigger>
        <Button type="button" variant="ghost" :data-selected="mobileMoreActive" :aria-current="mobileMoreActive ? 'location' : undefined">
          <Ellipsis :size="20" aria-hidden="true" /><span>Ещё</span>
        </Button>
      </template>
      <nav class="app-more-links" aria-label="Другие разделы">
        <RouterLink
          v-for="item in moreSections"
          :key="item.to"
          :to="item.to"
          :data-selected="isCurrent(item.to)"
          :aria-current="isCurrent(item.to) ? (route.path === item.to ? 'page' : 'location') : undefined"
          data-ui-focus
          @click="setMoreOpen(false)"
        >
          <component :is="item.icon" :size="20" aria-hidden="true" />
          <span>{{ item.label }}</span>
          <ChevronRight :size="16" aria-hidden="true" />
        </RouterLink>
      </nav>
    </ResponsiveDialog>
  </nav>
</template>

<style scoped>
.app-header, .app-mobile-nav {
  border-color: var(--border);
  background: var(--surface);
  color: var(--foreground);
  font-family: var(--font-app);
}
.app-header { border-bottom: 1px solid var(--border); }
.app-header-content {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--ui-space-3);
  max-width: var(--ui-shell-width);
  min-height: 60px;
  margin-inline: auto;
  padding: calc(var(--ui-space-2) + env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right)) var(--ui-space-2) max(16px, env(safe-area-inset-left));
}
.app-header-account { margin-inline-start: auto; min-width: 0; }
.app-header-account :deep(.account-trigger) { max-width: 100%; }
.app-brand {
  display: inline-flex;
  align-items: center;
  gap: var(--ui-space-2);
  width: fit-content;
  min-height: var(--ui-control);
  border-radius: var(--ui-radius-control);
  color: var(--primary);
  font-size: 1.375rem;
  font-weight: 700;
  letter-spacing: -.035em;
  text-decoration: none;
  white-space: nowrap;
}
.app-brand-mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: var(--ui-radius-control);
  background: var(--primary);
  color: var(--primary-foreground);
  font-family: Georgia, serif;
  font-size: 26px;
  font-weight: 400;
  line-height: 1;
}
.app-desktop-nav { display: none; }
.app-mobile-nav {
  position: fixed;
  z-index: var(--ui-layer-navigation);
  inset: auto 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--ui-space-1);
  min-height: var(--ui-nav-min-height);
  padding: 5px max(5px, env(safe-area-inset-right)) calc(5px + var(--ui-safe-bottom)) max(5px, env(safe-area-inset-left));
  border-top: 1px solid var(--border);
}
.app-desktop-nav a, .app-more-links a, .app-mobile-nav a, .app-mobile-nav > button {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: var(--ui-control);
  border-radius: var(--ui-radius-control);
  color: var(--muted-foreground);
  text-decoration: none;
}
.app-mobile-nav > a, .app-mobile-nav > button {
  flex: 1 1 0;
  min-width: max-content;
  flex-direction: column;
  gap: 3px;
  padding: var(--ui-space-1);
  font-size: .6875rem;
  font-weight: 650;
  line-height: 1.1;
  text-align: center;
  white-space: nowrap;
}
.app-desktop-nav a:hover, .app-more-links a:hover, .app-mobile-nav a:hover { background: var(--muted); color: var(--foreground); }
.app-desktop-nav [data-selected='true'], .app-more-links [data-selected='true'], .app-mobile-nav [data-selected='true'] {
  background: var(--secondary);
  color: var(--primary);
}
.app-more-links { display: grid; gap: var(--ui-space-1); }
.app-more-links a {
  justify-content: start;
  gap: var(--ui-space-3);
  padding: 8px 12px;
  font-size: .9375rem;
  font-weight: 600;
}
.app-more-links span { flex: 1; }
.app-header svg, .app-mobile-nav svg, .app-more-links svg { flex-shrink: 0; }
@media (min-width: 980px) {
  .app-header-content {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr) max-content;
    gap: var(--ui-space-4);
    min-height: 68px;
  }
  .app-desktop-nav { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px; }
  .app-desktop-nav a { gap: 6px; padding: 6px 9px; font-size: .875rem; font-weight: 650; }
  .app-mobile-nav { display: none; }
}
</style>
