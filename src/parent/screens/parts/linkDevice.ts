/**
 * "Link {name}'s device" (P2.4, P11.2, DESIGN 14.3 step 3): install steps per platform, the kid
 * app address to copy, a fresh 8-character code with its 15-minute countdown, and a live
 * "Linked" confirmation (realtime devices INSERT, plus a 5 s poll as the fallback).
 */
import { esc } from '../../../shared/dom'
import { Check, Copy, RotateCw, Share, icon } from '../../../shared/icons'
import { bindRadioGroup, button, codeDisplay, iconButton, openSheet, segmented, setBusy, showToast, skeleton, textField } from '../../../shared/ui'
import type { Scope } from '../../app/scope'
import type { Session } from '../../app/session'
import * as api from '../../data/api'
import { countdownText } from '../../lib/format'
import { hasFeature } from '../../lib/access'
import type { Device } from '../../lib/model'
import { copyText } from '../common'

const POLL_MS = 5000

type Platform = 'ios' | 'android'

export function kidUrl(): string {
  const url = new URL('../kid/', location.href)
  url.hash = ''
  url.search = ''
  return url.href
}

/** "reyaan123.github.io/kid-quest/kid/": what a person types (critique visual 13: no scheme, no wraps). */
export function kidUrlShort(): string {
  const u = new URL(kidUrl())
  return `${u.host}${u.pathname}`
}

function steps(platform: Platform, name: string): string {
  const items =
    platform === 'ios'
      ? [
          `On ${esc(name)}’s iPad or iPhone, point the Camera at the QR code below, or open Safari and go to the address.`,
          'Tap the Share button, then <strong>Add to Home Screen</strong>, then <strong>Add</strong>.',
          'Open <strong>Minute Jar</strong> from the Home Screen and type the code.',
        ]
      : [
          `On ${esc(name)}’s device, scan the QR code below, or open Chrome and go to the address.`,
          'Tap ⋮, then <strong>Add to Home screen</strong> (or <strong>Install app</strong>).',
          'Open it and type the code.',
        ]
  return `<ol class="list pp-numbered" role="list">${items.map((t, i) => `<li><div class="pp-numbered__row"><span class="pp-numbered__n" aria-hidden="true">${i + 1}</span><span class="pp-numbered__text">${t}</span></div></li>`).join('')}</ol>`
}

/** Breaks only after a slash (visual finding 8): "reyaan123.github.io/<wbr>kid-quest/<wbr>kid/". */
export const urlWithBreaks = (url: string): string => esc(url).replace(/\//g, '/<wbr>')

function urlRow(): string {
  const share = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  return (
    `<div class="pp-qr" data-qr aria-hidden="true"></div>` +
    `<ul class="list" role="list"><li><div class="list-row pp-urlrow"><span class="list-row__text"><span class="list-row__sub" id="kid-url-label">Child app address</span>` +
    `<span class="list-row__title pp-urlrow__url" aria-labelledby="kid-url-label">${urlWithBreaks(kidUrlShort())}</span></span>` +
    `<span class="pp-urlrow__actions">` +
    (share ? iconButton({ icon: Share, label: 'Send the address to the child’s device', attrs: { 'data-share-url': '' } }) : '') +
    iconButton({ icon: Copy, label: 'Copy the child app address', attrs: { 'data-copy-url': '' } }) +
    `</span></div></li></ul>`
  )
}

/**
 * The child app address as a QR code (critique M10, visual 16): the child device's camera opens it,
 * like Apple's own pairing. The encoder is loaded only when this panel opens (bundle budget).
 */
async function drawQr(holder: HTMLElement, url: string): Promise<void> {
  try {
    const { default: qrcode } = await import('qrcode-generator')
    const qr = qrcode(0, 'M')
    qr.addData(url)
    qr.make()
    const n = qr.getModuleCount()
    const quiet = 4
    const size = n + quiet * 2
    let d = ''
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + quiet} ${r + quiet}h1v1h-1z`
    holder.innerHTML =
      `<svg class="pp-qr__code" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR code for the child app address"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>` +
      `<p class="pp-qr__hint">Point the child device’s camera here to open the address.</p>`
    holder.removeAttribute('aria-hidden')
  } catch {
    holder.remove()
  }
}

