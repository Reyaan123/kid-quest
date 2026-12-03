/**
 * Rules and schedule (P5, DESIGN 14.6, v2): a Settings screen. Groups are section labels over
 * inset-grouped cells with the controls at the trailing edge, help in the group footers. Edits
 * stay local until "Save changes" in the action bar; leaving with unsaved edits asks first.
 * Pass mark <= questions is enforced here (the database doesn't).
 */
import { esc } from '../../shared/dom'
import { BookOpen, Calculator, Shapes, SpellCheck, type IconNode } from '../../shared/icons'
import { bindRadioGroup, bindStepper, bindSwitch, button, chipChoices, iconSquare, segmented, sectionFooter, sectionLabel, setBusy, showToast, stepper, switchRow } from '../../shared/ui'
import { playState } from '../../logic/schedule'
import type { Schedule as LogicSchedule } from '../../logic/schedule'
import * as api from '../data/api'
import type { AutoAnswer, Rules, Schedule, Subject } from '../lib/model'
import { BAND_NAMES, SUBJECT_NAMES, SUBJECT_TONE, composeSchedule, enabledSubjects, sameRules, sameSchedule, scheduleModes, schedulePreview, validateRules, withQuestions, withSubjects, type RuleErrors } from '../lib/rules'
import { blockText } from '../lib/today'
import type { ChildMount } from './child'
import { backLink, header } from './common'
import { bedtimeRows, bindDayChips, bindSchedule, daysRow, showScheduleErrors, windowRowsFor } from './parts/scheduleEditor'

const SUBJECT_ICON: Record<Subject, IconNode> = { math: Calculator, spelling: SpellCheck, reading: BookOpen, patterns: Shapes }
const QUESTIONS = ['3', '5', '8', '10']

/** A cell with the title leading and a control trailing. */
function ctlRow(label: string, control: string, field = ''): string {
  return `<li><div class="list-row pp-ctl-row"${field ? ` data-field="${field}"` : ''}><span class="list-row__text"><span class="list-row__title">${esc(label)}</span></span><span class="pp-ctl">${control}</span></div></li>`
}

const group = (label: string, rows: string, footer = '', attrs = ''): string =>
  `<section class="section pp-group"${attrs}>${label ? sectionLabel(label) : ''}<ul class="list" role="list">${rows}</ul>${footer ? sectionFooter(footer) : ''}</section>`

function passRow(r: Rules): string {
  return ctlRow('Pass mark', stepper({ id: 'rules-pass', label: 'Pass mark', value: r.passMark, min: 1, max: r.questionsPerQuest, unit: `of ${r.questionsPerQuest}` }), 'passMark')
}

function earning(r: Rules, name: string): string {
  const q = QUESTIONS.includes(String(r.questionsPerQuest)) ? String(r.questionsPerQuest) : '5'
  return group(
    'Earning',
    ctlRow('Minutes per set', stepper({ id: 'rules-mps', label: 'Minutes per set', value: r.minutesPerQuest, min: 1, max: 60, unit: 'min' })) +
      ctlRow('Daily limit', stepper({ id: 'rules-cap', label: 'Daily limit', value: r.dailyMaxMinutes, min: 5, max: 300, step: 5, unit: 'min' })) +
      ctlRow('Questions per set', segmented({ label: 'Questions per set', value: q, options: QUESTIONS.map((x) => ({ value: x, label: x })), className: 'pp-seg-q' })) +
      `<li data-pass>${passRow(r).slice(4, -5)}</li>`,
    `A set is ${r.questionsPerQuest} questions, about ${Math.max(2, Math.round(r.questionsPerQuest * 0.6))} minutes. When ${name} gets ${r.passMark} right, ${r.minutesPerQuest} minutes go into the jar, up to ${r.dailyMaxMinutes} a day.`,
  )
}

