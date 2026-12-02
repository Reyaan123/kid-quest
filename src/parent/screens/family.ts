/** Family (P13.1, DESIGN 14.13): the children, add a child, your name and the family time zone. */
import { esc } from '../../shared/dom'
import { Clock, Plus, Settings, Users } from '../../shared/icons'
import { button, iconSquare, list, listRow, monogram, openSheet, sectionHeader, setBusy, showToast, textField } from '../../shared/ui'
import { createScope, type Scope } from '../app/scope'
import type { Mount, Session } from '../app/session'
import * as api from '../data/api'
import { BAND_NAMES, bandForGrade } from '../lib/rules'
import { header, whenFamily } from './common'
import { bindChildForm, childFormMarkup, nicknameError } from './parts/childForm'
import { pickTimeZone } from './parts/tzSheet'

function openAddChild(session: Session, onAdded: (id: string) => void): void {
  const sc = createScope()
  const sheet = openSheet({
    title: 'Add a child',
    body:
      `<form data-form novalidate>${childFormMarkup({ nickname: '', grade: '1', avatar: 'teal' }, 'add')}</form>` +
      `<p class="pp-sheet-error" role="alert" hidden></p>` +
      `<div class="sheet__actions">${button({ label: 'Add child', variant: 'primary', size: 'L', block: true, attrs: { 'data-add-go': '' } })}</div>`,
    onClose: () => sc.destroy(),
  })
  const form = bindChildForm(sheet.body, sc, { nickname: '', grade: '1', avatar: 'teal' })
  const go = sheet.body.querySelector<HTMLElement>('[data-add-go]')
  const submit = async () => {
    const v = form.get()
    const problem = nicknameError(v.nickname)
    if (problem) return form.showError(problem)
    if (go) setBusy(go, true)
    const r = await api.createChild(session.userId, { nickname: v.nickname.trim(), avatar: v.avatar, band: bandForGrade(v.grade) })
    if (go) setBusy(go, false)
    if (!r.ok) {
      const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
      if (err) {
        err.textContent = r.code === 'network' ? r.error : 'Couldn’t add this child. Try again.'
        err.hidden = false
      }
      return
    }
    showToast(`Added ${r.data.nickname}. Link their device next.`)
    await sheet.close()
    onAdded(r.data.id)
  }
  go?.addEventListener('click', () => void submit())
  sheet.body.querySelector('form')?.addEventListener('submit', (e) => {
    e.preventDefault()
    void submit()
  })
}

function openNameSheet(session: Session, onSaved: () => void): void {
  const sheet = openSheet({
    title: 'Your name',
    body:
      `<p class="sheet__line">Your kids see it on their device: “Send to ${esc(session.profile().displayName || 'you')}”.</p>` +
      textField({ label: 'Your name', name: 'display', value: session.profile().displayName, maxlength: 40, autocomplete: 'nickname' }) +
      `<p class="pp-sheet-error" role="alert" hidden></p>` +
      `<div class="sheet__actions">${button({ label: 'Save name', variant: 'primary', size: 'L', block: true, attrs: { 'data-save-name': '' } })}</div>`,
  })
  const btn = sheet.body.querySelector<HTMLElement>('[data-save-name]')
  btn?.addEventListener('click', async () => {
    const value = sheet.body.querySelector<HTMLInputElement>('input[name="display"]')?.value.trim().slice(0, 40) ?? ''
    const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
    if (/[<>]/.test(value)) {
      if (err) ((err.textContent = 'Use letters, numbers and spaces only.'), (err.hidden = false))
      return
    }
    setBusy(btn, true)
    const r = await api.updateProfile(session.userId, { display_name: value })
    setBusy(btn, false)
    if (!r.ok) {
      if (err) ((err.textContent = r.error), (err.hidden = false))
      return
    }
    session.setProfile({ ...session.profile(), displayName: value })
    await sheet.close()
    showToast('Saved your name.')
    onSaved()
  })
}

export async function changeTimezone(session: Session, scope: Scope, onSaved: () => void): Promise<void> {
  const picked = await pickTimeZone(session.profile().timezone)
  if (!picked || picked === session.profile().timezone || scope.dead) return
  const r = await api.updateProfile(session.userId, { timezone: picked })
  if (!r.ok) {
    showToast(r.error)
    return
  }
  session.setProfile({ ...session.profile(), timezone: picked })
  showToast(`Times now follow ${picked.replace(/_/g, ' ')}.`)
  void session.store.refresh()
  onSaved()
}

const drawFamily: Mount = (host, session, _route, scope) => {
  const draw = async () => {
    const children = session.store.today ?? []
    const devices = await api.listAllDevices()
    if (scope.dead) return
    const deviceOf = (id: string) => (devices.ok ? devices.data.filter((d) => d.childId === id).map((d) => d.label) : [])
    const rows = children.map((c) => {
      const devs = deviceOf(c.id)
      const sub = `${BAND_NAMES[c.rules.difficulty]} level · ${devs.length ? devs.join(', ') : 'No device linked'}`
      return listRow({ title: c.nickname, sub, lead: monogram(c.nickname, c.avatar, 40), href: `#child/${c.id}` })
    })
    const p = session.profile()
    host.innerHTML =
      header('Family', button({ label: 'Add a child', size: 'S', icon: Plus, attrs: { 'data-add-child': '' } })) +
      list(rows, { label: 'Children' }) +
      `<section class="section">${sectionHeader({ title: 'Family settings' })}` +
      list([
        listRow({ title: 'Your name', sub: 'What your kids see when they ask for time', value: p.displayName || 'Not set', lead: iconSquare(Users, { size: 40, iconSize: 24 }), action: true, attrs: { 'data-name': '' } }),
        listRow({ title: 'Time zone', sub: 'Play hours, bedtime and the daily limit follow it', value: p.timezone.replace(/_/g, ' '), lead: iconSquare(Clock, { size: 40, iconSize: 24 }), action: true, attrs: { 'data-tz': '' } }),
        listRow({ title: 'Settings', sub: 'Account, appearance, teaching tools, privacy', lead: iconSquare(Settings, { size: 40, iconSize: 24 }), href: '#settings' }),
      ]) +
      `</section>`
  }
  const key = () => (session.store.today ?? []).map((c) => `${c.id}:${c.nickname}:${c.avatar}:${c.rules.difficulty}:${c.status === 'no_device'}`).join('|')
  let last = key()
  void draw()
  scope.add(
    session.store.on((e) => {
      if (e.type !== 'today' || key() === last) return
      last = key()
      void draw()
    }),
  )
  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-add-child]')) openAddChild(session, (id) => void session.store.refresh().then(() => session.go(`#child/${id}/devices`)))
    if (t.closest('[data-name]')) openNameSheet(session, () => void draw())
    if (t.closest('[data-tz]')) void changeTimezone(session, scope, () => void draw())
  })
}

export const mountFamily: Mount = (host, session, route, scope) => {
  whenFamily(host, session, scope, () => drawFamily(host, session, route, scope))
}
