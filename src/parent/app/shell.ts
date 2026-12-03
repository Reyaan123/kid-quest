/**
 * Signed-in frame: desktop sidebar, phone tab bar, the routed <main>, request toasts and the
 * unsaved-changes guard. Each route gets a fresh Scope that is destroyed on the next route.
 */
import { CalendarDays, List, School, Settings, Sun, Users } from '../../shared/icons'
import { badge, confirmSheet, showToast, sidebar, tabBar, type NavItem } from '../../shared/ui'
import { parseRoute, tabFor, type Route } from '../lib/route'
import { MOUNTS } from '../screens/registry'
import { createScope, type Scope } from './scope'
import { hasPendingUndo } from './undo'
import type { ScreenHandle, Session } from './session'

interface Current {
  readonly hash: string
  readonly route: Route
  readonly scope: Scope
  readonly handle: ScreenHandle | void
}

function navItems(session: Session, pending: number): { main: NavItem[]; bottom: NavItem[]; tabs: NavItem[] } {
  const today: NavItem = { id: 'today', label: 'Today', href: '#today', icon: Sun, badge: pending }
  const main: NavItem[] = [
    today,
    { id: 'activity', label: 'Activity', href: '#activity', icon: List },
    { id: 'week', label: 'Week', href: '#week', icon: CalendarDays },
    { id: 'family', label: 'Family', href: '#family', icon: Users },
  ]
  if (session.profile().teaching) main.push({ id: 'classes', label: 'Classes', href: '#classes', icon: School })
  const bottom: NavItem[] = [{ id: 'settings', label: 'Settings', href: '#settings', icon: Settings }]
  return { main, bottom, tabs: main }
}

function frame(session: Session, active: string): string {
  const pending = session.store.pending().length
  const { main, bottom, tabs } = navItems(session, pending)
  return (
    `<a class="skip-link" href="#main" data-skip>Skip to content</a>` +
    sidebar(main, bottom, active) +
    `<div class="shell__main"><main id="main" class="page pp-main" tabindex="-1"></main></div>` +
    tabBar(tabs, active)
  )
}

/**
 * Update the Today badge in both navs without re-rendering them (keeps focus where it is).
 * The count is spoken from content (", 1 request waiting"), not an aria-label, so the visible
 * text stays part of the accessible name.
 */
function updateBadges(root: HTMLElement, count: number): void {
  for (const link of root.querySelectorAll<HTMLElement>('[data-tab="today"]')) {
    link.querySelector('.badge')?.remove()
    link.querySelector('[data-badge-text]')?.remove()
    link.removeAttribute('aria-label')
    if (count === 0) continue
    const holder = link.querySelector('.tab__icon') ?? link
    holder.insertAdjacentHTML('beforeend', badge(count))
    const label = link.querySelector('.tab__label, .side-nav__label')
    const words = `, ${count} ${count === 1 ? 'request' : 'requests'} waiting`
    label?.insertAdjacentHTML('beforeend', `<span class="visually-hidden" data-badge-text>${words}</span>`)
  }
}

function setActive(root: HTMLElement, tab: string): void {
  for (const link of root.querySelectorAll<HTMLElement>('[data-tab]')) {
    // Phone has no Settings tab: it is reached from Family, so Family stays lit there.
    const want = tab === 'settings' && link.closest('.tabbar') ? 'family' : tab
    if (link.dataset.tab === want) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
}

export function startShell(root: HTMLElement, session: Session): () => void {
  let current: Current | null = null
  let navToken = 0

  const render = () => {
    const tab = current ? tabFor(current.route) : 'today'
    root.innerHTML = frame(session, tab)
    setActive(root, tab)
    updateBadges(root, session.store.pending().length)
  }

  const mount = (hash: string, focus: boolean) => {
    // A newer build took over the worker: switching screens is the idle moment to load it.
    const sw = (window as { minuteJarSw?: { updateReady?: boolean; applyUpdate?: () => void } }).minuteJarSw
    if (current && sw?.updateReady && !current.handle?.isDirty?.() && !hasPendingUndo()) {
      sw.applyUpdate?.()
      return
    }
    current?.scope.destroy()
    const route = parseRoute(hash)
    const main = root.querySelector<HTMLElement>('#main')
    if (!main) return
    const scope = createScope()
    main.replaceChildren()
    main.dataset.route = route.name
    main.classList.remove('fade-in')
    void main.offsetWidth
    main.classList.add('fade-in')
    setActive(root, tabFor(route))
    const handle = MOUNTS[route.name](main, session, route, scope)
    current = { hash, route, scope, handle }
    window.scrollTo(0, 0)
    if (focus) main.querySelector<HTMLElement>('h1[tabindex="-1"]')?.focus({ preventScroll: true })
  }

  const onHash = async () => {
    const hash = location.hash || '#today'
    if (current && hash === current.hash) return
    const token = ++navToken
    if (current?.handle?.isDirty?.()) {
      const from = current.hash
      history.replaceState(null, '', from)
      const ok = await confirmSheet({
        title: 'Discard changes?',
        line: 'Your changes on this screen haven’t been saved.',
        confirmLabel: 'Discard changes',
        cancelLabel: 'Keep editing',
        destructive: true,
      })
      if (token !== navToken || !ok) return
      history.pushState(null, '', hash)
    }
    mount(hash, true)
  }

  const guardTarget = (hash: string): string => {
    if (session.profile().onboarded) return hash
    // Joining another grown-up's family replaces onboarding (API.md 14.7).
    return hash.startsWith('#onboarding') || hash.startsWith('#join') ? hash : '#onboarding/1'
  }

  const onHashGuarded = () => {
    const wanted = guardTarget(location.hash || '#today')
    if (wanted !== (location.hash || '#today')) {
      history.replaceState(null, '', wanted)
    }
    void onHash()
  }

  render()
  const first = guardTarget(location.hash || '#today')
  if (first !== location.hash) history.replaceState(null, '', first)
  mount(first, false)

  window.addEventListener('hashchange', onHashGuarded)
  const offStore = session.store.on((e) => {
    if (e.type === 'today') updateBadges(root, session.store.pending().length)
    if (e.type === 'new-request') {
      const text = `${e.child.nickname} asks for ${e.request.minutes} more minutes.`
      const onToday = current?.route.name === 'today' || current?.route.name === 'requests'
      // Stays up longer than a status toast (critique polish 6); the Today badge remains after it.
      if (!hasPendingUndo()) showToast(text, onToday ? { duration: 15_000 } : { duration: 20_000, action: { label: 'View', onClick: () => session.go('#today') } })
    }
  })
  const onSkip = (e: Event) => {
    if (!(e.target as HTMLElement).closest('[data-skip]')) return
    e.preventDefault()
    root.querySelector<HTMLElement>('#main')?.focus()
  }
  root.addEventListener('click', onSkip)

  session.refreshShell = () => {
    const hash = current?.hash ?? '#today'
    render()
    mount(hash, false)
  }

  return () => {
    window.removeEventListener('hashchange', onHashGuarded)
    root.removeEventListener('click', onSkip)
    offStore()
    current?.scope.destroy()
    current = null
    root.replaceChildren()
  }
}
