/** Child app entry: boot, the router and its gates, live re-rendering, the local schedule clock. */
import '../shared/theme.css'
import './css/kid.css'
import { initBackend, isConfigured, rpc, supabase } from '../shared/backend'
import { find, html } from '../shared/dom'
import { sound } from '../shared/sound'
import { button, initUi, jarGlyph, showToast } from '../shared/ui'
import { gate, goLearn, isLiveView, type App, type Cleanup, type DeviceAccess, type View } from './app'
import { renderBedtime } from './bedtime'
import { patchJarBehindSheet } from './frame'
import { clearCache } from './cache'
import { RELINK_NOTICE, UNLINKED_NOTICE } from './copy'
import { kidDemo, type KidDemo } from './demo'
import { DEFAULT_DEVICE, DEVICE_KEY, loadDevice, resolveStartMode, saveDevice } from './device'
import { installErrorHooks, report } from './errors'
import { renderHome } from './home'
import { showJarNews } from './jarNews'
import { currentUserId, renderLink, renderInstall, shouldInstallFirst } from './link'
import { startPairedStore } from './pairedRuntime'
import { renderPinSetup } from './pinSetup'
import { renderPlay } from './play'
import { browserLockEnv, setOpenElsewhere } from './setLock'
import { activeSetOwner, hasStoppedSet } from './stoppedSet'
import type { PairedStore } from './sync'

/** The local schedule clock: play hours and bedtime change on their own (K9.3). */
const SCHEDULE_TICK_MS = 30_000
const BOOT_TIMEOUT_MS = 12_000
/** Jar news waits for the screen to settle (and for the focus move) before it slides up. */
const JAR_NEWS_DELAY_MS = 400

/** A visible, recoverable error state (never a blank screen or a silent failure). */
function errorScreen(app: App, retry: () => void): Cleanup {
  const view = html(`
    <main class="page kid-page kid-page--narrow kid-center fade-in">
      <div class="kid-center__brand">${jarGlyph(0, 48)}</div>
      <h1 class="k-title" tabindex="-1">That didn’t open</h1>
      <p class="k-body ink-2">Check the internet and try again.</p>
      <div class="btn-stack">
        ${button({ label: 'Try again', variant: 'primary', size: 'L', block: true, attrs: { 'data-retry': '' } })}
        ${button({ label: 'Go to Learn', variant: 'gray', size: 'L', block: true, attrs: { 'data-home': '' } })}
      </div>
    </main>`)
  app.root.replaceChildren(view)
  const onClick = (e: Event) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-retry]')) retry()
    else if (t.closest('[data-home]')) goLearn(app)
  }
  view.addEventListener('click', onClick)
  find<HTMLElement>(view, 'h1').focus({ preventScroll: true })
  return () => view.removeEventListener('click', onClick)
}

/** Mount a screen whose code loads on first use (practice, the player and the games stay out of the first load). */
function lazy(load: () => Promise<(app: App) => Cleanup>, app: App, where: string): Cleanup {
  let stop: Cleanup = () => undefined
  let cancelled = false
  void load().then(
    (renderer) => {
      if (cancelled) return
      try {
        stop = renderer(app)
      } catch (err) {
        report(`render:${where}`, err)
        stop = errorScreen(app, () => app.go(app.current()))
      }
    },
    (err: unknown) => {
      if (cancelled) return
      report(`load:${where}`, err)
      stop = errorScreen(app, () => app.go(app.current()))
    },
  )
  return () => {
    cancelled = true
    stop()
  }
}

function render(app: App, view: View): Cleanup {
  switch (view.name) {
    case 'pin':
      return renderPinSetup(app)
    case 'learn':
      return renderHome(app)
    case 'play':
      return renderPlay(app)
    case 'practice':
      return lazy(() => import('./practice').then((m) => (a: App) => m.renderPractice(a, view.source)), app, 'practice')
    case 'player':
      return lazy(() => import('./player').then((m) => (a: App) => m.renderPlayer(a, view.video)), app, 'player')
    case 'game':
      return view.game === 'pairs'
        ? lazy(() => import('./pairs').then((m) => m.renderPairs), app, 'pairs')
        : lazy(() => import('./toggle').then((m) => m.renderToggle), app, 'toggle')
    case 'bedtime':
      return renderBedtime(app)
  }
}

