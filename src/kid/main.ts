/** Child app entry: boot, the router and its gates, live re-rendering, the local schedule clock. */
import '../shared/theme.css'
import './css/kid.css'
import { isConfigured, rpc, supabase } from '../shared/backend'
import { find, html } from '../shared/dom'
import { sound } from '../shared/sound'
import { button, initUi, jarGlyph, showToast } from '../shared/ui'
import { gate, goLearn, isLiveView, type App, type Cleanup, type DeviceAccess, type View } from './app'
import { renderBedtime } from './bedtime'
import { clearCache } from './cache'
import { kidDemo, type KidDemo } from './demo'
import { DEFAULT_DEVICE, DEVICE_KEY, loadDevice, resolveStartMode, saveDevice } from './device'
import { renderHome } from './home'
import { renderLink, renderInstall, shouldInstallFirst } from './link'
import { renderPairs } from './pairs'
import { startPairedStore } from './pairedRuntime'
import { renderPinSetup } from './pinSetup'
import { renderPlay } from './play'
import type { PairedStore } from './sync'
import { renderToggle } from './toggle'

/** The local schedule clock: play hours and bedtime change on their own (K9.3). */
const SCHEDULE_TICK_MS = 30_000
const BOOT_TIMEOUT_MS = 12_000

/** Mount a screen whose code loads on first use (the player and the question banks stay out of the first load). */
function lazy(load: () => Promise<(app: App) => Cleanup>, app: App): Cleanup {
  let stop: Cleanup = () => undefined
  let cancelled = false
  void load().then(
    (renderer) => {
      if (!cancelled) stop = renderer(app)
    },
    () => {
      if (!cancelled) showToast('Couldn’t open that. Check the internet and try again.')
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
      return lazy(() => import('./practice').then((m) => (a: App) => m.renderPractice(a, view.source)), app)
    case 'player':
      return lazy(() => import('./player').then((m) => (a: App) => m.renderPlayer(a, view.video)), app)
    case 'game':
      return view.game === 'pairs' ? renderPairs(app) : renderToggle(app)
    case 'bedtime':
      return renderBedtime(app)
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
const signature = (app: App): string => JSON.stringify({ m: app.store.model(), online: app.online() })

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
      cleanup = render(app, current)
      window.scrollTo(0, 0)
      requestAnimationFrame(() => (root.querySelector<HTMLElement>('h1[tabindex="-1"]') ?? null)?.focus({ preventScroll: true }))
    },
    dispose() {
      cleanup()
      window.clearInterval(clock)
      window.removeEventListener('online', onNetwork)
      window.removeEventListener('offline', onNetwork)
      store.stop()
    },
    async unlink() {
      app.dispose()
      clearCache(window.localStorage)
      window.localStorage.removeItem(DEVICE_KEY)
      const res = await rpc<unknown>('unpair_self')
      try {
        await supabase()?.auth.signOut({ scope: 'local' })
      } catch {
        /* already forgotten here */
      }
      boot(res.ok || res.code === 'not_paired' ? '' : 'This device was unlinked here, but the server didn’t hear it. A grown-up can remove it in their app.')
    },
  }

  /** Re-render live views in place when data, the network or the schedule changed. */
  const rerender = () => {
    const next = gate(current, hasPin(), store.model().playState.block, store.model().playState.canPlay)
    if (next.name !== current.name && (isLiveView(current) || next.name === 'bedtime')) return app.go(next)
    if (!isLiveView(current) || document.querySelector('.sheet-layer')) return
    const sig = signature(app)
    if (sig === lastSig) return
    const scroll = window.scrollY
    app.go(current)
    window.scrollTo(0, scroll)
  }
  const onNetwork = () => rerender()
  store.onChange(rerender)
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

/** The server no longer knows this device: forget everything and ask for a new link. */
function forgetPairing(app: App | null, store: PairedStore, notice: string): void {
  if (app) app.dispose()
  else store.stop()
  clearCache(window.localStorage)
  window.localStorage.removeItem(DEVICE_KEY)
  void supabase()
    ?.auth.signOut({ scope: 'local' })
    .catch(() => undefined)
  boot(notice)
}

function bootPaired(root: HTMLElement, childId: string, demo: KidDemo | null): void {
  let app: App | null = null
  const store: PairedStore = startPairedStore(childId, () => forgetPairing(app, store, 'This device was unlinked. Ask your grown-up for a new code.'))
  const launch = () => {
    app = createApp(root, store, demo)
    goLearn(app)
    // Warm the practice code so it is cached for offline sets (the service worker keeps it).
    window.setTimeout(() => void import('./practice').catch(() => undefined), 1500)
  }
  if (store.hasData()) {
    launch()
    store.refresh().catch(() => undefined)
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
      if (app || store.hasData()) return
      const view = statusScreen(
        root,
        'Couldn’t reach the server',
        'Check the Wi-Fi and try again.',
        button({ label: 'Try again', variant: 'primary', size: 'L', block: true, attrs: { 'data-retry': '' } }) +
          button({ label: 'Link to a different family', variant: 'quiet', attrs: { 'data-relink': '' } }),
      )
      find(view, '[data-retry]').addEventListener('click', tryBoot)
      find(view, '[data-relink]').addEventListener('click', relink)
    })
  }
  tryBoot()
}

let stopLink: () => void = () => undefined

function boot(notice = ''): void {
  stopLink()
  const root = find(document, '#app')
  const demo = kidDemo()
  let device = loadDevice(window.localStorage)
  // The demo's kid session starts linked to a sample child: adopt it.
  if (demo?.childId && (!device || device.mode !== 'paired')) {
    device = saveDevice(window.localStorage, { ...DEFAULT_DEVICE, ...device, mode: 'paired', childId: demo.childId }) ? loadDevice(window.localStorage) : device
  }
  const mode = resolveStartMode(isConfigured() && supabase() !== null, device)
  if (mode === 'unavailable') {
    statusScreen(root, 'Minute Jar isn’t set up yet', 'This copy of the app has no server to link to.')
    return
  }
  if (mode === 'paired' && device?.childId) return bootPaired(root, device.childId, demo)
  const link = () => {
    stopLink = renderLink(
      root,
      {
        onPaired(childId) {
          saveDevice(window.localStorage, { ...DEFAULT_DEVICE, mode: 'paired', childId })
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

function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('../sw.js').catch(() => undefined)
  })
}

initUi('kid')
sound.installUnlock()
boot()
registerServiceWorker()
