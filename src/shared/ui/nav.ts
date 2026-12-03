import { icon, type IconNode } from '../icons'
import { esc } from '../dom'
import { attrs, cx } from './attrs'
import { badge } from './display'
import { wordmark } from './jar'

export interface NavItem {
  id: string
  label: string
  href: string
  icon: IconNode
  /** Count badge (Today: waiting requests). */
  badge?: number
  /** Accessible name override, e.g. "Today, 1 request waiting". */
  ariaLabel?: string
  /** Child Play tab: minutes shown in the label ("Play · 24 min"). */
  minutes?: number
}

/** "Today, 1 request waiting" for badge counts. */
export function badgeLabel(label: string, count: number, noun = 'request'): string {
  if (!count) return label
  return `${label}, ${count} ${count === 1 ? noun : `${noun}s`} waiting`
}

function itemLabel(item: NavItem): string {
  return item.minutes !== undefined ? `${item.label} · ${item.minutes} min` : item.label
}

/** DESIGN 13.25. Links with aria-current="page"; parent 56 px (icon 24), child 64 px (icon 28). */
export function tabBar(items: NavItem[], activeId: string, app: 'parent' | 'kid' = 'parent'): string {
  const size = app === 'kid' ? 28 : 24
  const links = items
    .map((item) => {
      const active = item.id === activeId
      const count = item.badge ?? 0
      const name = item.ariaLabel ?? (count ? badgeLabel(item.label, count) : undefined)
      const minutesCls = item.minutes !== undefined && item.minutes > 0 ? 'tab--minutes' : undefined
      return (
        `<a${attrs({
          class: cx('tab', minutesCls),
          href: item.href,
          'aria-current': active ? 'page' : undefined,
          'aria-label': name,
          'data-tab': item.id,
        })}>` +
        `<span class="tab__icon">${icon(item.icon, { size })}${badge(count)}</span>` +
        `<span class="tab__label">${esc(itemLabel(item))}</span></a>`
      )
    })
    .join('')
  return `<nav class="${cx('tabbar', `tabbar--${app}`)}" aria-label="Main">${links}</nav>`
}

/** Desktop sidebar (>= 1024 px): wordmark, nav items 44 px, `bottom` items pinned to the end. */
export function sidebar(items: NavItem[], bottom: NavItem[], activeId: string, homeHref = '#today'): string {
  const link = (item: NavItem) => {
    const active = item.id === activeId
    const count = item.badge ?? 0
    return (
      `<a${attrs({
        class: 'side-nav__item',
        href: item.href,
        'aria-current': active ? 'page' : undefined,
        'aria-label': count ? badgeLabel(item.label, count) : undefined,
        'data-tab': item.id,
      })}>${icon(item.icon, { size: 20 })}<span class="side-nav__label">${esc(item.label)}</span>${badge(count)}</a>`
    )
  }
  return (
    `<nav class="side-nav" aria-label="Main">` +
    `<div class="side-nav__brand">${wordmark({ size: 24, href: homeHref })}</div>` +
    `<div class="side-nav__items">${items.map(link).join('')}</div>` +
    `<div class="side-nav__bottom">${bottom.map(link).join('')}</div>` +
    `</nav>`
  )
}

/** Move aria-current to the item for `id` without re-rendering. */
export function setActiveTab(nav: HTMLElement, id: string): void {
  for (const a of nav.querySelectorAll<HTMLElement>('[data-tab]')) {
    if (a.dataset.tab === id) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
}

/** Large titles that collapse into the inline title bar (the first matching h1 on the page). */
export const LARGE_TITLE_SELECTOR = '.page-header__title, h1.t-title, h1.k-title'

let largeTitleInstalled = false

/**
 * iOS large-title behaviour for any screen: once the page's large title scrolls under the top
 * edge, a translucent inline bar fades in with the same title (centred, 17 px semibold). The bar is
 * aria-hidden because the real h1 stays in the document. Installed once by initUi().
 */
export function installLargeTitleBar(doc: Document = document): () => void {
  if (largeTitleInstalled || typeof window === 'undefined' || !doc.body) return () => undefined
  largeTitleInstalled = true
  const bar = doc.createElement('div')
  bar.className = 'nav-inline'
  bar.setAttribute('aria-hidden', 'true')
  const label = doc.createElement('span')
  label.className = 'nav-inline__title'
  bar.append(label)
  doc.body.append(bar)
  let queued = false
  const update = () => {
    queued = false
    const strip = doc.querySelector<HTMLElement>('.demo-strip')
    const stripBottom = strip ? Math.max(0, strip.getBoundingClientRect().bottom) : 0
    bar.style.setProperty('--nav-inline-top', `${stripBottom}px`)
    bar.style.setProperty('--nav-inline-safe', strip ? '0px' : 'var(--safe-top)')
    const title = [...doc.querySelectorAll<HTMLElement>(LARGE_TITLE_SELECTOR)].find(
      (el) => !el.closest('.sheet-layer, [hidden]') && el.getClientRects().length > 0,
    )
    if (!title) {
      delete bar.dataset.shown
      return
    }
    const text = title.textContent?.trim() ?? ''
    if (label.textContent !== text) label.textContent = text
    const barBottom = bar.getBoundingClientRect().bottom
    const shown = title.getBoundingClientRect().bottom <= barBottom
    if (shown) bar.dataset.shown = ''
    else delete bar.dataset.shown
  }
  const schedule = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(update)
  }
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  window.addEventListener('hashchange', schedule)
  const observer = typeof MutationObserver !== 'undefined' ? new MutationObserver(schedule) : null
  observer?.observe(doc.body, { childList: true, subtree: true })
  schedule()
  return () => {
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', schedule)
    window.removeEventListener('hashchange', schedule)
    observer?.disconnect()
    bar.remove()
    largeTitleInstalled = false
  }
}
