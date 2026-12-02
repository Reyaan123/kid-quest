import { icon } from '../shared/art'
import type { ChildRow } from '../shared/backend'
import { esc, find, toast } from '../shared/dom'
import { createPairingCode, listDevices, unlinkDevice } from './api'
import { PAIRING_TTL_SECONDS, countdown, formatCode, timeAgo } from './format'
import type { DeviceRow } from './types'
import { confirmDialog, emptyNote, failed, onAction, openSheet, withBusy } from './ui'

function deviceRow(d: DeviceRow, now: Date): string {
  const seen = d.last_seen ? `last seen ${timeAgo(d.last_seen, now)}` : `linked ${timeAgo(d.paired_at, now)}`
  return `<div class="list-item"><div class="list-icon">${icon('game', 20)}</div>
    <div class="grow"><div class="title">${esc(d.label || 'Student device')}</div><div class="sub">${esc(seen)}</div></div>
    <button class="btn btn--danger btn--sm" type="button" data-action="unlink" data-id="${esc(d.user_id)}">Unlink</button></div>`
}

const LINK_POLL_EVERY = 3

/** Shows the code; while open it checks every few seconds whether the device has linked, then closes itself. */
function codeSheet(code: string, again: () => void, linked: () => Promise<boolean>): void {
  let ticks = 0
  const expiresAt = Date.now() + PAIRING_TTL_SECONDS * 1000
  let timer = 0
  let open = true
  const { el, close } = openSheet(
    `<h2>Link a student device</h2>
     <div class="code-box"><div class="code-display" id="code" aria-label="Pairing code">${esc(formatCode(code))}</div>
       <button class="btn btn--outline btn--sm" type="button" id="copy">${icon('share', 16)} Copy code</button></div>
     <p class="timer-pill" id="timer"></p>
     <ol class="setup-steps" style="margin-top:14px">
       <li>On the student's device, open the <b>Student app</b>.</li>
       <li>Choose the option to link with a code, and type the code above.</li>
       <li>That's it. This code works once.</li>
     </ol>
     <div class="row" style="margin-top:16px"><button class="btn btn--soft btn--sm" type="button" id="again" hidden>Get a new code</button></div>`,
    () => {
      open = false
      window.clearInterval(timer)
    },
  )
  const tick = () => {
    const c = countdown(expiresAt, Date.now())
    find(el, '#timer').textContent = c.expired ? 'This code has expired.' : `Expires in ${c.label}`
    find(el, '#code').classList.toggle('is-expired', c.expired)
    find(el, '#again').hidden = !c.expired
    if (c.expired) window.clearInterval(timer)
    ticks += 1
    if (!c.expired && ticks % LINK_POLL_EVERY === 0) {
      linked().then(
        (yes) => {
          if (!yes || !open) return
          close()
          toast('Device linked.', 'good')
        },
        () => undefined,
      )
    }
  }
  find(el, '#copy').addEventListener('click', () => {
    void navigator.clipboard?.writeText(code).then(() => toast('Code copied.', 'good'), () => toast(`Your code is ${code}`, 'info'))
  })
  tick()
  timer = window.setInterval(tick, 1000)
  find(el, '#again').addEventListener('click', () => {
    close()
    again()
  })
}

export function mountDevices(el: HTMLElement, child: ChildRow): void {
  el.innerHTML = `<div><h2>Student devices</h2><p class="muted small">Link the student's tablet or phone so you can control it from here.</p></div>
    <div id="devices"></div>
    <div><button class="btn btn--primary btn--sm" type="button" data-action="link">${icon('plus', 16)} Link a student device</button></div>`
  const list = find(el, '#devices')

  let known = 0
  /** Re-draws the list; resolves true when a device appeared since the last draw. */
  const refresh = async (): Promise<boolean> => {
    const r = await listDevices(child.id)
    if (failed(r)) return false
    const grew = r.data.length > known
    known = r.data.length
    const now = new Date()
    list.className = r.data.length ? 'list' : ''
    list.innerHTML = r.data.length ? r.data.map((d) => deviceRow(d, now)).join('') : emptyNote('No devices linked yet.')
    return grew
  }
  const link = async (button?: HTMLElement) => {
    const run = async () => {
      const r = await createPairingCode(child.id)
      if (!failed(r)) codeSheet(String(r.data), () => void link(), refresh)
    }
    await withBusy((button as HTMLButtonElement | undefined) ?? null, run)
  }
  refresh().catch(() => undefined)
  onAction(el, {
    link: (b) => link(b),
    unlink: async (b) => {
      if (!(await confirmDialog('Unlink this device? It will stop syncing until you link it again with a new code.', 'Unlink'))) return
      const r = await unlinkDevice(b.dataset.id ?? '')
      if (failed(r)) return
      toast('Device unlinked.', 'good')
      await refresh()
    },
  })
}
