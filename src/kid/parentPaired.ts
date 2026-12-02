/** Paired mode Parent controls: device status, unlink, and the lockdown guide only. */
import { formatClock } from '../logic/rewards'
import { icon } from '../shared/art'
import { esc, find, html, toast } from '../shared/dom'
import { goHome, type App } from './app'
import { LOCKDOWN_GUIDE } from './lockdownGuide'
import { createPinPad } from './pinPad'
import { PIN_ERROR_MESSAGE, checkPin, lockMessage, lockRemainingMs } from './pinLock'

function agoLabel(at: number | null, now: number): string {
  if (!at) return 'Not yet'
  const minutes = Math.floor((now - at) / 60_000)
  if (minutes < 1) return 'Just now'
  return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`
}

export function renderPairedPanel(app: App): void {
  const model = app.store.model()
  const status = app.paired?.status()
  const online = status?.online
  const connection = online === null || online === undefined ? 'Checking...' : online ? 'Connected' : 'Offline (using saved data)'
  const view = html(`
    <main class="shell shell--plain">
      <header class="topbar">
        <h1>Parent controls</h1>
        <button class="btn btn--primary btn--sm" data-lock>${icon('lock', 16)}Back to practice</button>
      </header>
      <div class="stack">
        <section class="card stack">
          <h2>Device status</h2>
          <div class="list list--plain">
            <div class="list-item"><span class="grow"><span class="title">Linked to</span></span><span>${esc(model.name || 'your student')}</span></div>
            <div class="list-item"><span class="grow"><span class="title">Connection</span></span><span>${connection}</span></div>
            <div class="list-item"><span class="grow"><span class="title">Last synced</span></span><span>${agoLabel(status?.lastSyncAt ?? null, Date.now())}</span></div>
            <div class="list-item"><span class="grow"><span class="title">Play time left</span></span><span>${formatClock(model.balanceSeconds)}</span></div>
            <div class="list-item"><span class="grow"><span class="title">Quests waiting to sync</span></span><span>${model.pendingQuests}</span></div>
          </div>
          <p class="muted small">Quest rules, videos, lessons and play time are all controlled from the Parent app.</p>
          <div class="row"><button class="btn btn--danger" data-unlink>Unlink this device</button></div>
        </section>
        <section class="card guide">${LOCKDOWN_GUIDE}</section>
      </div>
    </main>`)
  find(view, '[data-lock]').addEventListener('click', () => goHome(app))
  find(view, '[data-unlink]').addEventListener('click', () => confirmUnlink(app, view))
  app.root.replaceChildren(view)
}

/** Unlinking asks for the device PIN again, even though the area is already open. */
function confirmUnlink(app: App, view: HTMLElement): void {
  const overlay = html(`
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Unlink this device">
      <div class="sheet pop-in">
        <button class="icon-btn close" data-close aria-label="Cancel">${icon('close', 20)}</button>
        <p class="muted center">Unlinking removes the saved data from this device. Type the device PIN to continue.</p>
      </div>
    </div>`)
  const pad = createPinPad('Device PIN', (pin) => {
    void checkPin(window.localStorage, pin, app.device.get().pinHash).then((result) => {
      if (result === 'locked') return pad.reset(lockMessage(Math.max(1000, lockRemainingMs(window.localStorage))), true)
      if (result === 'error') return pad.reset(PIN_ERROR_MESSAGE, true)
      if (result === 'wrong') return pad.reset('That’s not the PIN.', true)
      toast('Device unlinked.', 'good')
      void app.unlink()
    })
  })
  find(overlay, '.sheet').append(pad.element)
  find(overlay, '[data-close]').addEventListener('click', () => overlay.remove())
  view.append(overlay)
  pad.element.focus()
}
