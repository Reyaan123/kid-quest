/**
 * Rules and schedule (P5, DESIGN 14.6). Edits are local until "Save changes" in the sticky bar;
 * leaving with unsaved edits asks first. Pass mark <= questions is enforced here (the database
 * doesn't). Offline: read-only with "Connect to save changes".
 */
import { esc } from '../../shared/dom'
import { BookOpen, Calculator, Shapes, SpellCheck, icon, type IconNode } from '../../shared/icons'
import { bindRadioGroup, bindStepper, bindSwitch, button, panel, segmented, sectionLabel, setBusy, showToast, stepper, switchRow } from '../../shared/ui'
import * as api from '../data/api'
import type { Rules, Schedule, Subject } from '../lib/model'
import { BAND_NAMES, SUBJECT_NAMES, enabledSubjects, sameRules, sameSchedule, schedulePreview, validateRules, withQuestions, withSubjects, type RuleErrors } from '../lib/rules'
import type { ChildMount } from './child'
import { backLink, header } from './common'
import { bedtimeMarkup, bindSchedule, showScheduleErrors, windowsMarkup } from './parts/scheduleEditor'

const SUBJECT_ICON: Record<Subject, IconNode> = { math: Calculator, spelling: SpellCheck, reading: BookOpen, patterns: Shapes }
const QUESTIONS = ['3', '5', '8', '10']

function passMarkStepper(rules: Rules): string {
  return stepper({ id: 'rules-pass', label: 'Pass mark', value: rules.passMark, min: 1, max: rules.questionsPerQuest, unit: `of ${rules.questionsPerQuest} right` })
}

function row(label: string, control: string, id = ''): string {
  return `<div class="list-row pp-ctl-row"${id ? ` data-field="${id}"` : ''}><span class="list-row__text"><span class="list-row__title">${esc(label)}</span></span><span class="pp-ctl">${control}</span></div>`
}

function earning(r: Rules): string {
  const qValue = QUESTIONS.includes(String(r.questionsPerQuest)) ? String(r.questionsPerQuest) : '5'
  return panel(
    row('Minutes per set', stepper({ id: 'rules-mps', label: 'Minutes per set', value: r.minutesPerQuest, min: 1, max: 60, unit: 'min' })) +
      row('Daily limit', stepper({ id: 'rules-cap', label: 'Daily limit', value: r.dailyMaxMinutes, min: 5, max: 300, step: 5, unit: 'min a day' })) +
      row('Questions per set', segmented({ label: 'Questions per set', value: qValue, options: QUESTIONS.map((q) => ({ value: q, label: q })), className: 'pp-seg-q' })) +
      `<div data-pass>${row('Pass mark', passMarkStepper(r), 'passMark')}</div>`,
    { flush: true },
  )
}

function subjectRows(r: Rules): string {
  const on = enabledSubjects(r)
  return panel(
    (['math', 'spelling', 'reading', 'patterns'] as const)
      .map((s) => {
        const checked = on.includes(s)
        const last = checked && on.length === 1
        return `<div class="list-row pp-subject-row" data-subject="${s}"><span class="pp-subject-row__icon pp-ic--${s}">${icon(SUBJECT_ICON[s], { size: 24 })}</span>${switchRow({ id: `subj-${s}`, label: SUBJECT_NAMES[s], checked, disabled: last, help: last ? 'At least one subject stays on' : undefined })}</div>`
      })
      .join(''),
    { flush: true },
  )
}

