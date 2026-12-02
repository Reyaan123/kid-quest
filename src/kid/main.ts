import '../shared/theme.css'
import './style.css'
import { isConfigured, rpc, supabase } from '../shared/backend'
import { icon } from '../shared/art'
import { find, html, toast } from '../shared/dom'
import { goHome, type App, type Cleanup, type View } from './app'
import { clearCache } from './cache'
import { DEFAULT_DEVICE, DEVICE_KEY, loadDevice, resolveStartMode, saveDevice, type DeviceConfig } from './device'
import { renderGame } from './games'
import { renderHome } from './home'
import { renderLink } from './link'
import { createLocalStore } from './localStore'
import type { KidStore } from './model'
import { startPairedStore } from './pairedRuntime'
import { renderParent } from './parent'
import { renderLessons, renderPlay } from './play'
import { renderQuest } from './quest'
import { renderDevicePin, renderSetup } from './setup'
import type { PairedStore } from './sync'
import { renderPlayer, renderVideoList } from './videos'

function render(app: App, view: View): Cleanup {
  switch (view.name) {
    case 'setup':
      return renderSetup(app)
    case 'devicePin':
      return renderDevicePin(app)
    case 'tab':
      return view.tab === 'home' ? renderHome(app) : view.tab === 'play' ? renderPlay(app) : renderLessons(app)
    case 'quest':
      return renderQuest(app, view.source)
    case 'videos':
      return renderVideoList(app)
    case 'player':
      return renderPlayer(app, view.video)
    case 'game':
      return renderGame(app, view.game)
    case 'parent':
      return renderParent(app)
  }
}

const isFunView = (view: View): boolean => view.name === 'videos' || view.name === 'player' || view.name === 'game'

function createDeviceAccess(): App['device'] {
  return {
    get: () => loadDevice(window.localStorage) ?? DEFAULT_DEVICE,
    set(change) {
      const next = change(loadDevice(window.localStorage) ?? DEFAULT_DEVICE)
      if (!saveDevice(window.localStorage, next)) toast('This browser isn’t saving settings (private mode?).', 'warn')
      return next
    },
  }
}

interface Parts {
  readonly root: HTMLElement
  readonly store: KidStore
  readonly local: App['local']
  readonly paired: PairedStore | null
  readonly device: App['device']
}

function createApp(parts: Parts): App {
  const mode = parts.paired ? 'paired' : 'standalone'
  let cleanup: Cleanup = () => undefined
  let current: View = { name: 'tab', tab: 'home' }

  const needsPin = (): boolean => (parts.paired ? !parts.device.get().pinHash : !parts.local?.state().pinHash)

  const app: App = {
    ...parts,
    mode,
    go(requested) {
      cleanup()
      let view = requested
      if (needsPin() && view.name !== 'setup' && view.name !== 'devicePin') view = { name: mode === 'paired' ? 'devicePin' : 'setup' }
      if (isFunView(view)) {
        const model = parts.store.model()
        if (model.locked || model.balanceSeconds <= 0) view = { name: 'tab', tab: 'play' }
      }
      current = view
      cleanup = render(app, view)
      window.scrollTo(0, 0)
    },
    dispose() {
      cleanup()
      parts.store.stop()
    },
    async unlink() {
      app.dispose()
      clearCache(window.localStorage)
      window.localStorage.removeItem(DEVICE_KEY)
      const told = await tellServerUnpaired()
      boot(told ? '' : 'This device was unlinked here, but the server could not be told. A grown-up can remove it in the Grown-ups app.')
    },
  }

  // Re-draw a main tab when fresh data arrives, without jumping the scroll position.
  let lastSignature = JSON.stringify(parts.store.model())
  parts.store.onChange(() => {
    const signature = JSON.stringify(parts.store.model())
    if (signature === lastSignature || current.name !== 'tab') return
    lastSignature = signature
    const scroll = window.scrollY
    app.go(current)
    window.scrollTo(0, scroll)
  })
  return app
}

