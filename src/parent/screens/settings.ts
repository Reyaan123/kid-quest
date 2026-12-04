/**
 * Settings (P13.2, DESIGN 14.13, v2): account, appearance, teaching tools, help, privacy, your
 * data, sign out and delete account (typed "delete", through the delete-account edge function,
 * with a summary of what was removed afterwards).
 */
import { supabase } from '../../shared/backend'
import { esc } from '../../shared/dom'
import { CircleHelp, Download, LockKeyhole, UserPlus } from 'lucide'
import { Eye, EyeOff, School, icon } from '../../shared/icons'
import { applyTheme, bindRadioGroup, bindSwitch, button, iconButton, iconSquare, list, listRow, openSheet, readThemePref, sectionFooter, sectionLabel, segmented, setBusy, showToast, switchRow, textField } from '../../shared/ui'
import type { Mount, Session } from '../app/session'
import { isAppleMobile } from '../app/push'
import * as api from '../data/api'
import { localDay } from '../lib/format'
import { CONTACT, OPERATOR, PRIVACY, hasContactEmail } from '../lib/privacy'
import { hasFeature, onlyMember } from '../lib/access'
import { rememberDeleted } from './auth'
import { mountPushSettings } from './parts/pushCard'
import { backLink, header, plural } from './common'

let focusTeachingSwitch = false

function sheetError(body: HTMLElement, text: string): void {
  const el = body.querySelector<HTMLElement>('.pp-sheet-error')
  if (el) ((el.textContent = text), (el.hidden = false))
}

function openPasswordSheet(): void {
  const sheet = openSheet({
    title: 'Change password',
    body:
      textField({ label: 'New password', name: 'pw', type: 'password', autocomplete: 'new-password', help: 'At least 8 characters.', trailing: iconButton({ icon: Eye, label: 'Show password', attrs: { 'data-reveal': '' } }) }) +
      `<p class="pp-sheet-error" role="alert" hidden></p>` +
      `<div class="sheet__actions">${button({ label: 'Save password', variant: 'primary', size: 'L', block: true, attrs: { 'data-save-pw': '' } })}</div>`,
  })
  const input = sheet.body.querySelector<HTMLInputElement>('input[name="pw"]')
  sheet.body.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement
    const reveal = t.closest<HTMLElement>('[data-reveal]')
    if (reveal && input) {
      const show = input.type === 'password'
      input.type = show ? 'text' : 'password'
      reveal.setAttribute('aria-label', show ? 'Hide password' : 'Show password')
      reveal.innerHTML = icon(show ? EyeOff : Eye, { size: 20 })
    }
    const save = t.closest<HTMLElement>('[data-save-pw]')
    if (!save || !input || save.getAttribute('aria-busy') === 'true') return
    if (input.value.length < 8) return sheetError(sheet.body, 'Use at least 8 characters.')
    const db = supabase()
    if (!db) return
    setBusy(save, true)
    const { error } = await db.auth.updateUser({ password: input.value })
    setBusy(save, false)
    if (error) return sheetError(sheet.body, /same/i.test(error.message) ? 'That’s your current password. Choose a new one.' : 'Couldn’t change the password. Try again.')
    await sheet.close()
    showToast('Password changed.')
  })
}

/**
 * After the server deleted everything (critique M14): the receipt is kept for the signed-out
 * screen, then the session ends at once, so nothing about the family stays in memory and Back
 * can't bring it back. The auth screen shows the receipt until Done.
 */
async function finishDeleted(session: Session, removed: { children: number; devices: number }): Promise<void> {
  const lines = [
    'Your account and sign-in',
    removed.children ? `${plural(removed.children, 'child', 'children')} and all of their history` : 'No children were set up',
    removed.devices ? `${plural(removed.devices, 'linked device', 'linked devices')} (they go back to the link screen)` : 'No linked devices',
  ]
  rememberDeleted(lines)
  await session.signOut()
}

function openDeleteSheet(session: Session): void {
  const sheet = openSheet({
    title: 'Delete your account?',
    body:
      `<p class="sheet__line">${esc(deleteLine(session))} This can’t be undone.</p>` +
      textField({ label: 'Type delete to confirm', name: 'confirm', autocomplete: 'off', attrs: { autocapitalize: 'off', spellcheck: 'false' } }) +
      `<p class="pp-sheet-error" role="alert" hidden></p>` +
      `<div class="btn-stack btn-stack--row sheet__actions">` +
      button({ label: 'Delete everything', variant: 'danger', size: 'L', block: 'phone', disabled: true, attrs: { 'data-delete-go': '' } }) +
      button({ label: 'Keep my account', variant: 'gray', size: 'L', block: 'phone', attrs: { 'data-sheet-close': '' } }) +
      `</div>`,
  })
  const input = sheet.body.querySelector<HTMLInputElement>('input[name="confirm"]')
  const go = sheet.body.querySelector<HTMLElement>('[data-delete-go]')
  input?.addEventListener('input', () => {
    if (input.value.trim().toLowerCase() === 'delete') go?.removeAttribute('aria-disabled')
    else go?.setAttribute('aria-disabled', 'true')
  })
  go?.addEventListener('click', async () => {
    if (input?.value.trim().toLowerCase() !== 'delete' || go.getAttribute('aria-busy') === 'true') return
    setBusy(go, true)
    const devices = await api.listAllDevices()
    const removed = { children: session.store.today?.length ?? 0, devices: devices.ok ? devices.data.length : 0 }
    const r = await api.deleteAccount()
    if (!r.ok) {
      setBusy(go, false)
      return sheetError(sheet.body, 'Couldn’t delete your account just now. Try again in a few minutes.')
    }
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith('mj.') || k.startsWith('kidquest.auth.grownup')) localStorage.removeItem(k)
    } catch {
      /* nothing stored */
    }
    await sheet.close()
    await finishDeleted(session, removed)
  })
}

