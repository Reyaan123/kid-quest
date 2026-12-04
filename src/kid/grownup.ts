/**
 * Grown-up access (K2.3): press and hold 1.5 s, then the PIN, then the "This device" sheet
 * (linked to, sounds, how to lock this device, unlink). In demo mode no PIN is asked.
 */
import { esc, html } from '../shared/dom'
import { icon, Settings } from '../shared/icons'
import { sound } from '../shared/sound'
import { bindSwitch, button, list, listRow, openSheet, progressRing, sectionLabel, setBusy, showToast, switchRow, type SheetController } from '../shared/ui'
import type { App } from './app'
import { capitalize } from './copy'
import { diagnostics, report } from './errors'
import { LOCKDOWN_GUIDE } from './lockdownGuide'
import { PIN_ERROR_MESSAGE, checkPin, lockRemainingMs } from './pinLock'
import { createPinPad } from './pinPad'

export const HOLD_MS = 1500
const APP_VERSION = '2.1'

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
  const noMenu = (e: Event) => e.preventDefault()
  btn.addEventListener('contextmenu', noMenu)
  return () => {
    stop()
    btn.removeEventListener('pointerdown', begin)
    for (const t of ends) btn.removeEventListener(t, stop)
    btn.removeEventListener('keydown', onKeyDown)
    btn.removeEventListener('keyup', onKeyUp)
    btn.removeEventListener('click', onClick)
    btn.removeEventListener('contextmenu', noMenu)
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
  if (others.length === 0) return ''
  const rows = others.map((c) => listRow({ title: `Switch to ${c.nickname}`, action: true, chevron: true, attrs: { 'data-demo-child': c.id } }))
  return `${sectionLabel('Demo')}${list(rows)}`
}

function deviceBody(app: App, note: string): string {
  const m = app.store.model()
  const online = app.online()
  const family = m.parentName === 'your grown-up' ? 'Your family' : `${capitalize(m.parentName)}’s family`
  return `
    ${note ? `<p class="sheet__line kid-device__note">${esc(note)}</p>` : ''}
    ${list([
      listRow({ title: 'Linked to', value: `${family} · ${m.name}` }),
      `<div class="list-row" data-sound-row>${switchRow({ label: 'Sounds', checked: sound.isEnabled() })}</div>`,
      listRow({ title: 'How to keep your child in Minute Jar', action: true, chevron: true, attrs: { 'data-guide': '' } }),
    ])}
    ${demoSwitch(app)}
    ${sectionLabel('Help')}
    ${list([listRow({ title: 'Copy diagnostics', sub: 'Recent errors on this device, for support', action: true, attrs: { 'data-diagnostics': '' } })])}
    <div class="kid-device__danger">
      ${list([listRow({ title: 'Unlink this device', action: true, className: 'kid-device__unlink', attrs: { 'data-unlink': '', disabled: !online, 'aria-describedby': online ? undefined : 'unlink-offline' } })])}
      ${online ? '' : '<p class="k-small ink-2 kid-device__foot" id="unlink-offline">Connect to the internet to unlink.</p>'}
    </div>
    <p class="k-small ink-3 kid-version">Minute Jar ${APP_VERSION}</p>`
}

async function copyDiagnostics(): Promise<void> {
  const text = diagnostics(window.localStorage, APP_VERSION, navigator.userAgent)
  try {
    await navigator.clipboard.writeText(text)
    showToast('Copied. Paste it into a message to support.')
  } catch (err) {
    report('clipboard', err)
    showToast('Couldn’t copy on this device.')
  }
}

/** One sheet: its content swaps (guide, unlink confirm) instead of stacking a second sheet (visual critique 50). */
function showDeviceSheet(app: App, existing: SheetController | null, note: string): void {
  const markup = deviceBody(app, note)
  const sheet = existing ?? openSheet({ title: 'This device', body: markup })
  if (existing) existing.setContent(markup, 'This device')
  const back = () => showDeviceSheet(app, sheet, note)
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
  sheet.body.querySelector('[data-diagnostics]')?.addEventListener('click', () => void copyDiagnostics())
  sheet.body.querySelector('[data-guide]')?.addEventListener('click', () => {
    sheet.setContent(`<div class="kid-guide">${LOCKDOWN_GUIDE}</div><div class="sheet__actions">${button({ label: 'Back', variant: 'gray', size: 'L', block: true, attrs: { 'data-back': '' } })}</div>`, 'Keep your child in Minute Jar')
    sheet.body.querySelector('[data-back]')?.addEventListener('click', back)
  })
  sheet.body.querySelector('[data-unlink]')?.addEventListener('click', () => {
    sheet.setContent(
      `<p class="sheet__line">You’ll need a new code from the grown-up app to link it again.</p>
       <div class="btn-stack sheet__actions">
         ${button({ label: 'Cancel', variant: 'primary', size: 'L', block: true, attrs: { 'data-back': '' } })}
         ${button({ label: 'Unlink', variant: 'danger-quiet', size: 'L', block: true, attrs: { 'data-confirm-unlink': '' } })}
       </div>`,
      'Unlink this device?',
    )
    sheet.body.querySelector('[data-back]')?.addEventListener('click', back)
    sheet.body.querySelector('[data-confirm-unlink]')?.addEventListener('click', async (e) => {
      setBusy(e.currentTarget as HTMLElement, true)
      await sheet.close()
      await app.unlink()
    })
  })
}

/** For screens that need the control without the Learn header (bedtime). */
export function grownupCorner(): HTMLElement {
  return html(`<div class="kid-corner">${grownupButton()}</div>`)
}
