/** Family (P13.1, DESIGN 14.13): the children, add a child, your name and the family time zone. */
import { esc } from '../../shared/dom'
import { Clock, Plus, Settings } from '../../shared/icons'
import { User } from 'lucide'
import { bindSwitch, button, iconSquare, list, listRow, monogram, openSheet, sectionFooter, sectionLabel, setBusy, showToast, switchRow, textField } from '../../shared/ui'
import { createScope, type Scope } from '../app/scope'
import type { Mount, Session } from '../app/session'
import * as api from '../data/api'
import { BAND_NAMES, bandForGrade, rulesSummary, withPlayDefaults } from '../lib/rules'
import { DEFAULT_RULES } from '../lib/mappers'
import { hasFeature, onlyMember } from '../lib/access'
import type { ChildToday } from '../lib/model'
import { header, whenFamily } from './common'
import { mountGrownups } from './parts/grownups'
import { bindChildForm, childFormMarkup, nicknameError } from './parts/childForm'
import { pickTimeZone, tzFriendly } from './parts/tzSheet'

function openAddChild(session: Session, onAdded: (id: string) => void): void {
  const sc = createScope()
  const first = session.store.today?.[0]
  const inherit = first
    ? `<ul class="list pp-sheet-list" role="list"><li><div class="list-row" data-inherit>${switchRow({ id: 'add-inherit', label: `Same rules and schedule as ${first.nickname}`, checked: true })}</div></li></ul>` +
      sectionFooter(`${rulesSummary(first.rules, first.schedule, session.clock().h24)}. You can change it on the new child’s page.`)
    : ''
  let copy = Boolean(first)
  const sheet = openSheet({
    title: 'Add a child',
    body:
      `<form data-form novalidate>${childFormMarkup({ nickname: '', grade: '1', avatar: 'teal' }, 'add')}</form>` +
      inherit +
      `<p class="pp-sheet-error" role="alert" hidden></p>` +
      `<div class="sheet__actions">${button({ label: 'Add child', variant: 'primary', size: 'L', block: true, attrs: { 'data-add-go': '' } })}</div>`,
    onClose: () => sc.destroy(),
  })
  const form = bindChildForm(sheet.body, sc, { nickname: '', grade: '1', avatar: 'teal' })
  const inheritRow = sheet.body.querySelector<HTMLElement>('[data-inherit]')
  if (inheritRow) sc.add(bindSwitch(inheritRow, (on) => (copy = on)))
  const go = sheet.body.querySelector<HTMLElement>('[data-add-go]')
  const submit = async () => {
    if (!go || go.getAttribute('aria-busy') === 'true') return
    const v = form.get()
    const problem = nicknameError(v.nickname)
    if (problem) return form.showError(problem)
    setBusy(go, true)
    const band = bandForGrade(v.grade)
    // Critique M5: a second child gets the first child's rules and schedule unless the parent says no.
    const from = copy && first ? { rules: { ...first.rules, difficulty: band }, schedule: first.schedule } : { rules: withPlayDefaults({ ...DEFAULT_RULES, difficulty: band }, first?.features ?? []) }
    const r = await api.createChild(session.userId, { nickname: v.nickname.trim(), avatar: v.avatar, band, ...from })
    setBusy(go, false)
    if (!r.ok) {
      const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
      if (err) {
        err.textContent = r.code === 'network' || r.code === 'too_many_children' ? r.error : 'Couldn’t add this child. Try again.'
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
  showToast(`Times now follow ${tzFriendly(picked)}.`)
  void session.store.refresh()
  onSaved()
}

/** Critique M8: true for every role. The child sees who answered or gave when the server sends names (API.md 15.7). */
function nameLine(children: readonly ChildToday[]): string {
  if (children.some((c) => hasFeature(c, 'jar_events'))) return 'The children see your name next to your answers and the minutes you give.'
  return onlyMember(children) ? 'Your answers reach the children. Their screen may show the name of the grown-up who added them.' : 'Your kids see your name when they ask for time.'
}

const drawFamily: Mount = (outer, session, _route, scope) => {
  outer.innerHTML = `<div data-family-main></div><div class="pp-family-part" data-grownups></div><div class="pp-family-part" data-family-end></div>`
  const host = outer.querySelector<HTMLElement>('[data-family-main]') as HTMLElement
  const end = outer.querySelector<HTMLElement>('[data-family-end]') as HTMLElement
  end.innerHTML = `<section class="section">${list([listRow({ title: 'Settings', sub: 'Account, appearance, help and privacy', lead: iconSquare(Settings), href: '#settings' })])}</section>`
  const grownups = outer.querySelector<HTMLElement>('[data-grownups]') as HTMLElement
  if (hasFeature(session.store.today?.[0], 'family_members')) mountGrownups(grownups, session, scope)
  const draw = async () => {
    const children = session.store.today ?? []
    const devices = await api.listAllDevices()
    if (scope.dead) return
    const deviceOf = (id: string) => (devices.ok ? devices.data.filter((d) => d.childId === id).map((d) => d.label) : [])
    const rows = children.map((c) => {
      const devs = deviceOf(c.id)
      const sub = `Grades ${BAND_NAMES[c.rules.difficulty]} · ${devs.length ? devs.join(', ') : 'No device linked'}`
      return listRow({ title: c.nickname, sub, lead: monogram(c.nickname, c.avatar, 40), href: `#child/${c.id}` })
    })
    const p = session.profile()
    // A grown-up who only helps in someone else's family doesn't add children to it.
    const add = onlyMember(children) ? '' : button({ label: 'Add a child', size: 'S', variant: 'gray', icon: Plus, attrs: { 'data-add-child': '' } })
    host.innerHTML =
      header('Family', add) +
      sectionLabel('Children') +
      list(rows, { label: 'Children' }) +
      `<section class="section">${sectionLabel('Family')}` +
      list([
        listRow({ title: 'Your name', value: p.displayName || 'Not set', lead: iconSquare(User), action: true, chevron: true, attrs: { 'data-name': '' } }),
        listRow({ title: 'Time zone', value: tzFriendly(p.timezone).split(' · ')[0] ?? '', lead: iconSquare(Clock), action: true, chevron: true, attrs: { 'data-tz': '' } }),
      ]) +
      sectionFooter(`${nameLine(children)} Play hours, bedtime and the daily limits follow the time zone.`) +
      `</section>`
  }
  const key = () => (session.store.today ?? []).map((c) => `${c.id}:${c.nickname}:${c.avatar}:${c.rules.difficulty}:${c.status === 'no_device'}:${c.role}`).join('|')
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