async function downloadData(btn: HTMLElement, session: Session): Promise<void> {
  if (btn.getAttribute('aria-busy') === 'true') return
  setBusy(btn, true)
  const r = await api.exportFamily(session.userId, hasFeature(session.store.today?.[0], 'export_family'))
  setBusy(btn, false)
  if (!r.ok) {
    showToast(r.error)
    return
  }
  // Critique L18: the file includes the email address the privacy notice says is kept.
  const data = { ...r.data, account_email: session.demo ? null : session.email }
  const name = `minute-jar-${localDay(new Date(), session.clock().tz)}.json`
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  // In a Home Screen app on iPhone a download link does nothing visible: hand the file to the share sheet instead.
  const file = typeof File === 'function' ? new File([blob], name, { type: 'application/json' }) : null
  if (file && isAppleMobile() && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Minute Jar data' })
      showToast('Your family’s data is ready to save.')
      return
    } catch (err) {
      // Closing the share sheet is a choice. Anything else (the tap's permission ran out while the
      // file was fetched, for example) falls through to the download link below.
      if (err instanceof DOMException && err.name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  showToast('Saved your family’s data as a file. If nothing appeared, your browser blocked the download.')
}

/** Critique M15: a helper in someone else's family deletes only their own account. */
const helperOnly = (session: Session): boolean => onlyMember(session.store.today ?? [])

function deleteLine(session: Session): string {
  return helperOnly(session)
    ? 'Type delete to remove your account. The family you help in is not affected: its children, history and rules stay with the grown-up who added them.'
    : 'Type delete to remove your account, your children’s profiles and all their history.'
}

function deleteFooter(session: Session): string {
  return helperOnly(session)
    ? 'Removes your account. The family you help in, and its children, are not affected.'
    : 'Removes your account, your children’s profiles and all their history at once.'
}

function privacyPage(): string {
  return (
    backLink('Settings', '#settings') +
    header('Privacy') +
    PRIVACY.map((g, i) => `<section class="section${i === 0 ? ' pp-first' : ''}">${sectionLabel(g.title)}<ul class="list" role="list">${g.items.map((t) => `<li><p class="pp-cell">${esc(t)}</p></li>`).join('')}</ul></section>`).join('') +
    `<section class="section">${list([contactRow('Write about your family’s data')])}</section>`
  )
}

/** The private contact (critique H6): an email link once the owner filled it in, plain text before that. */
function contactRow(title: string): string {
  return hasContactEmail() ? listRow({ title, value: CONTACT.label, href: CONTACT.href, chevron: false }) : listRow({ title, value: OPERATOR.email })
}

const HELP: readonly (readonly [string, string])[] = [
  ['What’s a set?', 'Five short questions in math, words, reading or logic, about 3 minutes. Passing one adds minutes to the jar. You choose how many questions, the pass mark and the minutes in Rules.'],
  ['What’s the difference between “earned” and “in the jar”?', 'Earned is what practice added today; it stops at “most earned per day”. The jar is what is left to spend, including minutes saved from earlier days and minutes you gave.'],
  ['What happens at bedtime?', 'Everything closes, practice too, until the morning time you set. Outside play hours only videos and games close; practice stays open.'],
  ['Why did a request disappear?', 'Requests run out after 10 minutes if nobody answers. Today shows the ones you missed, and Requests lists every answer from the last 30 days.'],
  ['How do I stop my child leaving the app?', 'Minute Jar only controls itself. Use Screen Time or Guided Access on iPhone and iPad, or App pinning on Android. The steps are on each child’s Devices page.'],
  ['Who can see my family’s data?', `You, any grown-up you invite in Family, and ${OPERATOR.name}, who runs Minute Jar, only when needed to keep it working or to answer you. Children are a nickname, a color and a grade. There are no ads, no analytics and no tracking. Privacy has the details.`],
  ['How do requests reach me?', 'Turn on notifications in Settings. On iPhone and iPad, add Minute Jar to your Home Screen first. You can also choose what happens when you can’t answer in 10 minutes, in each child’s Rules.'],
]

function helpPage(): string {
  return (
    backLink('Settings', '#settings') +
    header('How Minute Jar works') +
    `<ul class="list" role="list">${HELP.map(([q, a]) => `<li><div class="pp-cell"><p class="pp-qa__q">${esc(q)}</p><p class="pp-qa__a">${esc(a)}</p></div></li>`).join('')}</ul>` +
    `<section class="section">${list([contactRow('Ask a question')])}</section>`
  )
}

export const mountSettings: Mount = (host, session, route, scope) => {
  if (route.name !== 'settings') return
  if (route.page === 'privacy') {
    host.innerHTML = privacyPage()
    return
  }
  if (route.page === 'help') {
    host.innerHTML = helpPage()
    return
  }
  const p = session.profile()
  const children = session.store.today ?? []
  // Export is the owner's (API.md 14.7): a grown-up who only helps in another family has nothing of their own to export.
  const exportRow = onlyMember(children)
    ? []
    : [listRow({ title: 'Download my data', sub: 'Everything Minute Jar keeps about your family, as one file', lead: iconSquare(Download), action: true, attrs: { 'data-export': '' } })]
  const joinGroup =
    children.length === 0 || hasFeature(children[0], 'family_members')
      ? `<section class="section pp-group">${sectionLabel('Family sharing')}` +
        list([listRow({ title: 'Join a family', sub: 'Use an invite code from another grown-up', lead: iconSquare(UserPlus), href: '#join' })]) +
        (onlyMember(children) ? '' : sectionFooter('To invite someone to your family, go to Family.')) +
        `</section>`
      : ''
  host.innerHTML =
    `<div class="pp-phone-only">${backLink('Family', '#family')}</div>` +
    header('Settings') +
    `<section class="pp-group">${sectionLabel('Account')}` +
    list([
      listRow({ title: 'Email', value: session.demo ? 'Demo account' : session.email }),
      listRow({ title: 'Change password', action: true, chevron: true, attrs: { 'data-password': '' } }),
    ]) +
    `</section>` +
    `<section class="section pp-group">${sectionLabel('Appearance', 'appearance-label')}` +
    `<ul class="list" role="list"><li><div class="list-row">${segmented({ labelledBy: 'appearance-label', value: readThemePref(), options: [{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], className: 'pp-theme' })}</div></li></ul>` +
    sectionFooter('System follows your phone’s light or dark setting. Saved on this device only.') +
    `</section>` +
    `<div data-push-settings></div>` +
    `<section class="section pp-group">${sectionLabel('Help and privacy')}` +
    list([
      listRow({ title: 'How Minute Jar works', lead: iconSquare(CircleHelp), href: '#settings/help' }),
      listRow({ title: 'Privacy', sub: 'What we keep, for how long, and who sees it', lead: iconSquare(LockKeyhole), href: '#settings/privacy' }),
      ...exportRow,
    ]) +
    `</section>` +
    joinGroup +
    `<section class="section pp-group">${sectionLabel('More')}` +
    `<ul class="list" role="list"><li><div class="list-row" data-teaching><span class="list-row__lead">${iconSquare(School)}</span>${switchRow({ id: 'teaching', label: 'Teaching tools', checked: p.teaching })}</div></li></ul>` +
    sectionFooter('For teachers: adds a Classes tab where you can share a class code and add reading lessons. Most families can leave this off.') +
    `</section>` +
    `<section class="section pp-group">` +
    list([listRow({ title: 'Sign out', action: true, className: 'pp-row--link', attrs: { 'data-signout': '' } })]) +
    `</section>` +
    `<section class="section pp-group">` +
    list([listRow({ title: 'Delete my account and all data', action: true, className: 'pp-row--danger', attrs: { 'data-delete': '' } })]) +
    sectionFooter(deleteFooter(session)) +
    `</section>`

  const pushHolder = host.querySelector<HTMLElement>('[data-push-settings]')
  if (pushHolder) mountPushSettings(pushHolder, session, scope)
  const theme = host.querySelector<HTMLElement>('.pp-theme')
  if (theme) scope.add(bindRadioGroup(theme, (v) => applyTheme(v as 'system' | 'light' | 'dark')))
  const teaching = host.querySelector<HTMLElement>('[data-teaching]')
  if (teaching)
    scope.add(
      bindSwitch(teaching, async (on) => {
        const r = await api.updateProfile(session.userId, { teaching: on })
        if (!r.ok) {
          teaching.querySelector('[role="switch"]')?.setAttribute('aria-checked', String(!on))
          showToast(r.error)
          return
        }
        session.setProfile({ ...session.profile(), teaching: on })
        showToast(on ? 'Teaching tools are on. Classes is now a tab.' : 'Teaching tools are off.')
        focusTeachingSwitch = true
        session.refreshShell()
      }),
    )
  if (focusTeachingSwitch) {
    focusTeachingSwitch = false
    host.querySelector<HTMLElement>('#teaching')?.focus()
  }
  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-password]')) openPasswordSheet()
    if (t.closest('[data-delete]')) openDeleteSheet(session)
    const exp = t.closest<HTMLElement>('[data-export]')
    if (exp) void downloadData(exp, session)
    const out = t.closest<HTMLElement>('[data-signout]')
    if (out && out.getAttribute('aria-busy') !== 'true') {
      setBusy(out, true)
      void session.signOut()
    }
  })
}