/** "Rename" sheet (also offered right after linking, so the device gets a real name): resolves the new label once saved, or null. */
export function renameSheet(d: { userId: string; label: string }, title = `Rename ${d.label}`): Promise<string | null> {
  return new Promise((resolve) => {
    let saved: string | null = null
    const sheet = openSheet({
      title,
      body:
        `<p class="sheet__line">A name you’ll recognize, like “Maya’s iPad” or “Kitchen tablet”.</p>` +
        textField({ label: 'Device name', name: 'label', value: d.label, maxlength: LABEL_MAX, autocomplete: 'off' }) +
        `<p class="pp-sheet-error" role="alert" hidden></p>` +
        `<div class="sheet__actions">${button({ label: 'Save name', variant: 'primary', size: 'L', block: true, attrs: { 'data-rename-go': '' } })}</div>`,
      onClose: () => resolve(saved),
    })
    const input = sheet.body.querySelector<HTMLInputElement>('input[name="label"]')
    const go = sheet.body.querySelector<HTMLElement>('[data-rename-go]')
    const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
    const submit = async () => {
      if (!go || go.getAttribute('aria-busy') === 'true') return
      const label = (input?.value ?? '').trim().replace(/\s+/g, ' ').slice(0, LABEL_MAX)
      if (!label || /[<>]/.test(label)) {
        if (err) ((err.textContent = label ? 'Use letters, numbers and spaces only.' : 'Type a name for this device.'), (err.hidden = false))
        return
      }
      setBusy(go, true)
      const r = await api.renameDevice(d.userId, label)
      setBusy(go, false)
      if (!r.ok) {
        if (err) ((err.textContent = r.error), (err.hidden = false))
        return
      }
      saved = label
      await sheet.close()
    }
    go?.addEventListener('click', () => void submit())
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        void submit()
      }
    })
  })
}

const LABEL_MAX = 40

export interface LinkPanel {
  /** Resolves when a new device links (or never). */
  readonly linked: Promise<Device>
}

