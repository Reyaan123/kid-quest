/**
 * Devices (P11, DESIGN 14.10): linked devices with last activity and Unlink, "Link a device"
 * (the onboarding step-3 panel in a sheet) and "Lock it down" steps for iOS and Android.
 */
import { esc } from '../../shared/dom'
import { ChevronDown, Link, TabletSmartphone, icon } from '../../shared/icons'
import { button, confirmSheet, emptyState, openSheet, showToast } from '../../shared/ui'
import { createScope } from '../app/scope'
import * as api from '../data/api'
import { agoText, localDay, shortDate } from '../lib/format'
import type { Device } from '../lib/model'
import type { ChildMount } from './child'
import { backLink, header, mountSkeleton, showError } from './common'
import { mountLinkPanel } from './parts/linkDevice'

const LOCK_IOS = [
  'Open Settings → Accessibility → Guided Access and turn it on. Set a passcode your child doesn’t know.',
  'Open Minute Jar, triple-click the side (or top) button, then tap Start.',
  'To end it, triple-click again and enter the passcode.',
]
const LOCK_ANDROID = ['Open Settings → Security → App pinning and turn it on.', 'Open Minute Jar, open Recent apps, tap the app icon, then tap Pin.']

function lockSection(): string {
  const steps = (items: string[]) => `<ol class="pp-steps">${items.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`
  return (
    `<section class="section"><button type="button" class="list-row list-row--action pp-disclosure" aria-expanded="false" aria-controls="lockdown">` +
    `<span class="list-row__text"><span class="list-row__title">Lock it down</span><span class="list-row__sub">Keep the device on Minute Jar so other apps stay closed</span></span>` +
    `<span class="list-row__trail">${icon(ChevronDown, { size: 20 })}</span></button>` +
    `<div id="lockdown" class="pp-lockdown" hidden><h3 class="t-h3">iPhone or iPad: Guided Access</h3>${steps(LOCK_IOS)}<h3 class="t-h3">Android: App pinning</h3>${steps(LOCK_ANDROID)}</div></section>`
  )
}

export const mountChildDevices: ChildMount = (host, session, child, scope) => {
  host.innerHTML =
    backLink(child.nickname, `#child/${child.id}`) +
    header('Devices') +
    `<div data-list></div>` +
    `<div class="pp-actions">${button({ label: 'Link a device', variant: 'primary', icon: Link, attrs: { 'data-link': '' } })}</div>` +
    lockSection()
  const listHost = host.querySelector<HTMLElement>('[data-list]') as HTMLElement

  const row = (d: Device): string => {
    const clock = session.clock()
    const active = d.lastSeen ? `Active ${agoText(d.lastSeen, clock.now, clock.tz)}` : 'Not opened yet'
    const linked = d.pairedAt ? `Linked ${shortDate(localDay(new Date(d.pairedAt), clock.tz))}` : ''
    return (
      `<li><div class="list-row"><span class="list-row__lead">${icon(TabletSmartphone, { size: 24 })}</span>` +
      `<span class="list-row__text"><span class="list-row__title">${esc(d.label)}</span><span class="list-row__sub">${esc([active, linked].filter(Boolean).join(' · '))}</span></span>` +
      `<span class="list-row__trail">${button({ label: 'Unlink', size: 'S', attrs: { 'data-unlink': d.userId, 'data-label': d.label, 'aria-label': `Unlink ${d.label}` } })}</span></div></li>`
    )
  }

  const load = async () => {
    const r = await api.listDevices(child.id)
    if (scope.dead) return
    if (!r.ok) {
      showError(listHost, 'Couldn’t load devices. Try again.', () => void load())
      return
    }
    listHost.innerHTML = r.data.length
      ? `<ul class="list" role="list" aria-label="Linked devices">${r.data.map(row).join('')}</ul>`
      : emptyState({ icon: TabletSmartphone, title: 'No device linked yet.', line: `Link ${child.nickname}’s tablet or phone so practice can add minutes.` })
  }

  const openLink = () => {
    if (!session.store.online) {
      showToast('You’re offline. Connect to get a code.')
      return
    }
    const sheetScope = createScope()
    const sheet = openSheet({ title: `Link a device for ${child.nickname}`, body: `<div data-panel></div>`, wide: true, onClose: () => sheetScope.destroy() })
    const panelHost = sheet.body.querySelector<HTMLElement>('[data-panel]') as HTMLElement
    const panel = mountLinkPanel(panelHost, session, child.id, child.nickname, sheetScope)
    void panel.linked.then((d) => {
      void load()
      showToast(`Linked ${d.label}.`)
      sheetScope.timeout(() => void sheet.close(), 2500)
    })
  }

  const unlink = async (btn: HTMLElement) => {
    const label = btn.dataset.label ?? 'this device'
    const ok = await confirmSheet({ title: `Unlink ${label}?`, line: 'It will go back to the link screen.', confirmLabel: 'Unlink', destructive: true })
    if (!ok) return
    const r = await api.unlinkDevice(btn.dataset.unlink ?? '')
    if (scope.dead) return
    showToast(r.ok ? `Unlinked ${label}.` : r.error)
    void load()
  }

  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-link]')) openLink()
    const un = t.closest<HTMLElement>('[data-unlink]')
    if (un) void unlink(un)
    const disc = t.closest<HTMLElement>('.pp-disclosure')
    if (disc) {
      const open = disc.getAttribute('aria-expanded') !== 'true'
      disc.setAttribute('aria-expanded', String(open))
      host.querySelector<HTMLElement>('#lockdown')?.toggleAttribute('hidden', !open)
    }
  })
  scope.add(session.store.on((e) => e.type === 'topics' && e.topics.has('devices') && void load()))
  mountSkeleton(listHost, 'rows', scope)
  void load()
}