function level(r: Rules, name: string): string {
  return group(
    'Questions for',
    `<li><div class="list-row">${segmented({ label: 'Grade level', value: String(r.difficulty), options: ([1, 2, 3] as const).map((b) => ({ value: String(b), label: `Grades ${BAND_NAMES[b]}` })), className: 'pp-seg-level' })}</div></li>`,
    `Changes which questions ${name} gets. Videos in the library follow the same grades.`,
  )
}

function subjects(r: Rules): string {
  const on = enabledSubjects(r)
  const rows = (['math', 'spelling', 'reading', 'patterns'] as const)
    .map((s) => {
      const checked = on.includes(s)
      const last = checked && on.length === 1
      return `<li><div class="list-row pp-subject-row" data-subject="${s}"><span class="list-row__lead">${iconSquare(SUBJECT_ICON[s], { subject: SUBJECT_TONE[s] })}</span>${switchRow({ id: `subj-${s}`, label: SUBJECT_NAMES[s], checked, disabled: last })}</div></li>`
    })
    .join('')
  return `<div data-subjects>${group('Subjects', rows, 'At least one subject stays on.')}</div>`
}

const AUTO_OPTIONS = [
  { value: 'off', label: 'Let it run out' },
  { value: 'deny', label: 'Say no for me' },
  { value: 'give', label: 'Give up to 10 min if a set was passed today' },
]

function autoValue(a: AutoAnswer | undefined): string {
  return a ? a.mode : 'off'
}

function autoAnswer(r: Rules, name: string): string {
  return (
    `<section class="section pp-group">${sectionLabel('When you don’t answer in 10 minutes', 'auto-label')}` +
    chipChoices({ labelledBy: 'auto-label', value: autoValue(r.autoAnswer), stack: true, options: AUTO_OPTIONS, className: 'pp-auto' }) +
    sectionFooter(`${name} sees the answer on their device. Requests still show on Today.`) +
    `</section>`
  )
}

