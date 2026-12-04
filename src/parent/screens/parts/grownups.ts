/**
 * Family -> Grown-ups (API.md 14.7, critique M4): who else helps with the children, invite a
 * second grown-up with full access or "requests only", share the code or link, cancel a code,
 * remove someone, and leave a family you were invited into.
 */
import { esc } from '../../../shared/dom'
import { Check, Copy, Plus, Share, Users, icon } from '../../../shared/icons'
import { bindRadioGroup, button, codeDisplay, groupCode, confirmSheet, iconSquare, list, listRow, monogram, openSheet, sectionFooter, sectionLabel, segmented, setBusy, showToast } from '../../../shared/ui'
import { inviteLink } from '../../app/invite'
import type { Scope } from '../../app/scope'
import type { Session } from '../../app/session'
import * as api from '../../data/api'
import { ROLE_NAMES, ownsFamily, roleLine } from '../../lib/access'
import { addDays, localDay, timeText } from '../../lib/format'
import type { FamilyInfo, FamilyInvite, FamilyMember, MemberRole, Membership } from '../../lib/model'
import { copyText, showError } from '../common'

const MAX_INVITES = 5

/** "until 3:15 pm tomorrow" (codes last 24 hours). */
function untilLine(iso: string, session: Session): string {
  const clock = session.clock()
  const at = timeText(iso, clock.tz, clock.h24)
  const day = localDay(new Date(iso), clock.tz)
  const today = localDay(clock.now, clock.tz)
  return day === today ? `until ${at} today` : day === addDays(today, 1) ? `until ${at} tomorrow` : `until ${at}`
}

const expiresLine = (invite: Pick<FamilyInvite, 'expiresAt'>, session: Session): string => `Works once, ${untilLine(invite.expiresAt, session)}`

/** The code, its link, and Share / Copy. Shared by "Invite" and tapping a waiting code. */
function inviteBody(invite: FamilyInvite, session: Session): string {
  const share = typeof navigator.share === 'function'
  return (
    `<p class="sheet__line">Send this to the other grown-up. They open the link (or type the code in Minute Jar), create an account or sign in, and they’re in.</p>` +
    codeDisplay(invite.code, `<span class="t-small ink-2">${esc(ROLE_NAMES[invite.role])} · ${esc(expiresLine(invite, session))}</span>`) +
    `<div class="btn-stack sheet__actions">` +
    (share ? button({ label: 'Share invite', icon: Share, variant: 'primary', size: 'L', block: true, attrs: { 'data-invite-share': '' } }) : '') +
    button({ label: 'Copy link', icon: Copy, variant: share ? 'secondary' : 'primary', size: 'L', block: true, attrs: { 'data-invite-copy': '' } }) +
    button({ label: 'Cancel this code', variant: 'danger-quiet', block: true, attrs: { 'data-invite-revoke': '' } }) +
    `</div>`
  )
}

/** Wire Share / Copy / Cancel inside an open invite sheet. `onChange` reloads the list. */
function bindInviteActions(sheet: { body: HTMLElement; close(): Promise<void> }, invite: FamilyInvite, onChange: () => void): void {
  const link = inviteLink(invite.code)
  sheet.body.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-invite-share]')) {
      try {
        await navigator.share({ title: 'Minute Jar', text: `Join our family on Minute Jar. Your code is ${invite.code}.`, url: link })
      } catch {
        /* closed the share sheet */
      }
    }
    if (t.closest('[data-invite-copy]')) showToast((await copyText(link)) ? 'Link copied.' : `Couldn’t copy. The code is ${invite.code}.`)
    const revoke = t.closest<HTMLElement>('[data-invite-revoke]')
    if (revoke && revoke.getAttribute('aria-busy') !== 'true') {
      setBusy(revoke, true)
      const r = await api.revokeInvite(invite.code)
      setBusy(revoke, false)
      if (!r.ok && r.code !== 'not_found') {
        showToast(r.error)
        return
      }
      await sheet.close()
      showToast('That code won’t work any more.')
      onChange()
    }
  })
}

const features = (session: Session): readonly string[] => session.store.today?.find((c) => c.role === 'owner')?.features ?? session.store.today?.[0]?.features ?? []

