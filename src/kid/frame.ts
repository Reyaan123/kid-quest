/** The frame around every child screen: demo strip, offline banner, Learn / Play tab bar. */
import { find, html } from '../shared/dom'
import { Lock, NotebookPen, Play } from '../shared/icons'
import { banner, tabBar } from '../shared/ui'
import type { App, Tab } from './app'
import { OFFLINE_BANNER, wholeMinutes } from './copy'
import { minutesChipText } from './jarKit'
import { bindDemoExit, kidDemoStrip } from './demo'

export interface FrameOptions {
  readonly tab?: Tab
  /** Extra class on the page column (e.g. kid-page--narrow). */
  readonly pageClass?: string
  /** Show the offline banner (Learn, Play). */
  readonly offlineBanner?: boolean
  /** Top bar markup that sits above the page column (practice, player, games). */
  readonly topBar?: string
}

/** The Play tab shows the minutes only when they can be used; blocked play shows a lock (visual critique 52). */
function tabs(app: App, active: Tab): string {
  const m = app.store.model()
  const minutes = wholeMinutes(m.balanceSeconds)
  const blocked = m.playState.block !== 'ok' && m.playState.block !== 'empty'
  const play = blocked
    ? { id: 'play', label: 'Play', href: '#play', icon: Lock, ariaLabel: 'Play, locked right now' }
    : { id: 'play', label: 'Play', href: '#play', icon: Play, minutes }
  return tabBar([{ id: 'learn', label: 'Learn', href: '#learn', icon: NotebookPen }, play], active, 'kid')
}

/** Mount `content` in the frame and return the page element. Clicks on tabs route without a reload. */
export function mountFrame(app: App, content: HTMLElement | string, o: FrameOptions = {}): { page: HTMLElement; frame: HTMLElement; cleanup: () => void } {
  const showOffline = o.offlineBanner === true && !app.online()
  const demo = app.demo ? kidDemoStrip(app.store.model().name) : ''
  document.documentElement.classList.toggle('no-tabbar', !o.tab)
  document.documentElement.classList.toggle('has-demo', app.demo !== null)
  const frame = html(`
    <div class="kid-frame${o.tab ? ' kid-frame--tabs' : ''}">
      ${demo}
      ${o.topBar ?? ''}
      <div class="shell__main">
        ${showOffline ? `<div class="kid-banner">${banner({ kind: 'offline', text: OFFLINE_BANNER })}</div>` : ''}
        <main class="page kid-page fade-in ${o.pageClass ?? ''}" id="main"></main>
      </div>
      ${o.tab ? tabs(app, o.tab) : ''}
    </div>`)
  const page = find(frame, 'main')
  if (typeof content === 'string') page.innerHTML = content
  else page.append(content)
  const onTab = (e: Event) => {
    const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('[data-tab]')
    if (!link) return
    e.preventDefault()
    const target = link.dataset.tab as Tab
    if (target !== o.tab) app.go({ name: target })
  }
  frame.addEventListener('click', onTab)
  const stopDemo = bindDemoExit(frame, app.demo)
  app.root.replaceChildren(frame)
  return {
    page,
    frame,
    cleanup: () => {
      frame.removeEventListener('click', onTab)
      stopDemo()
    },
  }
}

/** 56 px top bar for practice, player and games: leading icon button, title, trailing markup. */
export function topBar(leading: string, title: string, trailing = ''): string {
  return `<header class="top-bar kid-top-bar">${leading}<span class="top-bar__title">${title}</span>${trailing}</header>`
}

/**
 * While a sheet holds the screen still (main.ts), keep the minutes shown behind it current: the Play
 * tab label and the Play header chip (child critique N14: "Now you have 12 minutes" over a stale "2 min").
 */
export function patchJarBehindSheet(app: App): void {
  const m = app.store.model()
  const minutes = wholeMinutes(m.balanceSeconds)
  const blocked = m.playState.block !== 'ok' && m.playState.block !== 'empty'
  const label = app.root.querySelector('[data-tab="play"] .tab__label')
  if (label && !blocked) label.textContent = `Play · ${minutes} min`
  app.root.querySelectorAll<HTMLElement>('[data-min-chip]').forEach((chip) => {
    chip.textContent = minutesChipText(m.balanceSeconds)
    chip.setAttribute('aria-label', `${minutes === 1 ? '1 minute' : `${minutes} minutes`} in your jar`)
  })
}