export function mountLinkPanel(host: HTMLElement, session: Session, childId: string, name: string, scope: Scope): LinkPanel {
  let platform: Platform = /android/i.test(navigator.userAgent) ? 'android' : 'ios'
  let expiresAt = 0
  let known: Set<string> | null = null
  let done = false
  let resolveLinked: (d: Device) => void = () => undefined
  const linked = new Promise<Device>((r) => (resolveLinked = r))

  host.innerHTML =
    `<div class="pp-link">` +
    segmented({ label: 'Device type', value: platform, options: [{ value: 'ios', label: 'iPhone or iPad' }, { value: 'android', label: 'Android' }] }) +
    `<div data-steps>${steps(platform, name)}</div>${urlRow()}` +
    `<div class="pp-link__code" data-code aria-live="polite"></div></div>`

  const codeHost = host.querySelector<HTMLElement>('[data-code]') as HTMLElement
  const group = host.querySelector<HTMLElement>('[role="radiogroup"]')
  if (group)
    scope.add(
      bindRadioGroup(group, (v) => {
        platform = v === 'android' ? 'android' : 'ios'
        const s = host.querySelector<HTMLElement>('[data-steps]')
        if (s) s.innerHTML = steps(platform, name)
      }),
    )

  const meta = () => {
    const left = expiresAt - Date.now()
    const text = left > 0 ? `Expires in ${countdownText(left)}` : 'This code expired.'
    return `<span class="tnum ink-2" data-countdown>${esc(text)}</span>${button({ label: 'New code', size: 'S', icon: RotateCw, attrs: { 'data-new-code': '' } })}`
  }

  const loadCode = async (btn?: HTMLElement) => {
    if (done) return
    if (!session.store.online) {
      codeHost.innerHTML = `<p class="pp-note">You’re offline. Connect to get a code.</p>${button({ label: 'Try again', size: 'S', attrs: { 'data-new-code': '' } })}`
      return
    }
    if (btn?.getAttribute('aria-busy') === 'true') return
    if (btn) setBusy(btn, true)
    else codeHost.innerHTML = `<div class="code-display" aria-busy="true"><span class="visually-hidden">Getting a code</span>${skeleton({ kind: 'line', width: 60 })}</div>`
    const r = await api.createPairingCode(childId)
    if (scope.dead || done) return
    if (!r.ok) {
      codeHost.innerHTML = `<p class="pp-note" role="alert">${esc(r.error)}</p>${button({ label: 'Try again', size: 'S', attrs: { 'data-new-code': '' } })}`
      return
    }
    expiresAt = new Date(r.data.expiresAt).getTime()
    codeHost.innerHTML = codeDisplay(r.data.code, meta())
  }

  const check = async () => {
    if (done) return
    const r = await api.listDevices(childId)
    if (!r.ok || scope.dead || done) return
    if (known === null) {
      known = new Set(r.data.map((d) => d.userId))
      return
    }
    const fresh = r.data.find((d) => !known?.has(d.userId))
    if (!fresh) return
    done = true
    const canName = hasFeature(session.store.child(childId), 'rename_device')
    codeHost.innerHTML =
      `<p class="pp-linked" tabindex="-1">${icon(Check, { size: 20 })}<span>Linked: <span data-linked-label>${esc(fresh.label)}</span>. One more step: keep ${esc(name)} inside Minute Jar.</span></p>` +
      (canName ? button({ label: 'Name this device', size: 'S', attrs: { 'data-name-device': fresh.userId, 'data-label': fresh.label } }) : '')
    codeHost.querySelector<HTMLElement>('.pp-linked')?.focus()
    resolveLinked(fresh)
  }

  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    const fresh = t.closest<HTMLElement>('[data-new-code]')
    if (fresh) void loadCode(fresh)
    const nameBtn = t.closest<HTMLElement>('[data-name-device]')
    if (nameBtn)
      void renameSheet({ userId: nameBtn.dataset.nameDevice ?? '', label: nameBtn.dataset.label ?? 'this device' }, 'Name this device').then((label) => {
        if (!label || scope.dead) return
        const el = codeHost.querySelector('[data-linked-label]')
        if (el) el.textContent = label
        nameBtn.remove()
        showToast(`Named it ${label}.`)
      })
    if (t.closest('[data-share-url]')) void navigator.share({ title: 'Minute Jar', url: kidUrl() }).catch(() => undefined)
    if (t.closest('[data-copy-url]')) void copyText(kidUrl()).then((ok) => showToast(ok ? 'Copied the address.' : 'Couldn’t copy. Select the address and copy it.'))
  })
  scope.interval(() => {
    const el = codeHost.querySelector<HTMLElement>('[data-countdown]')
    if (!el) return
    const left = expiresAt - Date.now()
    el.textContent = left > 0 ? `Expires in ${countdownText(left)}` : 'This code expired.'
  }, 1000)
  scope.interval(() => void check(), POLL_MS)
  scope.add(
    session.store.on((e) => {
      if (e.type === 'topics' && e.topics.has('devices')) void check()
      if (e.type === 'connection' && session.store.online && !done && !codeHost.querySelector('.code-display')) void loadCode()
    }),
  )
  void check().then(() => loadCode())
  const qrHost = host.querySelector<HTMLElement>('[data-qr]')
  if (qrHost) void drawQr(qrHost, kidUrl())
  return { linked }
}