function safeRender(app: App, view: View): Cleanup {
  try {
    return render(app, view)
  } catch (err) {
    report(`render:${view.name}`, err)
    return errorScreen(app, () => app.go(view))
  }
}

function createDeviceAccess(): DeviceAccess {
  return {
    get: () => loadDevice(window.localStorage) ?? DEFAULT_DEVICE,
    set(change) {
      const next = change(loadDevice(window.localStorage) ?? DEFAULT_DEVICE)
      if (!saveDevice(window.localStorage, next)) showToast('This browser isn’t saving settings.')
      return next
    },
  }
}

/** Live signature: re-render a tab only when something it shows changed. */
const signature = (app: App): string => {
  const m = app.store.model()
  // K–1 copy says "Play opens in 40 minutes": refresh it as the minutes pass.
  const tick = m.settings.difficulty === 1 && m.playState.until ? Math.floor(Date.now() / 300_000) : 0
  return JSON.stringify({ m, online: app.online(), tick })
}

/** Calls `fn` whenever the last open sheet leaves the page (so a screen held back by a sheet catches up). */
function onSheetsClosed(fn: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => undefined
  const observer = new MutationObserver((records) => {
    const removed = records.some((r) => [...r.removedNodes].some((n) => n instanceof HTMLElement && n.classList.contains('sheet-layer')))
    if (removed && !document.querySelector('.sheet-layer')) fn()
  })
  observer.observe(document.body, { childList: true })
  return () => observer.disconnect()
}

function createApp(root: HTMLElement, store: PairedStore, demo: KidDemo | null): App {
  const device = createDeviceAccess()
  let cleanup: Cleanup = () => undefined
  let current: View = { name: 'learn' }
  let lastSig = ''
  const hasPin = () => demo !== null || Boolean(device.get().pinHash)

  const app: App = {
    root,
    store,
    device,
    demo,
    current: () => current,
    online: () => navigator.onLine && store.status().online !== false,
    go(requested) {
      cleanup()
      const m = store.model()
      current = gate(requested, hasPin(), m.playState.block, m.playState.canPlay)
      lastSig = signature(app)
      document.documentElement.dataset.band = String(m.settings.difficulty)
      cleanup = safeRender(app, current)
      if (current.name === 'learn') window.setTimeout(applyUpdateIfIdle, 0)
      if (current.name === 'learn' || current.name === 'play') window.setTimeout(() => showJarNews(app), JAR_NEWS_DELAY_MS)
      window.scrollTo(0, 0)
      requestAnimationFrame(() => (root.querySelector<HTMLElement>('h1[tabindex="-1"]') ?? null)?.focus({ preventScroll: true }))
    },
    dispose() {
      cleanup()
      window.clearInterval(clock)
      window.removeEventListener('online', onNetwork)
      window.removeEventListener('offline', onNetwork)
      stopSheetWatch()
      store.stop()
    },
    async unlink() {
      // Send unsent minutes and sets first (unlinking needs the network anyway).
      await Promise.race([store.flush().then(() => store.refresh()), new Promise((resolve) => window.setTimeout(resolve, 4000))]).catch((err: unknown) => report('unlink-flush', err))
      app.dispose()
      clearCache(window.localStorage)
      window.localStorage.removeItem(DEVICE_KEY)
      const res = await rpc<unknown>('unpair_self')
      try {
        await supabase()?.auth.signOut({ scope: 'local' })
      } catch (err) {
        report('unlink', err)
      }
      boot(res.ok || res.code === 'not_paired' ? '' : 'This device was unlinked here, but the server didn’t hear it. A grown-up can remove it in their app.')
    },
  }

  /** Re-render live views in place when data, the network or the schedule changed. */
  const rerender = () => {
    const next = gate(current, hasPin(), store.model().playState.block, store.model().playState.canPlay)
    if (next.name !== current.name && (isLiveView(current) || next.name === 'bedtime')) return app.go(next)
    // A sheet holds the screen still; onSheetsClosed catches up the moment it closes (engineering critique 5).
    // The jar chip and the Play tab's minutes still follow along behind it (child critique N14).
    if (isLiveView(current) && document.querySelector('.sheet-layer')) return patchJarBehindSheet(app)
    if (!isLiveView(current)) return
    showJarNews(app)
    const sig = signature(app)
    if (sig === lastSig) return
    const scroll = window.scrollY
    app.go(current)
    window.scrollTo(0, scroll)
  }
  const onNetwork = () => rerender()
  store.onChange(rerender)
  const stopSheetWatch = onSheetsClosed(rerender)
  const clock = window.setInterval(rerender, SCHEDULE_TICK_MS)
  window.addEventListener('online', onNetwork)
  window.addEventListener('offline', onNetwork)
  return app
}

