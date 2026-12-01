import { nextTick } from 'vue'
import { START_LOCATION, type RouteLocationNormalized } from 'vue-router'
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
  // Vue Router passes the same route object when an already active link is followed.
  if (to !== from && to.path === from.path && to.hash === from.hash && !savedPosition) return false
  if (to.name === 'theory-topic' && (to.hash || savedPosition)) {
    await loadTheoryArticle(String(to.params.topicId ?? '')).catch(() => null)
    await nextTick()
    if (!isCurrent()) return false
  }
  const target = to.hash ? document.getElementById(to.hash.slice(1)) : null
  const restore = target && from === START_LOCATION ? null : savedPosition
  if (target) {
    const offset = 16
    // Keep focus at the heading only when the restored reading position is there.
    if (!restore || Math.abs(target.getBoundingClientRect().top + window.scrollY - (restore.top ?? 0) - offset) <= 2) {
      (target.closest('button') ?? target).focus({ preventScroll: true })
    }
    return restore ?? { el: target, top: offset }
  }
  if (to.hash) return restore ?? (to.path === from.path ? false : { top: 0 })
  return restore ?? resolveScrollBehavior(to, from, null)
}
