/**
 * Settings (P13.2, DESIGN 14.13): account, appearance, teaching tools, privacy, sign out and
 * delete account (typed "delete", through the delete-account edge function).
 */
import { supabase } from '../../shared/backend'
import { esc } from '../../shared/dom'
import { LogOut } from 'lucide'
import { Eye, EyeOff, Info, Trash2, icon } from '../../shared/icons'
import { applyTheme, bindRadioGroup, bindSwitch, button, iconButton, list, listRow, openSheet, readThemePref, sectionHeader, segmented, setBusy, showToast, switchRow, textField } from '../../shared/ui'
import type { Mount, Session } from '../app/session'
import * as api from '../data/api'
import { backLink, header } from './common'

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
    if (!save || !input) return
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

function openDeleteSheet(session: Session): void {
  const sheet = openSheet({
    title: 'Delete your account?',
    body:
      `<p class="sheet__line">Type delete to remove your account, your children’s profiles and all their history. This can’t be undone.</p>` +
      textField({ label: 'Type delete to confirm', name: 'confirm', autocomplete: 'off', attrs: { autocapitalize: 'off', spellcheck: 'false' } }) +
      `<p class="pp-sheet-error" role="alert" hidden></p>` +
      `<div class="btn-stack btn-stack--row sheet__actions">` +
      button({ label: 'Delete everything', variant: 'danger', size: 'L', block: 'phone', disabled: true, attrs: { 'data-delete-go': '' } }) +
      button({ label: 'Keep my account', variant: 'secondary', size: 'L', block: 'phone', attrs: { 'data-sheet-close': '' } }) +
      `</div>`,
  })
  const input = sheet.body.querySelector<HTMLInputElement>('input[name="confirm"]')
  const go = sheet.body.querySelector<HTMLElement>('[data-delete-go]')
  input?.addEventListener('input', () => {
    if (input.value.trim().toLowerCase() === 'delete') go?.removeAttribute('aria-disabled')
    else go?.setAttribute('aria-disabled', 'true')
  })
  go?.addEventListener('click', async () => {
    if (input?.value.trim().toLowerCase() !== 'delete') return
    setBusy(go, true)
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
    await session.signOut()
  })
}

const PRIVACY = [
  'Children are a nickname, a colour and a grade level. No last names, birthdays, photos, email, voice or location.',
  'Children can’t type anything that is sent to the server except the code that links their device. Requests use a fixed list of reasons.',
  'For each practice set we keep the subject, the score, the minutes and each question with the answer given. Question details are deleted after 120 days.',
  'You are an email address, the name your kids see and your time zone.',
  'No ads, no analytics, no tracking and no third-party scripts. Fonts are stored with the app.',
  'The only other services contacted are your family’s Minute Jar server, YouTube thumbnails on screens that show videos, the YouTube player after your child taps a video, and YouTube’s title lookup when you paste a link.',
  'Removing a child deletes all of their history. Deleting your account deletes everything you own.',
]

function privacyPage(): string {
  return backLink('Settings', '#settings') + header('Privacy') + `<ul class="pp-bullets">${PRIVACY.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`
}

export const mountSettings: Mount = (host, session, route, scope) => {
  if (route.name !== 'settings') return
  if (route.privacy) {
    host.innerHTML = privacyPage()
    return
  }
  const p = session.profile()
  host.innerHTML =
    header('Settings') +
    `<section class="section">${sectionHeader({ title: 'Account' })}` +
    list([
      listRow({ title: 'Email', value: session.demo ? 'Demo account' : session.email }),
      listRow({ title: 'Change password', action: true, chevron: true, attrs: { 'data-password': '' } }),
    ]) +
    `</section>` +
    `<section class="section">${sectionHeader({ title: 'Appearance', id: 'appearance-label' })}` +
    segmented({ labelledBy: 'appearance-label', value: readThemePref(), options: [{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], className: 'pp-theme' }) +
    `<p class="field__help">Saved on this device only.</p></section>` +
    `<section class="section">${sectionHeader({ title: 'Teaching' })}` +
    `<div class="list-row" data-teaching>${switchRow({ id: 'teaching', label: 'Show teaching tools', checked: p.teaching, help: 'Adds a Classes tab where you can share a class code and add reading lessons.' })}</div></section>` +
    `<section class="section">${sectionHeader({ title: 'Privacy' })}` +
    list([listRow({ title: 'What Minute Jar stores', sub: 'In plain words', lead: icon(Info, { size: 24 }), href: '#settings/privacy' })]) +
    `</section>` +
    `<section class="section pp-account-actions">` +
    button({ label: 'Sign out', variant: 'quiet', icon: LogOut, flush: true, attrs: { 'data-signout': '' } }) +
    button({ label: 'Delete my account and all data', variant: 'danger-quiet', icon: Trash2, flush: true, attrs: { 'data-delete': '' } }) +
    `</section>`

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
        showToast(on ? 'Teaching tools are on. Classes is in the menu.' : 'Teaching tools are off.')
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
    const out = t.closest<HTMLElement>('[data-signout]')
    if (out) {
      setBusy(out, true)
      void session.signOut()
    }
  })
}

