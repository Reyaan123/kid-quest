/**
 * App scope and theme (DESIGN 5). The child app is light only; the parent app follows the OS
 * unless the person picks Light or Dark in Settings (stored per device in localStorage['mj.theme']).
 */
import { isInactive } from './button'
import { ensureToastRegion } from './toast'

export type AppKind = 'parent' | 'kid'
export type ThemePref = 'system' | 'light' | 'dark'
export const THEME_KEY = 'mj.theme'

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readThemePref(): ThemePref {
  const v = storage()?.getItem(THEME_KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

/** Apply a preference to <html data-theme>. 'system' removes the attribute. */
export function applyTheme(pref: ThemePref, persist = true): void {
  const root = document.documentElement
  if (root.dataset.app === 'kid') {
    root.removeAttribute('data-theme')
    return
  }
  if (pref === 'system') root.removeAttribute('data-theme')
  else root.dataset.theme = pref
  if (persist) {
    try {
      if (pref === 'system') storage()?.removeItem(THEME_KEY)
      else storage()?.setItem(THEME_KEY, pref)
    } catch {
      /* private mode: the choice lasts for this page only */
    }
  }
  syncThemeColor()
}

/** Keep <meta name="theme-color"> on the current --bg so the iOS status bar area matches. */
export function syncThemeColor(): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) return
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
  if (bg) meta.content = bg
}

let guardsInstalled = false
let schemeListener = false

/** Ignore clicks on aria-disabled / busy controls (they stay focusable so they can explain why). */
function installInactiveGuard(): void {
  if (guardsInstalled) return
  guardsInstalled = true
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element | null)?.closest('[aria-disabled="true"], [aria-busy="true"]')
      if (el && isInactive(el) && el.matches('button, a, [role="radio"], [role="switch"], [role="checkbox"]')) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    true,
  )
}

/**
 * Call once at boot, before rendering: sets <html data-app>, applies the theme (parent),
 * and installs the disabled/busy click guard.
 */
export function initUi(app: AppKind): void {
  const root = document.documentElement
  root.dataset.app = app
  if (!root.lang) root.lang = 'en'
  installInactiveGuard()
  if (document.body) ensureToastRegion()
  if (app === 'parent') {
    applyTheme(readThemePref(), false)
    if (!schemeListener) {
      schemeListener = true
      window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', syncThemeColor)
    }
  } else {
    root.removeAttribute('data-theme')
    syncThemeColor()
  }
}
