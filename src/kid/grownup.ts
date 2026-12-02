/**
 * Grown-up access (K2.3): press and hold 1.5 s, then the PIN, then the "This device" sheet
 * (linked to, sounds, how to lock this device, unlink). In demo mode no PIN is asked.
 */
import { esc, html } from '../shared/dom'
import { ChevronDown, icon, Settings } from '../shared/icons'
import { sound } from '../shared/sound'
import { bindSwitch, button, confirmSheet, openSheet, progressRing, showToast, switchRow, type SheetController } from '../shared/ui'
import type { App } from './app'
import { capitalize } from './copy'
import { LOCKDOWN_GUIDE } from './lockdownGuide'
import { PIN_ERROR_MESSAGE, checkPin, lockRemainingMs } from './pinLock'
import { createPinPad } from './pinPad'

export const HOLD_MS = 1500
const APP_VERSION = '2.0'

/** The hold-to-open control (Settings icon in a 56 px ring). */
export function grownupButton(): string {
  const inner = `<button type="button" class="icon-btn kid-hold" data-grownup aria-label="Grown-up settings, press and hold">${icon(Settings, { size: 24 })}</button>`
  return `<span class="kid-hold-wrap">${progressRing(inner, 56)}</span>`
}

/** Wire every [data-grownup] under root. Keyboard: holding Enter or Space works too. */
export function bindGrownup(root: HTMLElement, app: App): () => void {
  const btn = root.querySelector<HTMLElement>('[data-grownup]')
  const ring = btn?.closest<HTMLElement>('.ring')
  if (!btn || !ring) return () => undefined
  let start = 0
  let frame = 0
  const set = (p: number) => {
    ring.style.setProperty('--progress', String(p))
    ring.classList.toggle('is-holding', p > 0)
  }
  const stop = () => {
    cancelAnimationFrame(frame)
    start = 0
    set(0)
  }
  const tick = (now: number) => {
    if (!start) return
    const p = Math.min(1, (now - start) / HOLD_MS)
    set(p)
    if (p >= 1) {
      stop()
      openGrownup(app)
      return
    }
    frame = requestAnimationFrame(tick)
  }
  const begin = (e: Event) => {
    if (start) return
    e.preventDefault()
    start = performance.now()
    frame = requestAnimationFrame(tick)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) begin(e)
  }
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') stop()
  }
  const onClick = () => {
    if (!start) showToast('Press and hold for grown-up settings.')
  }
  const ends = ['pointerup', 'pointerleave', 'pointercancel']
  btn.addEventListener('pointerdown', begin)
  for (const t of ends) btn.addEventListener(t, stop)
  btn.addEventListener('keydown', onKeyDown)
  btn.addEventListener('keyup', onKeyUp)
  btn.addEventListener('click', onClick)
  btn.addEventListener('contextmenu', (e) => e.preventDefault())
  return () => {
    stop()
    btn.removeEventListener('pointerdown', begin)
    for (const t of ends) btn.removeEventListener(t, stop)
    btn.removeEventListener('keydown', onKeyDown)
    btn.removeEventListener('keyup', onKeyUp)
    btn.removeEventListener('click', onClick)
  }
}