function statusScreen(root: HTMLElement, title: string, line: string, actions = ''): HTMLElement {
  const view = html(`
    <main class="page kid-page kid-page--narrow kid-center fade-in" aria-busy="${actions ? 'false' : 'true'}">
      <div class="kid-center__brand">${jarGlyph(actions ? 0.56 : 0, 48)}</div>
      <h1 class="k-title" tabindex="-1">${title}</h1>
      <p class="k-body ink-2">${line}</p>
      ${actions ? `<div class="btn-stack">${actions}</div>` : ''}
    </main>`)
  root.replaceChildren(view)
  return view
}

/** The server no longer knows this device (or its session is gone): forget everything and ask for a new link. */
function forgetPairing(app: App | null, store: PairedStore, notice: string): void {
  if (app) app.dispose()
  else store.stop()
  clearCache(window.localStorage)
  window.localStorage.removeItem(DEVICE_KEY)
  void supabase()
    ?.auth.signOut({ scope: 'local' })
    .catch((err: unknown) => report('sign-out', err))
  boot(notice)
}

/** A set that was still open when the app closed counts as left (no free re-roll by reloading). */
function settleStoppedSet(childId: string, band: 1 | 2 | 3): void {
  if (!hasStoppedSet(window.localStorage, childId)) return
  // A set still running in another tab is live, not stopped: never carry its questions over (child critique N1).
  const owner = activeSetOwner(window.localStorage, childId) ?? undefined
  void (owner ? setOpenElsewhere(browserLockEnv(), childId, owner) : Promise.resolve(false))
    .then((live) => (live ? null : import('./practiceMemoryBridge')))
    .then((m) => {
      if (!m) return
      if (m.settleStoppedSet(window.localStorage, childId, band, Date.now())) showToast('Your last set stopped. Start again any time.')
    })
    .catch((err: unknown) => report('stopped-set', err))
}

/**
 * A pairing made by an older build has no user id: remember the session's user after the first good sync
 * (a sync that worked proves the session is the paired one).
 */
function rememberPairedUser(childId: string): void {
  const device = loadDevice(window.localStorage)
  if (!device || device.mode !== 'paired' || device.childId !== childId || device.userId) return
  void currentUserId()
    .then((userId) => {
      const now = loadDevice(window.localStorage)
      if (userId && now && now.mode === 'paired' && now.childId === childId && !now.userId) saveDevice(window.localStorage, { ...now, userId })
    })
    .catch((err: unknown) => report('remember-user', err))
}

function bootPaired(root: HTMLElement, childId: string, userId: string | null, demo: KidDemo | null): void {
  let app: App | null = null
  let gone = false
  const leave = (notice: string) => {
    if (gone) return
    gone = true
    forgetPairing(app, store, notice)
  }
  const store: PairedStore = startPairedStore(childId, {
    userId: demo ? null : userId,
    onUnpaired: () => leave(UNLINKED_NOTICE),
    onRelink: () => leave(RELINK_NOTICE),
    onSynced: demo ? undefined : () => rememberPairedUser(childId),
  })
  const launch = () => {
    if (gone) return
    app = createApp(root, store, demo)
    goLearn(app)
    settleStoppedSet(childId, store.model().settings.difficulty)
    // Warm the practice code so it is cached for offline sets (the service worker keeps it).
    window.setTimeout(() => void import('./practice').catch((err: unknown) => report('warm', err)), 1500)
  }
  if (store.hasData()) {
    launch()
    store.refresh().catch((err: unknown) => report('refresh', err))
    return
  }
  const relink = () => {
    store.stop()
    window.localStorage.removeItem(DEVICE_KEY)
    boot()
  }
  const tryBoot = () => {
    statusScreen(root, 'Getting things ready', 'One moment.')
    const pending = store.refresh()
    void pending.then(() => {
      if (!app && store.hasData()) launch()
    })
    const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, BOOT_TIMEOUT_MS))
    void Promise.race([pending, timeout]).then(() => {
      if (app || gone || store.hasData()) return
      const view = statusScreen(
        root,
        'Couldn’t reach the server',
        'Check the Wi-Fi and try again.',
        button({ label: 'Try again', variant: 'primary', size: 'L', block: true, attrs: { 'data-retry': '' } }) +
          button({ label: 'Link to a different family', variant: 'gray', size: 'L', block: true, attrs: { 'data-relink': '' } }),
      )
      find(view, '[data-retry]').addEventListener('click', tryBoot)
      find(view, '[data-relink]').addEventListener('click', relink)
    })
  }
  tryBoot()
}