function statusScreen(root: HTMLElement, title: string, message: string, actions: string): HTMLElement {
  const view = html(`
    <main class="center-screen">
      <section class="welcome-card card pop-in center">
        <div class="welcome-art"><span class="brand-mark">${icon('spark', 36)}</span></div>
        <h1>${title}</h1>
        <p class="muted" data-msg>${message}</p>
        ${actions}
      </section>
    </main>`)
  root.replaceChildren(view)
  return view
}

function bootStandalone(root: HTMLElement): void {
  const device = createDeviceAccess()
  const local = createLocalStore({
    storage: window.localStorage,
    avatar: () => device.get().avatar,
    onSaveFailed: () => toast('This browser isn’t saving progress (private mode?).', 'warn'),
  })
  if (local.recovered) toast('Saved progress couldn’t be read, so we started fresh.', 'warn')
  goHome(createApp({ root, store: local, local, paired: null, device }))
}

/** Tell the server this device is gone; never blocks leaving the app. Returns false if it could not. */
async function tellServerUnpaired(): Promise<boolean> {
  const res = await rpc<unknown>('unpair_self')
  const told = res.ok || res.code === 'not_paired'
  try {
    await supabase()?.auth.signOut({ scope: 'local' })
  } catch {
    /* the pairing is already forgotten on this device */
  }
  return told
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

const BOOT_TIMEOUT_MS = 12_000
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

function waitingScreen(root: HTMLElement): HTMLElement {
  return statusScreen(root, 'Getting your quests ready', 'One moment...', '')
}

function failureScreen(root: HTMLElement, onRetry: () => void, onRelink: () => void): void {
  const view = statusScreen(
    root,
    'Getting your quests ready',
    'We couldn’t reach the server. Check the internet connection and try again.',
    '<div class="stack"><button class="btn btn--primary" data-retry>Try again</button><button class="link-btn" data-relink>Link to a different parent</button></div>',
  )
  find(view, '[data-retry]').addEventListener('click', onRetry)
  find(view, '[data-relink]').addEventListener('click', onRelink)
}

function bootPaired(root: HTMLElement, childId: string): void {
  const device = createDeviceAccess()
  let app: App | null = null
  const paired: PairedStore = startPairedStore(childId, () => forgetPairing(app, paired, 'This device was unlinked by a parent. Ask them for a new code.'))
  const launch = () => {
    app = createApp({ root, store: paired, local: null, paired, device })
    goHome(app)
  }
  if (paired.hasData()) {
    launch()
    paired.refresh().catch(() => undefined)
    return
  }
  // First boot: no cache yet. Retrying reuses this one store instead of starting another.
  const relink = () => {
    paired.stop()
    window.localStorage.removeItem(DEVICE_KEY)
    boot()
  }
  const attempt = () => {
    waitingScreen(root)
    const pending = paired.refresh()
    void pending.then(() => {
      if (!app && paired.hasData()) launch()
    })
    void Promise.race([pending, wait(BOOT_TIMEOUT_MS)]).then(() => {
      if (!app && !paired.hasData()) failureScreen(root, attempt, relink)
    })
  }
  attempt()
}

function boot(notice = ''): void {
  const root = find(document, '#app')
  const device: DeviceConfig | null = loadDevice(window.localStorage)
  const mode = resolveStartMode(isConfigured(), device)
  if (mode === 'link') {
    renderLink(
      root,
      {
        onPaired(childId) {
          saveDevice(window.localStorage, { ...DEFAULT_DEVICE, mode: 'paired', childId })
          boot()
        },
      },
      notice,
    )
    return
  }
  if (mode === 'paired' && device?.childId) bootPaired(root, device.childId)
  else bootStandalone(root)
}

function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('../sw.js').catch(() => toast('Offline mode is not available.', 'warn'))
  })
}

boot()
registerServiceWorker()