function openGrownup(app: App): void {
  if (app.demo) {
    showDeviceSheet(app, null, 'Demo: no PIN needed.')
    return
  }
  let lockTimer = 0
  const pad = createPinPad({
    title: 'Grown-up PIN',
    level: 2,
    onComplete(pin) {
      void checkPin(window.localStorage, pin, app.device.get().pinHash).then((result) => {
        if (result === 'ok') {
          pad.destroy()
          showDeviceSheet(app, sheet, '')
        } else if (result === 'error') pad.reset(PIN_ERROR_MESSAGE, true)
        else if (result === 'locked') startLockout()
        else pad.reset('Wrong PIN.', true)
      })
    },
  })
  const startLockout = () => {
    pad.setDisabled(true)
    const update = () => {
      const left = lockRemainingMs(window.localStorage)
      if (left <= 0) {
        window.clearInterval(lockTimer)
        pad.setDisabled(false)
        pad.reset('')
        return
      }
      pad.reset(`Too many tries. Wait ${Math.ceil(left / 1000)} seconds.`, false)
    }
    window.clearInterval(lockTimer)
    lockTimer = window.setInterval(update, 1000)
    pad.reset('', true)
    update()
  }
  const sheet = openSheet({
    title: 'Grown-ups only',
    body: '',
    onClose: () => {
      window.clearInterval(lockTimer)
      pad.destroy()
    },
  })
  sheet.body.append(pad.element)
  if (lockRemainingMs(window.localStorage) > 0) startLockout()
}

/** Demo only: switch the sample device to another child (PRODUCT 9). */
function demoSwitch(app: App): string {
  const others = app.demo?.children.filter((c) => c.id !== app.store.model().childId) ?? []
  return others
    .map((c) => button({ label: `Switch to ${c.nickname}`, variant: 'secondary', size: 'L', block: true, attrs: { 'data-demo-child': c.id } }))
    .join('')
}

function deviceBody(app: App, note: string): string {
  const m = app.store.model()
  const online = app.online()
  const family = m.parentName === 'your grown-up' ? 'your family' : `${m.parentName}’s family`
  return `
    ${note ? `<p class="sheet__line">${esc(note)}</p>` : ''}
    <div class="kid-device">
      <div class="kid-device__row"><span class="k-small ink-2">Linked to</span><span class="k-row">${esc(capitalize(family))} · ${esc(m.name)}</span></div>
      <div class="kid-device__row" data-sound-row>${switchRow({ label: 'Sounds', checked: sound.isEnabled() })}</div>
      <details class="kid-details">
        <summary class="kid-details__summary"><span>How to lock this device</span>${icon(ChevronDown, { size: 20 })}</summary>
        <div class="kid-guide">${LOCKDOWN_GUIDE}</div>
      </details>
    </div>
    ${demoSwitch(app)}
    <div class="sheet__actions">
      ${button({ label: 'Unlink this device', variant: 'danger-quiet', size: 'L', block: true, disabled: !online, describedBy: online ? undefined : 'unlink-offline', attrs: { 'data-unlink': '' } })}
      ${online ? '' : '<p class="k-small ink-2" id="unlink-offline">Connect to the internet to unlink.</p>'}
    </div>
    <p class="k-small ink-3 kid-version">Minute Jar ${APP_VERSION}</p>`
}

function showDeviceSheet(app: App, existing: SheetController | null, note: string): void {
  const markup = deviceBody(app, note)
  const sheet = existing ?? openSheet({ title: 'This device', body: markup })
  if (existing) existing.setContent(markup, 'This device')
  const row = sheet.body.querySelector<HTMLElement>('[data-sound-row]')
  if (row) bindSwitch(row, (on) => sound.setEnabled(on))
  sheet.body.querySelectorAll<HTMLElement>('[data-demo-child]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const id = btn.dataset.demoChild ?? ''
      void app.demo?.useChild(id).then((ok) => {
        if (!ok) return showToast('Couldn’t switch. Try again.')
        app.device.set((d) => ({ ...d, mode: 'paired', childId: id }))
        window.location.reload()
      })
    }),
  )
  sheet.body.querySelector('[data-unlink]')?.addEventListener('click', () => {
    void confirmSheet({
      title: 'Unlink this device?',
      line: 'You’ll need a new code to link it again.',
      confirmLabel: 'Unlink',
      destructive: true,
    }).then(async (yes) => {
      if (!yes) return
      await sheet.close()
      await app.unlink()
    })
  })
}

/** For screens that need the control without the Learn header (bedtime). */
export function grownupCorner(): HTMLElement {
  return html(`<div class="kid-corner">${grownupButton()}</div>`)
}
