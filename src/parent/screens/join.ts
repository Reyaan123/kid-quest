/**
 * Join a family (#join, #join/CODE; API.md 14.7): accept another grown-up's invite code. Reached
 * from a shared link, from onboarding ("Joining someone's family?") and from Settings.
 * A grown-up who joins before setting up a family of their own skips onboarding.
 */
import { esc } from '../../shared/dom'
import { Check, icon } from '../../shared/icons'
import { bindCodeInput, button, codeField, list, listRow, setBusy } from '../../shared/ui'
import { forgetInvite, pendingInvite } from '../app/invite'
import type { Mount, Session } from '../app/session'
import * as api from '../data/api'
import { ROLE_NAMES, roleLine } from '../lib/access'
import { cleanCode } from '../lib/route'
import { backLink, header } from './common'

function joinedScreen(host: HTMLElement, session: Session, joined: api.Joined): void {
  const theirs = (session.store.today ?? []).filter((c) => c.role !== 'owner')
  const children = theirs.map((c) => c.nickname)
  const kids = children.length ? `You can now see ${children.join(' and ')} on Today.` : 'Their children show up on Today.'
  host.innerHTML =
    `<div class="pp-done"><span class="pp-done__mark">${icon(Check, { size: 32 })}</span>` +
    `<h1 tabindex="-1">You joined ${esc(joined.ownerName)}’s family</h1>` +
    `<p>${esc(kids)}</p>` +
    list([listRow({ title: ROLE_NAMES[joined.role], sub: roleLine(joined.role, theirs[0]?.features ?? []) })]) +
    button({ label: 'Go to Today', variant: 'primary', size: 'L', block: true, href: '#today' }) +
    `</div>`
  host.querySelector<HTMLElement>('h1')?.focus()
}

export const mountJoin: Mount = (host, session, route, scope) => {
  if (route.name !== 'join') return
  const fresh = !session.profile().onboarded
  if (fresh) {
    // Not set up yet: no tab bar, like onboarding.
    document.documentElement.classList.add('pp-onboarding')
    scope.add(() => document.documentElement.classList.remove('pp-onboarding'))
  }
  const start = route.code ?? pendingInvite() ?? ''
  host.innerHTML =
    (fresh ? '' : backLink('Settings', '#settings')) +
    header('Join a family') +
    `<p class="pp-join__lede">Another grown-up can share their family with you. Type the 8-character code they sent, or open their link on this device.</p>` +
    `<form class="pp-join stack" novalidate data-join-form>` +
    codeField({ label: 'Invite code', name: 'invite-code', value: start }) +
    `<p class="pp-sheet-error" role="alert" hidden></p>` +
    button({ label: 'Join family', variant: 'primary', size: 'L', block: true, type: 'submit', attrs: { 'data-join-go': '' } }) +
    `</form>` +
    `<p class="pp-join__foot">Codes work once and run out after 24 hours. You can leave the family any time in Family.</p>` +
    (fresh ? `<p class="pp-join__alt">${button({ label: 'Set up my own family instead', variant: 'quiet', href: '#onboarding/1', flush: true })}</p>` : '')

  const input = host.querySelector<HTMLInputElement>('input[name="invite-code"]')
  const go = host.querySelector<HTMLElement>('[data-join-go]')
  const err = host.querySelector<HTMLElement>('.pp-sheet-error')
  const showErr = (text: string) => {
    if (!err) return
    err.textContent = text
    err.hidden = false
    input?.setAttribute('aria-invalid', 'true')
    input?.focus()
  }

  const submit = async () => {
    if (!go || go.getAttribute('aria-busy') === 'true') return
    if (joined) {
      setBusy(go, true)
      return finishJoin()
    }
    const code = cleanCode(input?.value)
    if (!code) return showErr('Invite codes have 8 letters and numbers. Check the code you were sent.')
    if (!session.store.online) return showErr('You’re offline. Connect to join.')
    if (err) err.hidden = true
    input?.removeAttribute('aria-invalid')
    setBusy(go, true)
    const r = await api.acceptInvite(code)
    if (scope.dead) return
    if (!r.ok) {
      setBusy(go, false)
      // Only a network blip or the rate limit is worth retrying with the same stored code.
      if (r.code !== 'network' && r.code !== 'rate_limited') forgetInvite()
      if (r.code === 'already_member') {
        await session.store.refresh()
        if (scope.dead) return
      }
      return showErr(r.error)
    }
    forgetInvite()
    joined = r.data
    await finishJoin()
  }

  let joined: api.Joined | null = null
  /** Mark a new account as set up (it joined instead of onboarding), then show the result. */
  const finishJoin = async () => {
    if (!joined || !go) return
    if (fresh && !session.profile().onboarded) {
      const done = await api.updateProfile(session.userId, { onboarded: true })
      if (scope.dead) return
      if (!done.ok) {
        setBusy(go, false)
        return showErr('You joined, but we couldn’t finish setting up. Check your connection and tap Join family again.')
      }
      session.setProfile({ ...session.profile(), onboarded: true })
    }
    history.replaceState(null, '', '#join')
    await session.store.refresh()
    if (scope.dead) return
    document.documentElement.classList.remove('pp-onboarding')
    joinedScreen(host, session, joined)
  }

  if (input) scope.add(bindCodeInput(input, 8, () => undefined))
  scope.listen(host, 'submit', (e) => {
    e.preventDefault()
    void submit()
  })
  if (!start) input?.focus()
}
