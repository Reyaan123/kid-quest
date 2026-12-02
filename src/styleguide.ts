/**
 * Living style guide for Minute Jar (DESIGN.md). Every token and component, in every state,
 * switchable between the parent and child scale and between light and dark (parent only).
 */
import './shared/theme.css'
import './styleguide/styleguide.css'
import { esc } from './shared/dom'
import { sound } from './shared/sound'
import { applyTheme, bindRadioGroup, initUi, readThemePref, segmented, wordmark, type AppKind, type ThemePref } from './shared/ui'
import { contentSection } from './styleguide/contentSection'
import { controlsSection } from './styleguide/controlsSection'
import { section, type SectionDef } from './styleguide/kit'
import { signatureSection } from './styleguide/signatureSection'
import { tokensSection } from './styleguide/tokensSection'

const SECTIONS: SectionDef[] = [tokensSection, controlsSection, contentSection, signatureSection]
const APP_KEY = 'mj.styleguide.app'

function readApp(): AppKind {
  try {
    return window.localStorage.getItem(APP_KEY) === 'kid' ? 'kid' : 'parent'
  } catch {
    return 'parent'
  }
}

function topBar(app: AppKind, theme: ThemePref): string {
  const appSwitch = segmented({
    label: 'Scale',
    value: app,
    options: [
      { value: 'parent', label: 'Parent' },
      { value: 'kid', label: 'Child' },
    ],
  })
  const themeSwitch = segmented({
    label: 'Theme',
    value: app === 'kid' ? 'light' : theme,
    options: [
      { value: 'system', label: 'System', disabled: app === 'kid' },
      { value: 'light', label: 'Light' },
      { value: 'dark', label: 'Dark', disabled: app === 'kid' },
    ],
  })
  return (
    `<header class="sg-top">` +
    `<div class="sg-top__brand">${wordmark({ size: 24 })}<span class="t-small ink-2">Design system</span></div>` +
    `<div class="sg-top__controls">` +
    `<div class="sg-top__control" data-control="app"><span class="t-label ink-2">Scale</span>${appSwitch}</div>` +
    `<div class="sg-top__control" data-control="theme"><span class="t-label ink-2">Theme</span>${themeSwitch}</div>` +
    `</div></header>`
  )
}

function toc(): string {
  return `<nav class="sg-toc" aria-label="Sections">${SECTIONS.map((s) => `<a href="#${esc(s.id)}">${esc(s.title)}</a>`).join('')}</nav>`
}

function render(): void {
  const app = readApp()
  initUi(app)
  const theme = readThemePref()
  const root = document.querySelector<HTMLElement>('#app')
  if (!root) return
  const scrollY = window.scrollY
  root.innerHTML = `<div class="sg">${topBar(app, theme)}<div class="sg-body">${toc()}<main>${SECTIONS.map(section).join('')}</main></div></div>`
  for (const def of SECTIONS) {
    const el = root.querySelector<HTMLElement>(`#${def.id}`)
    if (el) def.bind?.(el)
  }
  const appGroup = root.querySelector<HTMLElement>('[data-control="app"] [role="radiogroup"]')
  const themeGroup = root.querySelector<HTMLElement>('[data-control="theme"] [role="radiogroup"]')
  if (appGroup) {
    bindRadioGroup(appGroup, (value) => {
      try {
        window.localStorage.setItem(APP_KEY, value)
      } catch {
        /* private mode */
      }
      render()
    })
  }
  if (themeGroup) {
    bindRadioGroup(themeGroup, (value) => {
      applyTheme(value as ThemePref)
      render()
    })
  }
  window.scrollTo(0, scrollY)
}

sound.installUnlock()
window.addEventListener('sg:rerender', render)
render()
