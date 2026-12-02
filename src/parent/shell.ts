import { icon, type IconName } from '../shared/art'
import { esc, find, html } from '../shared/dom'
import { mountAccount } from './account'
import { mountBuilder } from './builder'
import { mountChild } from './childView'
import { mountClassDetail, mountClasses } from './classes'
import { mountFamily } from './family'
import { mountLessons } from './lessons'
import { looksLikeKidDevice, KID_DEVICE_WARNING } from './kidDevice'
import { mountMaterials } from './materials'
import { parseRoute, routeHash, TABS, type Route, type Tab } from './route'
import type { Cleanup, Ctx, Mount } from './ui'

const TAB_META: Record<Tab, { label: string; icon: IconName }> = {
  family: { label: 'Students', icon: 'users' },
  classes: { label: 'Classes', icon: 'school' },
  lessons: { label: 'Lessons', icon: 'book' },
  account: { label: 'Account', icon: 'lock' },
}

function viewFor(route: Route): Mount {
  switch (route.tab) {
    case 'family':
      return route.page === 'child' ? mountChild : mountFamily
    case 'classes':
      return route.page === 'class' ? mountClassDetail : mountClasses
    case 'lessons':
      if (route.page === 'materials') return mountMaterials
      return route.page === 'new' || route.page === 'edit' ? mountBuilder : mountLessons
    default:
      return mountAccount
  }
}

const BRAND_MARK = `<span class="brand-mark">${icon('check', 18)}</span>`

function navMarkup(): string {
  const tabs = TABS.map(
    (t) => `<a class="tab" data-tab="${t}" href="${esc(routeHash({ tab: t }))}">
      <span class="tab-dot">${icon(TAB_META[t].icon, 22)}</span><span>${esc(TAB_META[t].label)}</span></a>`,
  ).join('')
  return `<nav class="tabbar" aria-label="Main"><div class="brand sidebar-brand">${BRAND_MARK}<span>Kid Quest<small>Grown-ups</small></span></div>${tabs}</nav>`
}

/** Closes any open sheet/dialog through its own close button, so its cleanup (timers, pending promises) runs. */
function closeOverlays(): void {
  document.querySelectorAll('.overlay').forEach((o) => {
    const closer = o.querySelector<HTMLElement>('[data-close]')
    if (closer) closer.click()
    else o.remove()
  })
}

/** Renders the signed-in app (nav + current view) and returns a function that tears it down. */
export function startShell(root: HTMLElement, ctx: Ctx): () => void {
  root.replaceChildren(html(`<header class="appbar"><div class="brand">${BRAND_MARK}<span>Kid Quest</span></div></header>`),
    html('<main class="shell"><div id="view"></div></main>'),
    html(navMarkup()),)
  if (looksLikeKidDevice(window.localStorage)) {
    find(root, '.shell').prepend(html(`<div class="card card--orange small" role="alert">${esc(KID_DEVICE_WARNING)}</div>`))
  }
  const view = find(root, '#view')
  let stopView: Cleanup | void
  let stopped = false

  const render = () => {
    if (stopped) return
    stopView?.()
    closeOverlays()
    const route = parseRoute(window.location.hash)
    root.querySelectorAll<HTMLElement>('.tab').forEach((t) => {
      t.classList.toggle('is-active', t.dataset.tab === route.tab)
      if (t.dataset.tab === route.tab) t.setAttribute('aria-current', 'page')
      else t.removeAttribute('aria-current')
    })
    view.replaceChildren()
    const host = html('<div class="rise"></div>')
    view.append(host)
    stopView = viewFor(route)(host, ctx, route.id)
    window.scrollTo(0, 0)
  }

  window.addEventListener('hashchange', render)
  render()
  return () => {
    stopped = true
    window.removeEventListener('hashchange', render)
    stopView?.()
    closeOverlays()
  }
}