export const mountChildRules: ChildMount = (host, session, child, scope) => {
  const modes = scheduleModes(child.schedule)
  let saved = { rules: child.rules, schedule: child.schedule }
  let rules: Rules = child.rules
  let base: Schedule = modes.base
  let playOn = modes.playHours
  let bedOn = modes.bedtime
  const h24 = session.clock().h24
  const autoSupported = session.store.child(child.id)?.features.includes('auto_answer') ?? false
  const schedule = (): Schedule => composeSchedule(base, playOn, bedOn)
  const dirty = () => !sameRules(rules, saved.rules) || !sameSchedule(schedule(), saved.schedule)
  const errors = (): RuleErrors => validateRules(rules, schedule(), h24)

  const scheduleGroups = (): string =>
    group(
      'Play hours',
      `<li><div class="list-row" data-hours>${switchRow({ id: 'rules-hours', label: 'Play hours', checked: playOn })}</div></li>` + (playOn ? daysRow(base, 'rules') : ''),
      playOn ? 'Outside these hours videos and games stay closed. Practice stays open.' : `Videos and games open whenever there’s time in the jar, until bedtime.`,
    ) +
    (playOn ? group('On school days', windowRowsFor(base, 'rules', 'school')) + group('On other days', windowRowsFor(base, 'rules', 'free')) : '') +
    group(
      'Bedtime',
      `<li><div class="list-row" data-bed>${switchRow({ id: 'rules-bed', label: 'Bedtime', checked: bedOn, disabled: playOn })}</div></li>` + (bedOn ? bedtimeRows(base, 'rules') : ''),
      playOn ? 'Play hours always include a bedtime. At bedtime everything closes, practice too.' : 'At bedtime everything closes, practice too, until the morning.',
    )

  const render = () => {
    host.innerHTML =
      backLink(child.nickname, `#child/${child.id}`) +
      header('Rules and schedule') +
      `<form class="pp-rules" novalidate>` +
      `<div data-earning>${earning(rules, child.nickname)}</div>` +
      level(rules, child.nickname) +
      subjects(rules) +
      `<div data-sched-groups>${scheduleGroups()}</div>` +
      (autoSupported ? autoAnswer(rules, child.nickname) : '') +
      `<section class="section pp-group"><p class="pp-preview" data-preview aria-live="polite"></p></section></form>` +
      `<div class="sticky-bar" data-bar hidden></div>`
    bind()
    update()
  }

  const nowLine = (): string => {
    const today = session.store.child(child.id)
    const clock = session.clock()
    const s = schedule()
    const state = playState({ schedule: s as unknown as LogicSchedule, locked: today?.locked ?? child.locked, lockedUntil: today?.lockedUntil ?? child.lockedUntil, balanceSeconds: today?.balanceSeconds ?? child.balanceSeconds, now: new Date(), timeZone: clock.tz })
    const block = blockText(state, s, clock)
    const prefix = dirty() ? 'With these changes, right now: ' : 'Right now: '
    return `${prefix}${block ?? `${child.nickname} can play`}.`
  }

  const updateBar = () => {
    const bar = host.querySelector<HTMLElement>('[data-bar]')
    if (!bar) return
    bar.hidden = !dirty()
    if (!session.store.online) {
      bar.innerHTML = `<span class="sticky-bar__text">Connect to save changes</span>`
      return
    }
    const errs = errors()
    const firstKey = Object.keys(errs)[0]
    const errId = firstKey ? host.querySelector<HTMLElement>(`[data-error-for="${firstKey}"], [data-field="${firstKey}"] .field__error`)?.id : undefined
    bar.innerHTML =
      `<span class="sticky-bar__text" id="bar-text">${firstKey ? 'Fix the highlighted time' : 'Unsaved changes'}</span>` +
      button({ label: 'Discard', variant: 'quiet', attrs: { 'data-discard': '' } }) +
      button({ label: 'Save', variant: 'primary', disabled: Boolean(firstKey), describedBy: errId ?? (firstKey ? 'bar-text' : undefined), attrs: { 'data-save': '', 'aria-label': 'Save changes' } })
  }

  const update = () => {
    const s = schedule()
    showScheduleErrors(host, errors())
    const preview = host.querySelector<HTMLElement>('[data-preview]')
    if (preview) preview.textContent = `${schedulePreview(child.nickname, s, h24)} ${nowLine()}`
    updateBar()
  }

  const bindPass = () => {
    const pass = host.querySelector<HTMLElement>('#rules-pass')
    if (pass) scope.add(bindStepper(pass, (v) => ((rules = { ...rules, passMark: v }), redrawEarningFooter(), update())))
  }

  const redrawEarningFooter = () => {
    const footer = host.querySelector<HTMLElement>('[data-earning] .section-footer')
    const fresh = document.createElement('template')
    fresh.innerHTML = earning(rules, child.nickname)
    const next = fresh.content.querySelector('.section-footer')
    if (footer && next) footer.textContent = next.textContent
  }

  const bindSubjects = () => {
    for (const rowEl of host.querySelectorAll<HTMLElement>('[data-subject]')) {
      scope.add(
        bindSwitch(rowEl, (on) => {
          const s = rowEl.dataset.subject as Subject
          const current = enabledSubjects(rules)
          rules = withSubjects(rules, on ? [...current, s] : current.filter((x) => x !== s))
          const holder = host.querySelector<HTMLElement>('[data-subjects]')
          if (holder) holder.innerHTML = subjects(rules).replace(/^<div data-subjects>|<\/div>$/g, '')
          bindSubjects()
          host.querySelector<HTMLElement>(`#subj-${s}`)?.focus()
          update()
        }),
      )
    }
  }

  const bindScheduleGroups = () => {
    const holder = host.querySelector<HTMLElement>('[data-sched-groups]')
    if (!holder) return
    const redraw = (focusId: string) => {
      holder.innerHTML = scheduleGroups()
      bindScheduleGroups()
      bindDayChips(holder, scope, () => base, (next) => ((base = next), update()))
      host.querySelector<HTMLElement>(`#${focusId}`)?.focus()
      update()
    }
    const hours = holder.querySelector<HTMLElement>('[data-hours]')
    if (hours) scope.add(bindSwitch(hours, (on) => ((playOn = on), on && (bedOn = true), redraw('rules-hours'))))
    const bed = holder.querySelector<HTMLElement>('[data-bed]')
    if (bed) scope.add(bindSwitch(bed, (on) => ((bedOn = on), redraw('rules-bed'))))
  }

  const bind = () => {
    const mps = host.querySelector<HTMLElement>('#rules-mps')
    const cap = host.querySelector<HTMLElement>('#rules-cap')
    if (mps) scope.add(bindStepper(mps, (v) => ((rules = { ...rules, minutesPerQuest: v }), redrawEarningFooter(), update()), 5))
    if (cap) scope.add(bindStepper(cap, (v) => ((rules = { ...rules, dailyMaxMinutes: v }), redrawEarningFooter(), update()), 25))
    bindPass()
    const q = host.querySelector<HTMLElement>('.pp-seg-q')
    if (q)
      scope.add(
        bindRadioGroup(q, (v) => {
          rules = withQuestions(rules, Number(v))
          const holder = host.querySelector<HTMLElement>('[data-pass]')
          if (holder) holder.innerHTML = passRow(rules).slice(4, -5)
          bindPass()
          redrawEarningFooter()
          update()
        }),
      )
    const lvl = host.querySelector<HTMLElement>('.pp-seg-level')
    if (lvl) scope.add(bindRadioGroup(lvl, (v) => ((rules = { ...rules, difficulty: Number(v) as Rules['difficulty'] }), update())))
    const auto = host.querySelector<HTMLElement>('.pp-auto')
    if (auto)
      scope.add(
        bindRadioGroup(auto, (v) => {
          const { autoAnswer: _old, ...rest } = rules
          rules = v === 'off' ? rest : { ...rest, autoAnswer: { mode: v === 'give' ? 'give' : 'deny', upTo: 10, ifPassedToday: true } }
          update()
        }),
      )
    bindSubjects()
    bindScheduleGroups()
    const form = host.querySelector<HTMLElement>('.pp-rules')
    if (form) bindSchedule(form, scope, () => base, (next) => ((base = next), update()))
  }

  let saving = false
  const save = async (btn: HTMLElement) => {
    if (saving) return
    saving = true
    const next = schedule()
    const sent = rules
    setBusy(btn, true)
    const r = await api.saveRules(child.id, sent, next)
    saving = false
    if (r.ok) void session.store.refresh()
    if (scope.dead) return
    setBusy(btn, false)
    if (!r.ok) {
      const text = host.querySelector<HTMLElement>('#bar-text')
      if (text) text.textContent = r.code === 'network' ? 'You’re offline. Your changes are still here.' : 'Couldn’t save. Try again.'
      return
    }
    saved = { rules: sent, schedule: next }
    update()
    showToast(`Saved. ${nowLine()}`)
  }

  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-discard]')) {
      rules = saved.rules
      const m = scheduleModes(saved.schedule)
      base = m.base
      playOn = m.playHours
      bedOn = m.bedtime
      render()
      host.querySelector<HTMLElement>('h1')?.focus()
    }
    const s = t.closest<HTMLElement>('[data-save]')
    if (s && s.getAttribute('aria-disabled') !== 'true' && s.getAttribute('aria-busy') !== 'true') void save(s)
  })
  scope.listen(host, 'submit', (e) => e.preventDefault())
  scope.listen(window, 'beforeunload', (e) => {
    if (!dirty()) return
    e.preventDefault()
    ;(e as BeforeUnloadEvent).returnValue = ''
  })
  scope.add(session.store.on((e) => e.type === 'connection' && updateBar()))
  render()
  return { isDirty: dirty }
}
