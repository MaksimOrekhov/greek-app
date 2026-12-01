<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{ html: string }>()
const root = useTemplateRef('markdown')
const router = useRouter()

function followInternalLink(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]')
  const href = anchor?.getAttribute('href')
  if (!href?.startsWith('#/') || anchor?.hasAttribute('download') || (anchor?.target && anchor.target !== '_self')) return
  event.preventDefault()
  // The app shell displays route-load failures reported to the router.
  void router.push(href.slice(1)).catch(() => undefined)
}

watch([root, () => props.html], ([element], _, onCleanup) => {
  if (!element) return
  const wraps = [...element.querySelectorAll<HTMLElement>('.table-wrap')]
  function update() {
    wraps.forEach((wrap, index) => {
      const scrollable = wrap.scrollWidth > wrap.clientWidth + 1
      wrap.toggleAttribute('data-scrollable', scrollable)
      if (scrollable) {
        wrap.tabIndex = 0
        wrap.setAttribute('role', 'region')
        wrap.setAttribute('aria-label', `Таблица ${index + 1}. Горизонтальная прокрутка`)
      } else {
        wrap.removeAttribute('tabindex')
        wrap.removeAttribute('role')
        wrap.removeAttribute('aria-label')
      }
    })
  }
  const observer = new ResizeObserver(update)
  for (const wrap of wraps) {
    observer.observe(wrap)
    const table = wrap.querySelector('table')
    if (table) observer.observe(table)
  }
  update()
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })
</script>

<template>
  <div ref="markdown" class="theory-markdown" v-html="html" @click="followInternalLink"></div>
</template>