export const mountChildRules: ChildMount = (host, session, child, scope) => {
  let saved = { rules: child.rules, schedule: child.schedule }
  let rules: Rules = child.rules
  let schedule: Schedule = child.schedule
  const h24 = session.clock().h24
  const dirty = () => !sameRules(rules, saved.rules) || !sameSchedule(schedule, saved.schedule)
  const errors = (): RuleErrors => validateRules(rules, schedule, h24)

  const render = () => {
    host.innerHTML =
      backLink(child.nickname, `#child/${child.id}`) +
      header('Rules and schedule') +
      `<form class="pp-rules" novalidate>` +
      `<section class="section">${sectionLabel('Earning')}${earning(rules)}</section>` +
      `<section class="section">${sectionLabel('Level', 'lvl-label')}${segmented({ labelledBy: 'lvl-label', value: String(rules.difficulty), options: ([1, 2, 3] as const).map((b) => ({ value: String(b), label: BAND_NAMES[b], ariaLabel: `Grades ${BAND_NAMES[b]}` })), className: 'pp-seg-level' })}<p class="field__help">Changes which questions ${esc(child.nickname)} gets.</p></section>` +
      `<section class="section">${sectionLabel('Subjects')}<div data-subjects>${subjectRows(rules)}</div></section>` +
      `<section class="section">${sectionLabel('Play hours')}${panel(`<div class="list-row" data-hours>${switchRow({ id: 'rules-hours', label: 'Play hours', checked: schedule.enabled, help: 'Outside these hours videos and games stay closed. Practice stays open.' })}</div>`, { flush: true })}` +
      `<div class="pp-sched" data-windows${schedule.enabled ? '' : ' hidden'}>${windowsMarkup(schedule, 'rules')}</div></section>` +
      `<section class="section" data-bed${schedule.enabled ? '' : ' hidden'}>${sectionLabel('Bedtime')}<div class="pp-sched">${bedtimeMarkup(schedule, 'rules')}</div></section>` +
      `<p class="pp-preview ink-2" data-preview aria-live="polite"></p></form>` +
      `<div class="sticky-bar pp-savebar" data-bar hidden></div>`
    bind()
    update()
  }

  const updateBar = () => {
    const bar = host.querySelector<HTMLElement>('[data-bar]')
    if (!bar) return
    if (!session.store.online) {
      bar.hidden = !dirty()
      bar.innerHTML = `<span class="sticky-bar__text">Connect to save changes</span>`
      return
    }
    bar.hidden = !dirty()
    const errs = errors()
    const firstKey = Object.keys(errs)[0]
    const errId = firstKey ? host.querySelector<HTMLElement>(`[data-field="${firstKey}"] .field__error`)?.id : undefined
    bar.innerHTML =
      `<span class="sticky-bar__text" id="bar-text">${firstKey ? 'Fix the highlighted rule first' : 'Unsaved changes'}</span>` +
      button({ label: 'Discard', variant: 'quiet', attrs: { 'data-discard': '' } }) +
      button({ label: 'Save changes', variant: 'primary', disabled: Boolean(firstKey), describedBy: errId ?? (firstKey ? 'bar-text' : undefined), attrs: { 'data-save': '' } })
  }

  const update = () => {
    const errs = errors()
    showScheduleErrors(host, errs)
    const preview = host.querySelector<HTMLElement>('[data-preview]')
    if (preview) preview.textContent = schedulePreview(child.nickname, schedule, h24)
    host.querySelector<HTMLElement>('[data-windows]')?.toggleAttribute('hidden', !schedule.enabled)
    host.querySelector<HTMLElement>('[data-bed]')?.toggleAttribute('hidden', !schedule.enabled)
    updateBar()
  }

  const bindPass = () => {
    const pass = host.querySelector<HTMLElement>('#rules-pass')
    if (pass) scope.add(bindStepper(pass, (v) => ((rules = { ...rules, passMark: v }), update())))
  }

  const bindSubjects = () => {
    for (const rowEl of host.querySelectorAll<HTMLElement>('[data-subject]')) {
      scope.add(
        bindSwitch(rowEl, (on) => {
          const s = rowEl.dataset.subject as Subject
          const current = enabledSubjects(rules)
          rules = withSubjects(rules, on ? [...current, s] : current.filter((x) => x !== s))
          const holder = host.querySelector<HTMLElement>('[data-subjects]')
          if (holder) holder.innerHTML = subjectRows(rules)
          bindSubjects()
          host.querySelector<HTMLElement>(`#subj-${s}`)?.focus()
          update()
        }),
      )
    }
  }

  const bind = () => {
    const mps = host.querySelector<HTMLElement>('#rules-mps')
    const cap = host.querySelector<HTMLElement>('#rules-cap')
    if (mps) scope.add(bindStepper(mps, (v) => ((rules = { ...rules, minutesPerQuest: v }), update()), 5))
    if (cap) scope.add(bindStepper(cap, (v) => ((rules = { ...rules, dailyMaxMinutes: v }), update()), 25))
    bindPass()
    const q = host.querySelector<HTMLElement>('.pp-seg-q')
    if (q)
      scope.add(
        bindRadioGroup(q, (v) => {
          rules = withQuestions(rules, Number(v))
          const holder = host.querySelector<HTMLElement>('[data-pass]')
          if (holder) holder.innerHTML = row('Pass mark', passMarkStepper(rules), 'passMark')
          bindPass()
          update()
        }),
      )
    const lvl = host.querySelector<HTMLElement>('.pp-seg-level')
    if (lvl) scope.add(bindRadioGroup(lvl, (v) => ((rules = { ...rules, difficulty: Number(v) as Rules['difficulty'] }), update())))
    bindSubjects()
    const hours = host.querySelector<HTMLElement>('[data-hours]')
    if (hours) scope.add(bindSwitch(hours, (on) => ((schedule = { ...schedule, enabled: on }), update())))
    const form = host.querySelector<HTMLElement>('.pp-rules')
    if (form) bindSchedule(form, scope, () => schedule, (next) => ((schedule = next), update()))
  }

  const save = async (btn: HTMLElement) => {
    setBusy(btn, true)
    const r = await api.saveRules(child.id, rules, schedule)
    if (scope.dead) return
    setBusy(btn, false)
    if (!r.ok) {
      const text = host.querySelector<HTMLElement>('#bar-text')
      if (text) text.textContent = 'Couldn’t save. Your changes are still here. Try again.'
      return
    }
    saved = { rules, schedule }
    update()
    showToast(`Rules saved. ${child.nickname}’s device will update in a few seconds.`)
    void session.store.refresh()
  }

  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-discard]')) {
      rules = saved.rules
      schedule = saved.schedule
      render()
      host.querySelector<HTMLElement>('h1')?.focus()
    }
    const s = t.closest<HTMLElement>('[data-save]')
    if (s && s.getAttribute('aria-disabled') !== 'true') void save(s)
  })
  scope.listen(host, 'submit', (e) => e.preventDefault())
  scope.add(session.store.on((e) => e.type === 'connection' && updateBar()))
  render()
  return { isDirty: dirty }
}