let stopLink: () => void = () => undefined

/** Only an explicit `?demo=1` links this browser to a sample child; otherwise the link screen offers it (parent critique B1). */
const demoAsked = (): boolean => {
  try {
    return new URLSearchParams(window.location.search).get('demo') === '1'
  } catch {
    return false
  }
}

function boot(notice = ''): void {
  stopLink()
  const root = find(document, '#app')
  const demo = kidDemo()
  let device = loadDevice(window.localStorage)
  if (demo?.childId && demoAsked() && (!device || device.mode !== 'paired')) {
    device = saveDevice(window.localStorage, { ...DEFAULT_DEVICE, ...device, mode: 'paired', childId: demo.childId }) ? loadDevice(window.localStorage) : device
  }
  const mode = resolveStartMode(isConfigured() && supabase() !== null, device)
  if (mode === 'unavailable') {
    statusScreen(root, 'Minute Jar isn’t set up yet', 'This copy of the app has no server to link to.')
    return
  }
  if (mode === 'paired' && device?.childId) return bootPaired(root, device.childId, device.userId, demo)
  const link = () => {
    stopLink = renderLink(
      root,
      {
        onPaired(childId, userId) {
          saveDevice(window.localStorage, { ...DEFAULT_DEVICE, mode: 'paired', childId, userId })
          boot()
        },
      },
      demo,
      notice,
    )
  }
  if (!demo && shouldInstallFirst()) renderInstall(root, link)
  else link()
}

type SwHandle = { readonly updateReady: boolean; applyUpdate(): void }

/**
 * A new build (public/sw-register.js, see loadServiceWorker) is applied at the next quiet moment:
 * the Learn tab with no sheet open, never mid-set, mid-video or mid-game (engineering critique 9).
 */
function applyUpdateIfIdle(): void {
  const sw = (window as Window & { minuteJarSw?: SwHandle }).minuteJarSw
  if (!sw?.updateReady || document.querySelector('.sheet-layer') || !document.querySelector('[data-view="learn"]')) return
  sw.applyUpdate()
}
window.addEventListener('mj:sw-update', () => applyUpdateIfIdle())

/**
 * public/sw-register.js is loaded in production builds only: under the Vite dev server the dev worker
 * removes itself and reloads the page, which would break mid-set and in the e2e runs.
 */
function loadServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const script = document.createElement('script')
  script.src = new URL('../sw-register.js', window.location.href).href
  script.defer = true
  script.onerror = () => report('sw', 'sw-register.js did not load')
  document.head.append(script)
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') applyUpdateIfIdle()
})

/** supabase-js or the demo loads lazily (engineering critique 3): wait for it before mounting anything. */
async function start(): Promise<void> {
  const root = find(document, '#app')
  statusScreen(root, 'Getting things ready', 'One moment.')
  try {
    await initBackend()
  } catch (err) {
    report('init-backend', err)
    const view = statusScreen(
      root,
      'Couldn’t reach the server',
      'Check the Wi-Fi and try again.',
      button({ label: 'Try again', variant: 'primary', size: 'L', block: true, attrs: { 'data-retry': '' } }),
    )
    find(view, '[data-retry]').addEventListener('click', () => void start())
    return
  }
  boot()
}

installErrorHooks()
initUi('kid')
sound.installUnlock()
loadServiceWorker()
void start()
