/** Bottom tab bar and the frame shared by the three main tabs. */
import { icon, type IconName } from '../shared/art'
import { find, html } from '../shared/dom'
import type { App, Tab } from './app'

const TABS: readonly { readonly tab: Tab; readonly label: string; readonly icon: IconName }[] = [
  { tab: 'home', label: 'Home', icon: 'home' },
  { tab: 'play', label: 'Play', icon: 'game' },
  { tab: 'lessons', label: 'Assigned', icon: 'school' },
]

function tabbarHtml(active: Tab): string {
  const buttons = TABS.map(
    (t) => `
      <button class="tab ${t.tab === active ? 'is-active' : ''}" data-tab="${t.tab}" ${t.tab === active ? 'aria-current="page"' : ''}>
        <span class="tab-dot">${icon(t.icon, 26)}</span>${t.label}
      </button>`,
  ).join('')
  return `<nav class="tabbar" aria-label="Main">${buttons}</nav>`
}

/** Put `content` in the page with the tab bar underneath. */
export function mountTab(app: App, active: Tab, content: HTMLElement): void {
  const frame = html(`<div><main class="shell"><div class="stack tab-content"></div></main>${tabbarHtml(active)}</div>`)
  find(frame, '.tab-content').append(content)
  frame.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab as Tab
      if (tab !== active) app.go({ name: 'tab', tab })
    })
  })
  app.root.replaceChildren(frame)
}

/** Title row used at the top of Play and Lessons. */
export function pageHeader(title: string, trailing = ''): string {
  return `<header class="topbar"><h1>${title}</h1>${trailing}</header>`
}