function openInviteSheet(session: Session, onChange: () => void): void {
  let role: MemberRole = 'full'
  const line = (r: MemberRole) => roleLine(r, features(session))
  const sheet = openSheet({
    title: 'Invite a grown-up',
    body:
      `<p class="sheet__line">A partner, grandparent or sitter can answer requests and see how the children are doing on their own phone.</p>` +
      `<section class="pp-group">${sectionLabel('What they can do', 'invite-role')}<div class="pp-sheet-ctl">${segmented({ labelledBy: 'invite-role', value: role, options: [{ value: 'full', label: ROLE_NAMES.full }, { value: 'requests', label: ROLE_NAMES.requests }], className: 'pp-invite-role' })}</div>` +
      `<p class="section-footer" data-role-line>${esc(line(role))}</p></section>` +
      `<p class="pp-sheet-error" role="alert" hidden></p>` +
      `<div class="sheet__actions">${button({ label: 'Create invite code', variant: 'primary', size: 'L', block: true, attrs: { 'data-invite-go': '' } })}</div>`,
  })
  const group = sheet.body.querySelector<HTMLElement>('.pp-invite-role')
  const off = group
    ? bindRadioGroup(group, (v) => {
        role = v === 'requests' ? 'requests' : 'full'
        const el = sheet.body.querySelector<HTMLElement>('[data-role-line]')
        if (el) el.textContent = line(role)
      })
    : () => undefined
  const go = sheet.body.querySelector<HTMLElement>('[data-invite-go]')
  go?.addEventListener('click', async () => {
    if (go.getAttribute('aria-busy') === 'true') return
    setBusy(go, true)
    const r = await api.createInvite(role)
    setBusy(go, false)
    if (!r.ok) {
      const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
      if (err) ((err.textContent = r.error), (err.hidden = false))
      return
    }
    off()
    sheet.setContent(inviteBody(r.data, session), 'Invite code ready')
    bindInviteActions(sheet, r.data, onChange)
    onChange()
  })
}

function openCodeSheet(session: Session, invite: FamilyInvite, onChange: () => void): void {
  const sheet = openSheet({ title: 'Invite code', body: inviteBody(invite, session) })
  bindInviteActions(sheet, invite, onChange)
}

async function removeMember(m: FamilyMember, onChange: () => void): Promise<void> {
  const ok = await confirmSheet({
    title: `Remove ${m.displayName}?`,
    line: `${m.displayName} stops seeing your children and can’t answer their requests any more. Any device codes they made stop working. You can invite them again later.`,
    confirmLabel: 'Remove',
    destructive: true,
  })
  if (!ok) return
  const r = await api.removeMember(m.memberId)
  showToast(r.ok || r.code === 'not_found' ? `Removed ${m.displayName}.` : r.error)
  onChange()
}

/**
 * Tapping a grown-up (critique M9): change what they can do without removing and re-inviting them
 * (servers with `member_roles`), or remove them.
 */
function openMemberSheet(session: Session, m: FamilyMember, onChange: () => void): void {
  const canChange = features(session).includes('member_roles')
  const roles: MemberRole[] = ['full', 'requests']
  const rows = roles
    .map((r) => {
      const on = r === m.role
      return (
        `<li role="none"><button type="button" role="radio" class="list-row list-row--action pp-select" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-role="${r}">` +
        `<span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(ROLE_NAMES[r])}</span><span class="list-row__sub">${esc(roleLine(r, features(session)))}</span></span>` +
        `<span class="list-row__trail pp-select__check">${icon(Check, { size: 20 })}</span></span></button></li>`
      )
    })
    .join('')
  const sheet = openSheet({
    title: m.displayName,
    body:
      (canChange
        ? `<section class="pp-group">${sectionLabel('What they can do', 'member-role')}<div role="radiogroup" aria-labelledby="member-role"><ul class="list" role="none">${rows}</ul></div>` +
          sectionFooter('Changes right away. Switching to Requests only also cancels any device codes they made.') +
          `</section>`
        : `<p class="sheet__line">${esc(ROLE_NAMES[m.role])}. ${esc(roleLine(m.role, features(session)))}</p>`) +
      `<p class="pp-sheet-error" role="alert" hidden></p>` +
      `<section class="section"><ul class="list" role="list"><li>${listRow({ title: `Remove ${m.displayName}`, action: true, className: 'pp-row--danger', attrs: { 'data-member-remove': '' } })}</li></ul></section>`,
  })
  sheet.body.addEventListener('keydown', (e) => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
    const radios = [...sheet.body.querySelectorAll<HTMLElement>('[data-role]')]
    const at = radios.indexOf(e.target as HTMLElement)
    if (at < 0) return
    e.preventDefault()
    const next = radios[(at + (e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? radios.length - 1 : 1)) % radios.length]
    radios.forEach((r) => r.setAttribute('tabindex', r === next ? '0' : '-1'))
    next?.focus()
  })
  sheet.body.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-member-remove]')) {
      await sheet.close()
      void removeMember(m, onChange)
      return
    }
    const pick = t.closest<HTMLElement>('[data-role]')
    if (!pick || pick.getAttribute('aria-busy') === 'true') return
    const role = pick.dataset.role === 'requests' ? 'requests' : 'full'
    if (role === m.role) return
    pick.setAttribute('aria-busy', 'true')
    const r = await api.setMemberRole(session.userId, m.memberId, role)
    pick.removeAttribute('aria-busy')
    if (!r.ok) {
      const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
      if (err) ((err.textContent = r.code === 'not_found' ? `${m.displayName} isn’t in your family any more.` : r.error), (err.hidden = false))
      return
    }
    await sheet.close()
    showToast(`${m.displayName} now has ${ROLE_NAMES[role]}.`)
    onChange()
  })
}

