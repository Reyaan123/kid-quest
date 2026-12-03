/**
 * First-run onboarding (P2, DESIGN 14.3, critique B1/B3/B4): add your child, set the deal, pick
 * videos, link the device, keep the child inside Minute Jar. Resumes at the first incomplete
 * step; finishing (or skipping) the last step sets profiles.onboarded.
 */
import { esc } from '../../shared/dom'
import { ChevronLeft } from '../../shared/icons'
import { button, iconButton, setBusy, stepSegments } from '../../shared/ui'
import type { Scope } from '../app/scope'
import type { Mount, Session } from '../app/session'
import * as api from '../data/api'
import type { ChildRecord } from '../lib/model'
import { ONBOARDING_STEPS, type OnboardingStep } from '../lib/route'
import { mountLinkPanel } from './parts/linkDevice'
import { showError } from './common'
import { bindLockdown, defaultPlatform, lockdownMarkup, setLockdownDone } from './parts/lockdown'
import { mountStepOne } from './onboardingChild'
import { mountStepTwo } from './onboardingDeal'
import { mountStepVideos } from './onboardingVideos'

interface Progress {
  readonly childId: string
  readonly step: OnboardingStep
}

const key = (uid: string) => `mj.onboarding.${uid}`

export function readProgress(uid: string): Progress | null {
  try {
    const p = JSON.parse(localStorage.getItem(key(uid)) ?? 'null') as Progress | null
    return p && typeof p.childId === 'string' && Number.isInteger(p.step) && p.step >= 1 && p.step <= ONBOARDING_STEPS ? p : null
  } catch {
    return null
  }
}

export function saveProgress(uid: string, p: Progress | null): void {
  try {
    if (p) localStorage.setItem(key(uid), JSON.stringify(p))
    else localStorage.removeItem(key(uid))
  } catch {
    /* the server state still lets us resume at step 2 */
  }
}

/** Frame: back (steps 2+), "Step 2 of 5", segments, then the step body and its bottom bar. */
export function frame(step: OnboardingStep, title: string, body: string, bar: string): string {
  const back = step > 1 ? iconButton({ icon: ChevronLeft, label: 'Back', attrs: { 'data-back': String(step - 1) } }) : ''
  return (
    `<div class="pp-onb">` +
    `<div class="pp-onb__top">${back}<span class="pp-onb__step">Step ${step} of ${ONBOARDING_STEPS}</span>${stepSegments(ONBOARDING_STEPS, step)}</div>` +
    `<h1 class="pp-onb__title" tabindex="-1">${esc(title)}</h1>${body}` +
    `<div class="pp-onb__bar">${bar}</div></div>`
  )
}

export function showStepError(host: HTMLElement, text: string): void {
  const err = host.querySelector<HTMLElement>('.pp-onb__error')
  if (!err) return
  err.textContent = text
  err.hidden = false
}

async function finish(session: Session): Promise<boolean> {
  const r = await api.updateProfile(session.userId, { onboarded: true })
  if (!r.ok) return false
  session.setProfile({ ...session.profile(), onboarded: true })
  saveProgress(session.userId, null)
  session.refreshShell()
  return true
}

function mountStepLink(host: HTMLElement, session: Session, child: ChildRecord, scope: Scope): void {
  const bar =
    `<p class="pp-onb__error" role="alert" hidden></p>` +
    button({ label: 'Waiting for the device…', variant: 'primary', size: 'L', block: true, disabled: true, describedBy: 'onb-wait', attrs: { 'data-next': '' } }) +
    `<span class="visually-hidden" id="onb-wait">Link the device first, or choose “I’ll do this later”.</span>` +
    button({ label: 'I’ll do this later', variant: 'quiet', block: true, attrs: { 'data-later': '' } })
  host.innerHTML = frame(4, `Link ${child.nickname}’s device`, `<div data-link></div>`, bar)
  const panel = mountLinkPanel(host.querySelector<HTMLElement>('[data-link]') as HTMLElement, session, child.id, child.nickname, scope)
  const next = host.querySelector<HTMLElement>('[data-next]')
  void panel.linked.then(() => {
    if (scope.dead || !next) return
    next.removeAttribute('aria-disabled')
    next.removeAttribute('aria-describedby')
    const label = next.querySelector('.btn__label')
    if (label) label.textContent = 'Continue'
    host.querySelector('[data-later]')?.remove()
  })
  const go = () => {
    saveProgress(session.userId, { childId: child.id, step: 5 })
    session.go('#onboarding/5')
  }
  scope.listen(host, 'click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-next], [data-later]')
    if (btn && btn.getAttribute('aria-disabled') !== 'true') go()
  })
}

