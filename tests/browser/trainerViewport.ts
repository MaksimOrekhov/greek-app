import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'

export async function settleTrainerLayout(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
}

export async function assertTrainerViewport(page: Page, expectAction: boolean, label: string) {
  // Wait for both observers to process the new viewport and wrapped labels.
  await page.waitForFunction(() => {
    const nav = document.querySelector<HTMLElement>('.app-mobile-nav')!
    const action = document.querySelector<HTMLElement>('.trainer-active .trainer-action')
    const style = getComputedStyle(document.documentElement)
    const minimum = parseFloat(getComputedStyle(nav).minHeight)
    const match = document.querySelector('.match-option')
    if (match && getComputedStyle(match).fontSize !== style.fontSize) return false
    // The root variable can be current before the fixed button has applied the new inset.
    if (action && nav.offsetHeight) {
      const inset = nav.offsetHeight + parseFloat(style.getPropertyValue('--ui-space-2'))
      if (parseFloat(getComputedStyle(action).bottom) !== inset) return false
    }
    return (getComputedStyle(nav).display === 'none' || nav.offsetHeight >= Math.floor(minimum))
      && parseFloat(style.getPropertyValue('--ui-nav-height')) === nav.offsetHeight
      && (!action || parseFloat(style.getPropertyValue('--trainer-action-height')) === action.offsetHeight)
  })
  await settleTrainerLayout(page)
  const issues = await page.evaluate(required => {
    const errors: string[] = []
    const buttons = document.querySelectorAll<HTMLElement>('.trainer-active .trainer-action')
    if (buttons.length !== Number(required)) errors.push('actions: ' + buttons.length)
    const panel = document.querySelector('.trainer-panel')!
    const nav = document.querySelector('.app-mobile-nav')!.getBoundingClientRect()
    const limit = nav.height ? nav.top : innerHeight
    const action = buttons[0]
    const rect = action?.getBoundingClientRect()
    if (document.documentElement.scrollWidth > innerWidth + 1) errors.push('horizontal overflow')
    if (rect && (rect.left < 0 || rect.right > innerWidth || rect.width < 44 || rect.height < 44)) errors.push('invalid action size')
    if (rect && nav.height && (rect.top < 0 || rect.bottom > limit || rect.bottom < limit - 16)) {
      errors.push('dock at ' + [rect.top, rect.bottom] + ', nav at ' + limit)
    }
    const previous = scrollY
    // A long exercise may scroll behind the dock. Each control must be reachable on its own.
    for (const control of panel.querySelectorAll('button:enabled, a[href]')) {
      if (control === action || !control.getClientRects().length) continue
      control.scrollIntoView({ block: 'center', behavior: 'instant' })
      const box = control.getBoundingClientRect()
      if (control.matches('.match-option') && box.height <= limit && (box.top < -1 || box.bottom > limit + 1)) {
        errors.push('partly hidden match option: ' + control.textContent?.trim())
      }
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      if (!control.contains(hit)) errors.push('covered control: ' + control.outerHTML.slice(0, 100))
    }
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
    const last = panel.getBoundingClientRect().bottom
    const available = rect && nav.height ? rect.top - 8 : limit
    if (last > available + 1) errors.push('panel ends at ' + last + ', visible until ' + available)
    if (action) {
      const current = action.getBoundingClientRect()
      const hit = document.elementFromPoint(current.left + current.width / 2, current.top + current.height / 2)
      if (!action.contains(hit)) errors.push('action obscured by ' + hit?.className)
    }
    window.scrollTo({ top: previous, behavior: 'instant' })
    return errors
  }, expectAction)
  assert.deepEqual(issues, [], label + ': ' + issues.join(', '))
}
