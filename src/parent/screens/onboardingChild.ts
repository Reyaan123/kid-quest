/** Onboarding step 1: "Who's going to use Minute Jar?" (P2.2). */
import { button, setBusy } from '../../shared/ui'
import type { Scope } from '../app/scope'
import type { Session } from '../app/session'
import * as api from '../data/api'
import type { ChildRecord } from '../lib/model'
import { bandForGrade } from '../lib/rules'
import { frame, saveProgress } from './onboarding'
import { bindChildForm, childFormMarkup, gradeForBand, nicknameError, type ChildFormValue } from './parts/childForm'

export function mountStepOne(host: HTMLElement, session: Session, existing: ChildRecord | null, scope: Scope): void {
  const start: ChildFormValue = existing
    ? { nickname: existing.nickname, grade: gradeForBand(existing.rules.difficulty), avatar: existing.avatar }
    : { nickname: '', grade: '1', avatar: 'blue' }
  const body =
    `<p class="pp-onb__help ink-2">A first name or nickname is enough. No photos, birthdays or last names.</p>` +
    `<form class="pp-onb__form" data-form novalidate>${childFormMarkup(start, 'onb')}</form>` +
    // A second grown-up joins the existing family instead of adding the child again (API.md 14.7).
    (existing ? '' : `<p class="pp-onb__join">Another grown-up already set up your child? ${button({ label: 'Join their family with a code', variant: 'quiet', href: '#join', flush: true })}</p>`)
  const bar =
    `<p class="pp-onb__error" role="alert" hidden></p>` +
    button({ label: 'Continue', variant: 'primary', size: 'L', block: true, attrs: { 'data-continue': '' } })
  host.innerHTML = frame(1, 'Who’s going to use Minute Jar?', body, bar)
  const formEl = host.querySelector<HTMLElement>('[data-form]') as HTMLElement
  const form = bindChildForm(formEl, scope, start)

  const submit = async (btn: HTMLElement) => {
    if (btn.getAttribute('aria-busy') === 'true') return
    const v = form.get()
    const problem = nicknameError(v.nickname)
    if (problem) {
      form.showError(problem)
      return
    }
    setBusy(btn, true)
    const band = bandForGrade(v.grade)
    const nickname = v.nickname.trim()
    const r = existing
      ? await api.updateChild(existing.id, { nickname, avatar: v.avatar, settings: { ...existing.rules, difficulty: band } })
      : await api.createChild(session.userId, { nickname, avatar: v.avatar, band })
    if (scope.dead) return
    setBusy(btn, false)
    if (!r.ok) {
      const err = host.querySelector<HTMLElement>('.pp-onb__error')
      if (err) {
        err.textContent = r.code === 'network' ? r.error : 'Couldn’t save. Your answers are still here. Try again.'
        err.hidden = false
      }
      return
    }
    const id = existing ? existing.id : (r.data as ChildRecord).id
    saveProgress(session.userId, { childId: id, step: 2 })
    void session.store.refresh()
    session.go('#onboarding/2')
  }

  scope.listen(host, 'click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-continue]')
    if (btn) void submit(btn)
  })
  scope.listen(formEl, 'submit', (e) => {
    e.preventDefault()
    const btn = host.querySelector<HTMLElement>('[data-continue]')
    if (btn) void submit(btn)
  })
  host.querySelector<HTMLInputElement>('[data-nickname]')?.focus()
}
