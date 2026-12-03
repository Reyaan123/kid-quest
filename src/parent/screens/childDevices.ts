/**
 * Devices (P11, DESIGN 14.10, v2): linked devices with last activity and Unlink, "Link a device"
 * (the onboarding linking panel in a sheet) and the lock-down steps with their status.
 */
import { esc } from '../../shared/dom'
import { Link, LockOpen, Lock, TabletSmartphone } from '../../shared/icons'
import { button, confirmSheet, iconSquare, list, listRow, openSheet, sectionFooter, sectionLabel, setBusy, showToast, textField } from '../../shared/ui'
import { createScope } from '../app/scope'
import * as api from '../data/api'
import { can, hasFeature, notAllowedLine } from '../lib/access'
import { agoText, localDay, shortDate } from '../lib/format'
import type { Device } from '../lib/model'
import type { ChildMount } from './child'
import { backLink, header, mountSkeleton, showError } from './common'
import { mountLinkPanel } from './parts/linkDevice'
import { bindLockdown, defaultPlatform, lockdownDone, lockdownMarkup, setLockdownDone } from './parts/lockdown'

const LABEL_MAX = 40

/** "Rename" sheet: resolves the new label once saved, or null. */
function renameSheet(d: { userId: string; label: string }): Promise<string | null> {
  return new Promise((resolve) => {
    let saved: string | null = null
    const sheet = openSheet({
      title: `Rename ${d.label}`,
      body:
        `<p class="sheet__line">A name you’ll recognise, like “Maya’s iPad” or “Kitchen tablet”.</p>` +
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

export const mountChildDevices: ChildMount = (host, session, child, scope) => {
  const access = session.store.child(child.id)
  const manage = can(access, 'devices')
  const rename = manage && hasFeature(access, 'rename_device')
  const lockRow = () =>
    list([
      listRow({
        title: 'Keep the device on Minute Jar',
        value: lockdownDone(child.id) ? 'Done' : 'Not yet',
        lead: iconSquare(lockdownDone(child.id) ? Lock : LockOpen),
        action: true,
        chevron: true,
        attrs: { 'data-lock': '' },
      }),
    ])
  host.innerHTML =
    backLink(child.nickname, `#child/${child.id}`) +
    header('Devices') +
    `<section class="pp-group">${sectionLabel(`${child.nickname}’s devices`)}<div data-list></div>` +
    (manage
      ? list([listRow({ title: 'Link a device', lead: iconSquare(Link), action: true, className: 'pp-row--link', attrs: { 'data-link': '' } })])
      : access
        ? sectionFooter(notAllowedLine(access, 'edit'))
        : '') +
    `</section>` +
    `<section class="section pp-group">${sectionLabel('Lock it down')}<div data-lockrow>${lockRow()}</div>` +
    sectionFooter(`Minute Jar only controls itself. Screen Time or Guided Access keeps ${child.nickname} from swiping away to other apps.`) +
    `</section>`
  const listHost = host.querySelector<HTMLElement>('[data-list]') as HTMLElement

  const row = (d: Device): string => {
    const clock = session.clock()
    const active = d.lastSeen ? `Active ${agoText(d.lastSeen, clock.now, clock.tz)}` : 'Not opened yet'
    const linked = d.pairedAt ? `Linked ${shortDate(localDay(new Date(d.pairedAt), clock.tz))}` : ''
    return (
      `<li><div class="list-row"><span class="list-row__lead">${iconSquare(TabletSmartphone)}</span>` +
      `<span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(d.label)}</span><span class="list-row__sub">${esc([active, linked].filter(Boolean).join(' · '))}</span></span>` +
      (manage
        ? `<span class="list-row__trail pp-device-actions">` +
          (rename ? button({ label: 'Rename', size: 'S', variant: 'gray', attrs: { 'data-rename': d.userId, 'data-label': d.label, 'aria-label': `Rename ${d.label}` } }) : '') +
          button({ label: 'Unlink', size: 'S', variant: 'gray', attrs: { 'data-unlink': d.userId, 'data-label': d.label, 'aria-label': `Unlink ${d.label}` } }) +
          `</span>`
        : '') +
      `</span></div></li>`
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
      ? `<ul class="list pp-devices" role="list" aria-label="Linked devices">${r.data.map(row).join('')}</ul>`
      : list([listRow({ title: 'No device linked yet', sub: `Link ${child.nickname}’s tablet or phone so practice can add minutes.` })])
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

  const openLock = () => {
    const sheetScope = createScope()
    const sheet = openSheet({
      title: `Keep ${child.nickname} inside Minute Jar`,
      wide: true,
      body: lockdownMarkup(child.nickname, defaultPlatform()) + `<div class="sheet__actions">${button({ label: 'I’ve done this', variant: 'primary', size: 'L', block: true, attrs: { 'data-lock-done': '' } })}</div>`,
      onClose: () => sheetScope.destroy(),
    })
    bindLockdown(sheet.body, child.nickname, sheetScope)
    sheet.body.querySelector('[data-lock-done]')?.addEventListener('click', () => {
      setLockdownDone(child.id, true)
      const holder = host.querySelector<HTMLElement>('[data-lockrow]')
      if (holder) holder.innerHTML = lockRow()
      void sheet.close()
    })
  }

  const unlink = async (btn: HTMLElement) => {
    const label = btn.dataset.label ?? 'this device'
    const ok = await confirmSheet({ title: `Unlink ${label}?`, line: 'It goes back to the link screen. You’ll need a new code to link it again.', confirmLabel: 'Unlink', destructive: true })
    if (!ok) return
    const r = await api.unlinkDevice(btn.dataset.unlink ?? '')
    if (scope.dead) return
    showToast(r.ok ? `Unlinked ${label}.` : r.error)
    void load()
  }

  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-link]')) openLink()
    if (t.closest('[data-lock]')) openLock()
    const un = t.closest<HTMLElement>('[data-unlink]')
    if (un) void unlink(un)
    const re = t.closest<HTMLElement>('[data-rename]')
    if (re)
      void renameSheet({ userId: re.dataset.rename ?? '', label: re.dataset.label ?? 'this device' }).then((label) => {
        if (!label || scope.dead) return
        showToast(`Renamed to ${label}.`)
        void load()
      })
  })
  scope.add(session.store.on((e) => e.type === 'topics' && e.topics.has('devices') && void load()))
  mountSkeleton(listHost, 'rows', scope)
  void load()
}

