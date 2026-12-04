/**
 * Devices (P11, DESIGN 14.10, v2, visual finding 7): one card of linked devices, each a row that
 * opens its own sheet (name, linked date, Unlink), "Link a device" as the card's last row (the
 * onboarding linking panel in a sheet), and the lock-down steps with their status.
 */
import { Link, LockOpen, Lock, TabletSmartphone } from '../../shared/icons'
import { button, confirmSheet, iconSquare, list, listRow, openSheet, sectionFooter, sectionLabel, showToast } from '../../shared/ui'
import { createScope } from '../app/scope'
import * as api from '../data/api'
import { can, hasFeature, notAllowedLine } from '../lib/access'
import { agoText, localDay, shortDate } from '../lib/format'
import type { Device } from '../lib/model'
import type { ChildMount } from './child'
import { backLink, header, mountSkeleton, showError } from './common'
import { mountLinkPanel, renameSheet } from './parts/linkDevice'
import { bindLockdown, defaultPlatform, lockdownDone, lockdownMarkup, setLockdownDone } from './parts/lockdown'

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
    (!manage && access ? sectionFooter(notAllowedLine(access, 'edit')) : '') +
    `</section>` +
    `<section class="section pp-group">${sectionLabel('Lock it down')}<div data-lockrow>${lockRow()}</div>` +
    sectionFooter(`Minute Jar only controls itself. Screen Time or Guided Access keeps ${child.nickname} from swiping away to other apps.`) +
    `</section>`
  const listHost = host.querySelector<HTMLElement>('[data-list]') as HTMLElement
  let devices: Device[] = []

  /** Visual finding 7 (Settings › Bluetooth): one tappable row per device, one line under the name. */
  const row = (d: Device): string => {
    const clock = session.clock()
    const active = d.lastSeen ? `Active ${agoText(d.lastSeen, clock.now, clock.tz)}` : 'Not opened yet'
    return manage
      ? listRow({ title: d.label, sub: active, lead: iconSquare(TabletSmartphone), action: true, chevron: true, attrs: { 'data-device': d.userId } })
      : listRow({ title: d.label, sub: active, lead: iconSquare(TabletSmartphone) })
  }

  const load = async () => {
    const r = await api.listDevices(child.id)
    if (scope.dead) return
    if (!r.ok) {
      showError(listHost, 'Couldn’t load devices. Try again.', () => void load())
      return
    }
    devices = r.data
    const rows = r.data.length ? r.data.map(row) : [listRow({ title: 'No device linked yet', sub: `Link ${child.nickname}’s tablet or phone so practice can add minutes.` })]
    // "Link a device" is the last row of the same card, so the screen has one group.
    if (manage) rows.push(listRow({ title: 'Link a device', lead: iconSquare(Link), action: true, className: 'pp-row--link', attrs: { 'data-link': '' } }))
    listHost.innerHTML = list(rows, { label: 'Linked devices', className: 'pp-devices' })
  }

  /** Tapping a device: its name (editable), when it was linked, and a red Unlink cell. */
  const openDevice = (d: Device) => {
    const clock = session.clock()
    const linked = d.pairedAt ? `Linked ${shortDate(localDay(new Date(d.pairedAt), clock.tz))}` : 'Linked'
    const active = d.lastSeen ? `Active ${agoText(d.lastSeen, clock.now, clock.tz)}` : 'Not opened yet'
    const sheet = openSheet({
      title: d.label,
      body:
        list([
          ...(rename ? [listRow({ title: 'Name', value: d.label, action: true, chevron: true, attrs: { 'data-rename': '' } })] : []),
          listRow({ title: linked, value: active }),
        ]) +
        `<section class="section">${list([listRow({ title: 'Unlink device', action: true, className: 'pp-row--danger', attrs: { 'data-unlink': '' } })])}` +
        sectionFooter('It goes back to the link screen. You’ll need a new code to link it again.') +
        `</section>`,
    })
    sheet.body.addEventListener('click', async (e) => {
      const t = e.target as HTMLElement
      if (t.closest('[data-rename]')) {
        await sheet.close()
        const label = await renameSheet({ userId: d.userId, label: d.label })
        if (!label || scope.dead) return
        showToast(`Renamed to ${label}.`)
        void load()
      }
      if (t.closest('[data-unlink]')) {
        await sheet.close()
        void unlink(d)
      }
    })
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
      // The sheet stays open so "Name this device" can be used; the list behind it is fresh already.
      void load()
      showToast(`Linked ${d.label}.`)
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

  const unlink = async (d: Device) => {
    const ok = await confirmSheet({ title: `Unlink ${d.label}?`, line: 'It goes back to the link screen. You’ll need a new code to link it again.', confirmLabel: 'Unlink', destructive: true })
    if (!ok) return
    const r = await api.unlinkDevice(d.userId)
    if (scope.dead) return
    showToast(r.ok ? `Unlinked ${d.label}.` : r.error)
    void load()
  }

  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-link]')) openLink()
    if (t.closest('[data-lock]')) openLock()
    const dev = t.closest<HTMLElement>('[data-device]')
    const d = devices.find((x) => x.userId === dev?.dataset.device)
    if (d) openDevice(d)
  })
  scope.add(session.store.on((e) => e.type === 'topics' && e.topics.has('devices') && void load()))
  mountSkeleton(listHost, 'rows', scope)
  void load()
}

