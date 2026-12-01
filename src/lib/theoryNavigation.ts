import { nextTick } from 'vue'
import type { RouteLocationNormalized } from 'vue-router'
import { loadTheoryArticle } from '../data/theory/loadArticle'
import { resolveScrollBehavior } from './scrollBehavior'

let catalogTop = 0

export function rememberTheoryCatalogScroll(top: number) {
  catalogTop = top
}

export async function resolveTheoryScroll(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
  savedPosition: { left?: number; top?: number } | null,
  isCurrent: () => boolean,
): Promise<ReturnType<typeof resolveScrollBehavior> | { el: HTMLElement; top: number }> {
  if (!isCurrent()) return false
  if (to.name === 'theory') return savedPosition ?? { top: catalogTop }
  if (to.path === from.path && to.hash === from.hash && !savedPosition) return false
  if (to.name === 'theory-topic' && (to.hash || savedPosition)) {
    await loadTheoryArticle(String(to.params.topicId ?? '')).catch(() => null)
    await nextTick()
    if (!isCurrent()) return false
  }
  if (to.hash) {
    const target = document.getElementById(to.hash.slice(1))
    if (target) {
      (target.closest('button') ?? target).focus({ preventScroll: true })
      return { el: target, top: 16 }
    }
    return savedPosition ?? (to.path === from.path ? false : { top: 0 })
  }
  return savedPosition ?? resolveScrollBehavior(to, from, null)
}