function mountStepLock(host: HTMLElement, session: Session, child: ChildRecord, scope: Scope): void {
  const body =
    `<p class="pp-onb__help">Minute Jar only controls itself. These two minutes stop ${esc(child.nickname)} from swiping away to YouTube or Safari.</p>` +
    lockdownMarkup(child.nickname, defaultPlatform()) +
    `<p class="section-footer pp-onb__foot">You can find these steps again on ${esc(child.nickname)}’s Devices page.</p>`
  const bar =
    `<p class="pp-onb__error" role="alert" hidden></p>` +
    button({ label: 'I’ve done this', variant: 'primary', size: 'L', block: true, attrs: { 'data-done': '1' } }) +
    button({ label: 'Skip for now', variant: 'quiet', block: true, attrs: { 'data-done': '0' } })
  host.innerHTML = frame(5, `Keep ${child.nickname} inside Minute Jar`, body, bar)
  bindLockdown(host, child.nickname, scope)
  scope.listen(host, 'click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-done]')
    if (!btn || host.querySelector('[data-done][aria-busy="true"]')) return
    setLockdownDone(child.id, btn.dataset.done === '1')
    setBusy(btn, true)
    const ok = await finish(session)
    if (scope.dead) return
    setBusy(btn, false)
    if (ok) session.go('#today')
    else showStepError(host, 'Couldn’t save. Check your connection and try again.')
  })
}

async function currentChild(session: Session): Promise<{ ok: true; child: ChildRecord | null } | { ok: false }> {
  const progress = readProgress(session.userId)
  // Own children only: a grown-up helping in another family can read that family's children too.
  const list = await api.listChildren(session.userId)
  if (!list.ok) return { ok: false }
  return { ok: true, child: list.data.find((c) => c.id === progress?.childId) ?? list.data[0] ?? null }
}

export const mountOnboarding: Mount = (host, session, route, scope) => {
  if (route.name !== 'onboarding') return
  // Set up already, unless the family has no children left (the last one removed, or left a family).
  if (session.profile().onboarded && (session.store.today === null || session.store.today.length > 0)) {
    session.go('#today')
    return
  }
  document.documentElement.classList.add('pp-onboarding')
  scope.add(() => document.documentElement.classList.remove('pp-onboarding'))
  scope.listen(host, 'click', (e) => {
    const back = (e.target as HTMLElement).closest<HTMLElement>('[data-back]')
    if (back) session.go(`#onboarding/${back.dataset.back}`)
  })
  const start = async (): Promise<void> => {
    const found = await currentChild(session)
    if (scope.dead) return
    if (!found.ok) {
      // Never show an empty "add your child" form when we just couldn't load: it would duplicate the child.
      showError(host, 'Couldn’t load your family. Check your connection and try again.', () => void start())
      return
    }
    const child = found.child
    const progress = readProgress(session.userId)
    const reached = child ? Math.max(progress?.childId === child.id ? progress.step : 2, 2) : 1
    const step = Math.min(route.step, reached) as OnboardingStep
    if (step !== route.step) history.replaceState(null, '', `#onboarding/${step}`)
    if (step === 1 || !child) mountStepOne(host, session, child, scope)
    else if (step === 2) mountStepTwo(host, session, child, scope)
    else if (step === 3) mountStepVideos(host, session, child, scope)
    else if (step === 4) mountStepLink(host, session, child, scope)
    else mountStepLock(host, session, child, scope)
    host.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }
  void start()
}
