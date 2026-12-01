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
const desktopNav = useTemplateRef<HTMLElement>('desktop-nav')
const resizeFocus = shallowRef<HTMLElement | null>(null)
let openedAt: string | undefined
const mobileMoreActive = computed(() => sections.slice(4).some(item => isCurrent(item.to)))

function isCurrent(path: string) {
  return route.path === path || route.path.startsWith(path + '/')
}
function setMoreOpen(open: boolean) {
  if (open) resizeFocus.value = null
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
  if (!height && moreOpen.value) {
    resizeFocus.value = desktopNav.value?.querySelector('[aria-current]') ?? desktopNav.value?.querySelector('a') ?? null
    setMoreOpen(false)
  }
}, { box: 'border-box' })

onBeforeUnmount(() => document.documentElement.style.removeProperty('--ui-nav-height'))
</script>

<template>
  <header class="app-header">
    <div class="app-header-content">
      <RouterLink class="app-brand" to="/cards" aria-label="Λέξη — карточки" data-ui-focus>
        <span class="app-brand-mark" aria-hidden="true">λ</span>
        <span lang="el" aria-hidden="true">λέξη<span class="app-brand-period">.</span></span>
      </RouterLink>

      <nav ref="desktop-nav" class="app-desktop-nav" aria-label="Главное меню">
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
    <ResponsiveDialog :open="moreOpen" :restore-focus="resizeFocus" title="Ещё разделы" @update:open="setMoreOpen">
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
  background: var(--background);
  color: var(--foreground);
  font-family: var(--font-app);
}
.app-header { position: relative; z-index: 2; border-bottom: 1px solid var(--border); }
.app-header-content {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--ui-space-3);
  min-height: 60px;
  margin-inline: auto;
  padding: calc(var(--ui-space-2) + env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right)) var(--ui-space-2) max(16px, env(safe-area-inset-left));
}
.app-header-account { margin-inline-start: auto; min-width: 0; }
.app-header-account :deep(.account-trigger) {
  max-width: 100%;
  border-color: var(--border);
  border-radius: 999px;
  font-size: .8125rem;
}
.app-brand {
  display: inline-flex;
  align-items: center;
  gap: var(--ui-space-2);
  width: fit-content;
  min-height: var(--ui-control);
  border-radius: var(--ui-radius-control);
  color: var(--foreground);
  font: 800 1.4375rem/1 var(--font-heading);
  letter-spacing: -.055em;
  text-decoration: none;
  white-space: nowrap;
}
.app-brand-mark {
  display: grid;
  place-items: center;
  flex: none;
  width: 33px;
  height: 33px;
  padding-bottom: 3px;
  border-radius: 11px;
  background: var(--primary);
  color: var(--primary-foreground);
  font-family: Georgia, serif;
  font-size: 24px;
  font-weight: 400;
  line-height: 1;
}
.app-brand-period { color: #9a6849; }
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
  box-shadow: 0 -2px 8px rgb(43 45 37 / 5%);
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
  background: var(--surface);
  color: var(--primary);
  box-shadow: var(--ui-shadow-selection);
}
.app-desktop-nav a svg, .app-mobile-nav > :is(a, button) svg { color: var(--primary); }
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
    min-height: 76px;
    padding-inline: max(5%, env(safe-area-inset-left)) max(5%, env(safe-area-inset-right));
  }
  .app-desktop-nav { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
  .app-desktop-nav a { gap: 8px; padding: 6px clamp(8px, 1vw, 14px); border: 1px solid transparent; font-size: .875rem; font-weight: 500; }
  .app-desktop-nav a[data-selected='true'] { border-color: var(--border); font-weight: 700; }
  .app-mobile-nav { display: none; }
}
</style>
