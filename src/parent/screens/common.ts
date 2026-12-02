/** Small building blocks shared by parent screens. Every dynamic string goes through esc(). */
import { esc } from '../../shared/dom'
import { ChevronLeft, icon, RotateCw, WifiOff } from '../../shared/icons'
import { banner, iconButton, revealSkeletonAfterDelay, skeleton, skeletonRegion } from '../../shared/ui'
import type { Session } from '../app/session'
import type { Scope } from '../app/scope'
import { timeText } from '../lib/format'

/** Quiet back link above a page title ("‹ Maya"). */
export function backLink(label: string, href: string): string {
  return `<a class="pp-back" href="${esc(href)}">${icon(ChevronLeft, { size: 20 })}<span>${esc(label)}</span></a>`
}

/** Page header: h1 (focus target on route change) + optional trusted trailing markup. */
export function header(title: string, trailing = '', back = ''): string {
  return `${back}<header class="page-header pp-header"><h1 class="page-header__title" tabindex="-1">${esc(title)}</h1>${
    trailing ? `<div class="page-header__meta">${trailing}</div>` : ''
  }</header>`
}

/** Skeleton lines and blocks shaped like a list or panels; revealed only after 150 ms. */
export function mountSkeleton(host: HTMLElement, shape: 'panels' | 'rows' | 'form', scope: Scope): void {
  const rows = Array.from({ length: 5 }, () => `<div class="pp-skel-row">${skeleton({ kind: 'circle', size: 40 })}<div>${skeleton({ kind: 'line', width: 70 })}${skeleton({ kind: 'line', width: 40 })}</div></div>`).join('')
  const inner =
    shape === 'panels'
      ? skeleton({ kind: 'block', height: 240 }) + skeleton({ kind: 'block', height: 240 })
      : shape === 'form'
        ? skeleton({ kind: 'block', height: 180 }) + skeleton({ kind: 'block', height: 120 }) + skeleton({ kind: 'block', height: 160 })
        : rows
  host.innerHTML = skeletonRegion(`<div class="pp-skel pp-skel--${shape}">${inner}</div>`)
  const region = host.querySelector<HTMLElement>('.skeleton-region')
  if (region) scope.add(revealSkeletonAfterDelay(region))
}

/**
 * Run `draw` once the family list is known (it comes with Today's overview). Until then the
 * host shows a skeleton; a failed load shows the error with a retry.
 */
export function whenFamily(host: HTMLElement, session: Session, scope: Scope, draw: () => void): void {
  const store = session.store
  if (store.today !== null) {
    draw()
    return
  }
  mountSkeleton(host, 'rows', scope)
  const off = store.on((e) => {
    if (e.type !== 'today') return
    if (store.today !== null) {
      off()
      if (!scope.dead) draw()
    } else if (store.error) showError(host, 'Couldn’t load your family. Try again.', () => void store.refresh())
  })
  scope.add(off)
  void store.refresh()
}

/** Error banner with "Try again" wired to `retry`. */
export function showError(host: HTMLElement, message: string, retry: () => void): void {
  host.innerHTML = banner({ kind: 'error', text: message, retryAttrs: { 'data-retry': '' } })
  host.querySelector('[data-retry]')?.addEventListener('click', retry, { once: true })
}

/** "You're offline. Showing what we had at 4:12 pm." (DESIGN 3.2) or '' when online. */
export function offlineBanner(session: Session): string {
  const store = session.store
  if (store.online) return ''
  const clock = session.clock()
  const at = store.updatedAt ? ` Showing what we had at ${timeText(store.updatedAt, clock.tz, clock.h24)}.` : ''
  return banner({ kind: 'offline', text: `You’re offline.${at}` })
}

/** Live indicator for headers: "Live", or "Updated 4:12 pm" + refresh button when the socket is down. */
export function liveMeta(session: Session): string {
  const store = session.store
  if (store.live && store.online) return `<span class="pp-live"><span class="pp-live__dot" aria-hidden="true"></span>Live</span>`
  const clock = session.clock()
  const at = store.updatedAt ? `Updated ${timeText(store.updatedAt, clock.tz, clock.h24)}` : 'Not updated yet'
  return `<span class="pp-live pp-live--off">${esc(at)}${iconButton({ icon: RotateCw, label: 'Refresh', attrs: { 'data-refresh': '' } })}</span>`
}

/** Offline note for actions that need the server. */
export const offlineNote = (text: string): string => `<p class="pp-note">${icon(WifiOff, { size: 16 })}<span>${esc(text)}</span></p>`

/** Plural helper for counts in copy. */
export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** Copy text to the clipboard; resolves false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