async function leave(session: Session, m: Membership, onChange: () => void): Promise<void> {
  const ok = await confirmSheet({
    title: `Leave ${m.ownerName}’s family?`,
    line: `You stop seeing their children and their requests. ${m.ownerName} can invite you again.`,
    confirmLabel: 'Leave family',
    destructive: true,
  })
  if (!ok) return
  const r = await api.leaveFamily(m.ownerId)
  if (!r.ok && r.code !== 'not_found') {
    showToast(r.error)
    return
  }
  showToast(`You left ${m.ownerName}’s family.`)
  await session.store.refresh()
  onChange()
  if ((session.store.today ?? []).length === 0) session.go('#onboarding/1')
}

function markup(info: FamilyInfo, session: Session): string {
  const children = session.store.today ?? []
  const owner = ownsFamily(children)
  let out = ''
  if (owner) {
    const me = session.profile().displayName || 'You'
    const rows = [
      listRow({ title: `${me} (you)`, sub: 'Added the children · can do everything', lead: monogram(me, 'purple', 32) }),
      ...info.members.map((m) => listRow({ title: m.displayName, sub: ROLE_NAMES[m.role], lead: monogram(m.displayName, 'teal', 32), action: true, chevron: true, attrs: { 'data-member': m.memberId } })),
      ...info.invites.map((i) =>
        listRow({ title: `Invite code ${groupCode(i.code)}`, sub: `${ROLE_NAMES[i.role]} · ${untilLine(i.expiresAt, session)}`, lead: iconSquare(Users), action: true, chevron: true, attrs: { 'data-invite': i.code } }),
      ),
    ]
    if (info.invites.length < MAX_INVITES) rows.push(listRow({ title: 'Invite a grown-up', lead: iconSquare(Plus), action: true, className: 'pp-row--link', attrs: { 'data-invite-new': '' } }))
    out +=
      `<section class="section">${sectionLabel('Grown-ups')}${list(rows, { label: 'Grown-ups' })}` +
      sectionFooter('Grown-ups you invite see Today, Activity and requests for all your children. Tap someone to change what they can do or remove them.') +
      `</section>`
  }
  if (info.memberOf.length) {
    out +=
      `<section class="section">${sectionLabel('Families you help in')}` +
      list(info.memberOf.map((m) => listRow({ title: `${m.ownerName}’s family`, sub: ROLE_NAMES[m.role], lead: monogram(m.ownerName, 'blue', 32), action: true, chevron: true, attrs: { 'data-member-of': m.ownerId } }))) +
      sectionFooter('Tap a family to leave it.') +
      `</section>`
  }
  return out
}

/** Renders into `holder` and keeps it current. Nothing shows on servers without the feature. */
export function mountGrownups(holder: HTMLElement, session: Session, scope: Scope): void {
  let info: FamilyInfo | null = null
  const load = async () => {
    const r = await api.listFamily()
    if (scope.dead) return
    if (!r.ok) {
      showError(holder, 'Couldn’t load the grown-ups in your family. Try again.', () => void load())
      return
    }
    info = r.data
    holder.innerHTML = markup(r.data, session)
  }
  const reload = () => void load()
  scope.listen(holder, 'click', (e) => {
    const t = e.target as HTMLElement
    if (!info) return
    if (!session.store.online && t.closest('[data-invite-new], [data-member], [data-member-of], [data-invite]')) {
      showToast('You’re offline. Connect to change who’s in your family.')
      return
    }
    if (t.closest('[data-invite-new]')) openInviteSheet(session, reload)
    const code = t.closest<HTMLElement>('[data-invite]')?.dataset.invite
    const invite = info.invites.find((i) => i.code === code)
    if (invite) openCodeSheet(session, invite, reload)
    const memberId = t.closest<HTMLElement>('[data-member]')?.dataset.member
    const member = info.members.find((m) => m.memberId === memberId)
    if (member) openMemberSheet(session, member, reload)
    const ownerId = t.closest<HTMLElement>('[data-member-of]')?.dataset.memberOf
    const of = info.memberOf.find((m) => m.ownerId === ownerId)
    if (of) void leave(session, of, reload)
  })
  void load()
}
