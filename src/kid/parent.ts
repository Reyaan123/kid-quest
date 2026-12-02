/** PIN gate for the on-device Parent controls; what opens depends on the mode. */
import { icon } from '../shared/art'
import { find, html } from '../shared/dom'
import { lockBadge } from './kidArt'
import { goHome, type App, type Cleanup } from './app'
import { renderPairedPanel } from './parentPaired'
import { renderPanel } from './parentPanel'
import { createPinPad } from './pinPad'
import { PIN_ERROR_MESSAGE, checkPin, lockMessage, lockRemainingMs } from './pinLock'

function currentPinHash(app: App): string | null {
  return app.mode === 'paired' ? app.device.get().pinHash : (app.local?.state().pinHash ?? null)
}

export function renderParent(app: App): Cleanup {
  const view = html(`
    <main class="center-screen">
      <section class="welcome-card card pop-in">
        <button class="icon-btn corner" data-back aria-label="Back to practice">${icon('close', 20)}</button>
        <div class="gate-avatar">${lockBadge(64)}</div>
      </section>
    </main>`)
  const card = find(view, '.welcome-card')
  find(view, '[data-back]').addEventListener('click', () => goHome(app))
  let unlockTimer = 0

  const lockPad = (waitMs: number) => {
    pad.setDisabled(true)
    pad.reset(lockMessage(waitMs), true)
    window.clearTimeout(unlockTimer)
    unlockTimer = window.setTimeout(() => {
      pad.setDisabled(false)
      pad.reset()
    }, waitMs)
  }

  const pad = createPinPad('Parent PIN', (pin) => {
    void checkPin(window.localStorage, pin, currentPinHash(app)).then((result) => {
      if (result === 'ok') return app.mode === 'paired' ? renderPairedPanel(app) : renderPanel(app)
      if (result === 'locked') return lockPad(Math.max(1000, lockRemainingMs(window.localStorage)))
      pad.reset(result === 'error' ? PIN_ERROR_MESSAGE : 'That’s not the PIN.', true)
    })
  })
  card.append(pad.element)
  const waiting = lockRemainingMs(window.localStorage)
  if (waiting > 0) lockPad(waiting)
  app.root.replaceChildren(view)
  pad.element.focus()
  return () => window.clearTimeout(unlockTimer)
}
