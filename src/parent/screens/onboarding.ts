/**
 * First-run onboarding (P2, DESIGN 14.3): add your child, set the deal, link the device.
 * Resumes at the first incomplete step; leaving step 3 either way sets profiles.onboarded.
 */
import { esc } from '../../shared/dom'
import { ChevronLeft } from '../../shared/icons'
import { button, iconButton, setBusy, stepSegments } from '../../shared/ui'
import type { Scope } from '../app/scope'
import type { Mount, Session } from '../app/session'
import * as api from '../data/api'
import type { ChildRecord } from '../lib/model'
import { mountLinkPanel } from './parts/linkDevice'
import { mountStepOne } from './onboardingChild'
import { mountStepTwo } from './onboardingDeal'

interface Progress {
  readonly childId: string
  readonly step: 1 | 2 | 3
}

const key = (uid: string) => `mj.onboarding.${uid}`

export function readProgress(uid: string): Progress | null {
  try {
    const p = JSON.parse(localStorage.getItem(key(uid)) ?? 'null') as Progress | null
    return p && typeof p.childId === 'string' && [1, 2, 3].includes(p.step) ? p : null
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

/** Frame: back button (steps 2-3), "Step 2 of 3", segments, then the step body and its sticky bar. */
export function frame(step: 1 | 2 | 3, title: string, body: string, bar: string): string {
  const back = step > 1 ? iconButton({ icon: ChevronLeft, label: 'Back', attrs: { 'data-back': String(step - 1) } }) : ''
  return (
    `<div class="pp-onb">` +
    `<div class="pp-onb__top">${back}<span class="t-label ink-2">Step ${step} of 3</span>${stepSegments(3, step)}</div>` +
    `<h1 class="t-title pp-onb__title" tabindex="-1">${esc(title)}</h1>${body}` +
    `<div class="sticky-bar sticky-bar--bare pp-onb__bar">${bar}</div></div>`
  )
}

async function finish(session: Session): Promise<boolean> {
  const r = await api.updateProfile(session.userId, { onboarded: true })
  if (!r.ok) return false
  session.setProfile({ ...session.profile(), onboarded: true })
  saveProgress(session.userId, null)
  session.refreshShell()
  return true
}

function mountStepThree(host: HTMLElement, session: Session, child: ChildRecord, scope: Scope): void {
  const bar =
    `<p class="pp-onb__error" role="alert" hidden></p>` +
    button({ label: 'Waiting for the device…', variant: 'primary', size: 'L', block: true, disabled: true, describedBy: 'onb-wait', attrs: { 'data-go': '' } }) +
    `<span class="visually-hidden" id="onb-wait">Link the device first, or choose “I’ll do this later”.</span>` +
    button({ label: 'I’ll do this later', variant: 'quiet', block: true, attrs: { 'data-later': '' } })
  host.innerHTML = frame(3, `Link ${child.nickname}’s device`, `<div data-link></div>`, bar)
  const panel = mountLinkPanel(host.querySelector<HTMLElement>('[data-link]') as HTMLElement, session, child.id, child.nickname, scope)
  const go = host.querySelector<HTMLElement>('[data-go]')
  void panel.linked.then(() => {
    if (scope.dead || !go) return
    go.removeAttribute('aria-disabled')
    go.removeAttribute('aria-describedby')
    const label = go.querySelector('.btn__label')
    if (label) label.textContent = 'Go to Today'
  })
  const leave = async (btn: HTMLElement) => {
    setBusy(btn, true)
    const ok = await finish(session)
    if (scope.dead) return
    setBusy(btn, false)
    if (ok) session.go('#today')
    else {
      const err = host.querySelector<HTMLElement>('.pp-onb__error')
      if (err) {
        err.textContent = 'Couldn’t save. Check your connection and try again.'
        err.hidden = false
      }
    }
  }
  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    const btn = t.closest<HTMLElement>('[data-go], [data-later]')
    if (btn && btn.getAttribute('aria-disabled') !== 'true') void leave(btn)
  })
}

async function currentChild(session: Session): Promise<ChildRecord | null> {
  const progress = readProgress(session.userId)
  const list = await api.listChildren()
  if (!list.ok) return null
  return list.data.find((c) => c.id === progress?.childId) ?? list.data[0] ?? null
}

export const mountOnboarding: Mount = (host, session, route, scope) => {
  if (route.name !== 'onboarding') return
  if (session.profile().onboarded) {
    session.go('#today')
    return
  }
  document.documentElement.classList.add('pp-onboarding')
  scope.add(() => document.documentElement.classList.remove('pp-onboarding'))
  scope.listen(host, 'click', (e) => {
    const back = (e.target as HTMLElement).closest<HTMLElement>('[data-back]')
    if (back) session.go(`#onboarding/${back.dataset.back}`)
  })
  void (async () => {
    const child = await currentChild(session)
    if (scope.dead) return
    const progress = readProgress(session.userId)
    const reached = child ? Math.max(progress?.childId === child.id ? progress.step : 2, 2) : 1
    const step = Math.min(route.step, reached) as 1 | 2 | 3
    if (step !== route.step) {
      history.replaceState(null, '', `#onboarding/${step}`)
    }
    if (step === 1 || !child) mountStepOne(host, session, child, scope)
    else if (step === 2) mountStepTwo(host, session, child, scope)
    else mountStepThree(host, session, child, scope)
    host.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  })()
}
