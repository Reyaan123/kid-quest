/**
 * "Link {name}'s device" (P2.4, P11.2, DESIGN 14.3 step 3): install steps per platform, the kid
 * app address to copy, a fresh 8-character code with its 15-minute countdown, and a live
 * "Linked" confirmation (realtime devices INSERT, plus a 5 s poll as the fallback).
 */
import { esc } from '../../../shared/dom'
import { Check, Copy, RotateCw, icon } from '../../../shared/icons'
import { bindRadioGroup, button, codeDisplay, iconButton, segmented, setBusy, showToast, skeleton } from '../../../shared/ui'
import type { Scope } from '../../app/scope'
import type { Session } from '../../app/session'
import * as api from '../../data/api'
import { countdownText } from '../../lib/format'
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

function steps(platform: Platform, name: string): string {
  const url = `<span class="mono">${esc(kidUrl())}</span>`
  const items =
    platform === 'ios'
      ? [
          `On ${esc(name)}’s iPad or iPhone, open Safari and go to ${url}.`,
          'Tap the Share button, then <strong>Add to Home Screen</strong>, then <strong>Add</strong>.',
          'Open <strong>Minute Jar</strong> from the Home Screen and type this code.',
        ]
      : [
          `Open Chrome on ${esc(name)}’s device and go to ${url}.`,
          'Tap ⋮ then <strong>Add to Home screen</strong> (or <strong>Install app</strong>).',
          'Open it and type this code.',
        ]
  return `<ol class="pp-steps">${items.map((t) => `<li>${t}</li>`).join('')}</ol>`
}

function urlRow(): string {
  return (
    `<div class="pp-urlrow"><span class="pp-urlrow__label t-label ink-2" id="kid-url-label">Child app address</span>` +
    `<div class="pp-urlrow__box"><span class="mono pp-urlrow__url" aria-labelledby="kid-url-label">${esc(kidUrl())}</span>` +
    iconButton({ icon: Copy, label: 'Copy the child app address', attrs: { 'data-copy-url': '' } }) +
    `</div></div>`
  )
}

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
      codeHost.innerHTML = `<p class="pp-note">Connect to get a code.</p>`
      return
    }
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
    codeHost.innerHTML = `<p class="pp-linked" tabindex="-1">${icon(Check, { size: 20 })}<span>Linked: ${esc(fresh.label)}. You’re all set.</span></p>`
    codeHost.querySelector<HTMLElement>('.pp-linked')?.focus()
    resolveLinked(fresh)
  }

  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    const fresh = t.closest<HTMLElement>('[data-new-code]')
    if (fresh) void loadCode(fresh)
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
    }),
  )
  void check().then(() => loadCode())
  return { linked }
}
