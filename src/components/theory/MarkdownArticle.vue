<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'

const props = defineProps<{ html: string }>()
const root = useTemplateRef('markdown')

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
  <div ref="markdown" class="theory-markdown" v-html="html"></div>
</template>
