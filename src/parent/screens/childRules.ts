/**
 * Rules and schedule (P5, DESIGN 14.6, v2): a Settings screen. Groups are section labels over
 * inset-grouped cells with the controls at the trailing edge, help in the group footers. Edits
 * stay local until "Save changes" in the action bar; leaving with unsaved edits asks first.
 * Pass mark <= questions is enforced here (the database doesn't).
 */
import { esc } from '../../shared/dom'
import { BookOpen, Calculator, CalendarDays, Shapes, SpellCheck, type IconNode } from '../../shared/icons'
import { bindRadioGroup, bindStepper, bindSwitch, button, chipChoices, iconSquare, listRow, openSheet, segmented, sectionFooter, sectionLabel, setBusy, showToast, stepper, switchRow, textField } from '../../shared/ui'
import { playState } from '../../logic/schedule'
import type { Schedule as LogicSchedule } from '../../logic/schedule'
import * as api from '../data/api'
import { can, hasFeature } from '../lib/access'
import { localDay } from '../lib/format'
import { MAX_HOLIDAYS, addHoliday, holidayError, holidaySub, holidayText, removeHoliday, withHolidays } from '../lib/holidays'
import type { AutoAnswer, ChildToday, Holiday, Rules, Schedule, Subject } from '../lib/model'
import { BAND_NAMES, SUBJECT_NAMES, SUBJECT_TONE, autoFromValue, composeSchedule, enabledSubjects, sameRules, sameSchedule, scheduleModes, schedulePreview, validateRules, withOptional, withQuestions, withSubjects, type RuleErrors } from '../lib/rules'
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
      ctlRow('Most earned per day', stepper({ id: 'rules-cap', label: 'Most earned per day', value: r.dailyMaxMinutes, min: 5, max: 300, step: 5, unit: 'min' })) +
      ctlRow('Questions per set', segmented({ label: 'Questions per set', value: q, options: QUESTIONS.map((x) => ({ value: x, label: x })), className: 'pp-seg-q' })) +
      `<li data-pass>${passRow(r).slice(4, -5)}</li>`,
    `A set is ${r.questionsPerQuest} questions, about ${Math.max(2, Math.round(r.questionsPerQuest * 0.6))} minutes. When ${name} gets ${r.passMark} right, ${r.minutesPerQuest} minutes go into the jar. ${name} can earn up to ${r.dailyMaxMinutes} a day; how long they may play is set under Play time.`,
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

const PLAY_CAP_DEFAULT = 60
const CARRY_DEFAULT = 30

interface Extras {
  readonly playCap: boolean
  readonly carry: boolean
  readonly holidays: boolean
}

function capFooter(r: Rules, name: string): string {
  const cap = r.dailyPlayMaxMinutes
  return cap === undefined
    ? `${name} can spend everything in the jar. Turn this on to stop videos and games after a set time each day.`
    : `Videos and games stop after ${cap} minutes a day, even with minutes left in the jar. Practice stays open. Minutes you give don’t lift the limit.`
}

function carryFooter(r: Rules): string {
  const keep = r.carryOverMaxMinutes
  if (keep === undefined) return 'Minutes left in the jar stay there for tomorrow.'
  if (keep === 0) return 'The jar starts empty every morning. Nothing carries over.'
  return `Up to ${keep} minutes stay in the jar overnight. Anything above that leaves the jar at midnight.`
}

/** Daily play limit and carry-over (API.md 14.6), each a switch with a stepper under it. */
function limits(r: Rules, name: string, x: Extras): string {
  let out = ''
  if (x.playCap) {
    const on = r.dailyPlayMaxMinutes !== undefined
    out += group(
      'Play time',
      `<li><div class="list-row" data-cap-on>${switchRow({ id: 'rules-cap-on', label: 'Daily play limit', checked: on })}</div></li>` +
        (on ? ctlRow('Up to', stepper({ id: 'rules-playcap', label: 'Daily play limit', value: r.dailyPlayMaxMinutes ?? PLAY_CAP_DEFAULT, min: 15, max: 300, step: 15, unit: 'min' })) : ''),
      capFooter(r, name),
      ' data-cap-group',
    )
  }
  if (x.carry) {
    const on = r.carryOverMaxMinutes !== undefined
    out += group(
      'Saving up',
      `<li><div class="list-row" data-carry-on>${switchRow({ id: 'rules-carry-on', label: 'Limit what carries over', checked: on })}</div></li>` +
        (on ? ctlRow('Keep up to', stepper({ id: 'rules-carry', label: 'Minutes kept overnight', value: r.carryOverMaxMinutes ?? CARRY_DEFAULT, min: 0, max: 120, step: 5, unit: 'min' })) : ''),
      carryFooter(r),
      ' data-carry-group',
    )
  }
  return out
}

function holidayRows(s: Schedule, name: string, today: string): string {
  const list = s.overrides ?? []
  const rows = list
    .map(
      (h, i) =>
        `<li><div class="list-row"><span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(holidayText(h))}</span><span class="list-row__sub">${esc(holidaySub(h, today))}</span></span>` +
        `<span class="list-row__trail">${button({ label: 'Remove', size: 'S', variant: 'gray', attrs: { 'data-holiday-remove': String(i), 'aria-label': `Remove ${holidayText(h)}` } })}</span></span></div></li>`,
    )
    .join('')
  const add = list.length < MAX_HOLIDAYS ? `<li>${listRow({ title: 'Add no-school days', lead: iconSquare(CalendarDays), action: true, className: 'pp-row--link', attrs: { 'data-holiday-add': '' } })}</li>` : ''
  return group('No-school days', rows + add, `Holidays and teacher days use the “other days” times and don’t break ${name}’s streak.`)
}

/** A small sheet with two native date pickers. Resolves the new range, or null. */
function pickHoliday(existing: readonly Holiday[], today: string): Promise<{ from: string; to: string } | null> {
  return new Promise((resolve) => {
    let picked: { from: string; to: string } | null = null
    const dateAttrs = { type: 'date', min: today, max: '2100-12-31' }
    const sheet = openSheet({
      title: 'Add no-school days',
      body:
        `<p class="sheet__line">Pick one day, or the first and last day of a break.</p>` +
        textField({ label: 'First day', name: 'from', value: today, attrs: dateAttrs }) +
        textField({ label: 'Last day', name: 'to', help: 'Leave it as the first day for a single day.', value: today, attrs: dateAttrs }) +
        `<p class="pp-sheet-error" role="alert" hidden></p>` +
        `<div class="sheet__actions">${button({ label: 'Add days', variant: 'primary', size: 'L', block: true, attrs: { 'data-holiday-go': '' } })}</div>`,
      onClose: () => resolve(picked),
    })
    const from = sheet.body.querySelector<HTMLInputElement>('input[name="from"]')
    const to = sheet.body.querySelector<HTMLInputElement>('input[name="to"]')
    // Moving the first day past the last one drags the last day along.
    from?.addEventListener('change', () => {
      if (from && to && (!to.value || to.value < from.value)) to.value = from.value
    })
    sheet.body.querySelector('[data-holiday-go]')?.addEventListener('click', () => {
      const f = from?.value ?? ''
      const t = to?.value || f
      const problem = holidayError(f, t, existing, today)
      const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
      if (problem) {
        if (err) ((err.textContent = problem), (err.hidden = false))
        return
      }
      picked = { from: f, to: t }
      void sheet.close()
    })
  })
}

const AUTO_OPTIONS = [
  { value: 'off', label: 'Let it run out' },
  { value: 'deny', label: 'Say no for me' },
  { value: 'give-5', label: 'Give up to 5 min if a set was passed today' },
  { value: 'give-10', label: 'Give up to 10 min if a set was passed today' },
  { value: 'give-15', label: 'Give up to 15 min if a set was passed today' },
]

function autoValue(a: AutoAnswer | undefined): string {
  if (!a) return 'off'
  return a.mode === 'give' ? `give-${a.upTo}` : 'deny'
}

function autoAnswer(r: Rules, name: string): string {
  return (
    `<section class="section pp-group">${sectionLabel('When you don’t answer in 10 minutes', 'auto-label')}` +
    chipChoices({ labelledBy: 'auto-label', value: autoValue(r.autoAnswer), stack: true, options: AUTO_OPTIONS, className: 'pp-auto' }) +
    sectionFooter(`${name} sees the answer on their device, and you see it on Today. Without a passed set the answer is no.`) +
    `</section>`
  )
}

/** "Also use for Theo" (critique M11): the family-wide parts of the rules, set once for every child. */
function alsoApply(others: readonly ChildToday[]): string {
  if (others.length === 0) return ''
  const names = others.map((o) => o.nickname)
  const who = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  return group(
    'Other children',
    `<li><div class="list-row" data-also>${switchRow({ id: 'rules-also', label: `Also use for ${who}`, checked: false })}</div></li>`,
    'When you save, no-school days, the play limit, carry-over and “when you don’t answer” are copied. Their own earning, grade and subjects stay as they are.',
  )
}

/** The family-wide part of `from` laid over another child's rules and schedule. */
export function familyWide(from: { rules: Rules; schedule: Schedule }, to: { rules: Rules; schedule: Schedule }): { rules: Rules; schedule: Schedule } {
  let rules = withOptional(to.rules, 'dailyPlayMaxMinutes', from.rules.dailyPlayMaxMinutes ?? null)
  rules = withOptional(rules, 'carryOverMaxMinutes', from.rules.carryOverMaxMinutes ?? null)
  const { autoAnswer: _drop, ...rest } = rules
  rules = from.rules.autoAnswer ? { ...rest, autoAnswer: from.rules.autoAnswer } : rest
  return { rules, schedule: withHolidays(to.schedule, from.schedule.overrides ?? []) }
}

const spread = (x: { rules: Rules; schedule: Schedule }): [Rules, Schedule] => [x.rules, x.schedule]

export const mountChildRules: ChildMount = (host, session, child, scope) => {
  const modes = scheduleModes(child.schedule)
  let saved = { rules: child.rules, schedule: child.schedule }
  let rules: Rules = child.rules
  let base: Schedule = modes.base
  let playOn = modes.playHours
  let bedOn = modes.bedtime
  const h24 = session.clock().h24
  const today = session.store.child(child.id)
  const autoSupported = hasFeature(today, 'auto_answer')
  const extras: Extras = { playCap: hasFeature(today, 'play_cap'), carry: hasFeature(today, 'carry_over'), holidays: hasFeature(today, 'holidays') }
  const familyToday = () => localDay(new Date(), session.clock().tz)
  const others = (session.store.today ?? []).filter((c) => c.id !== child.id && can(c, 'edit'))
  let applyToOthers = false
  const schedule = (): Schedule => composeSchedule(base, playOn, bedOn)
  const dirty = () => !sameRules(rules, saved.rules) || !sameSchedule(schedule(), saved.schedule) || applyToOthers
  const errors = (): RuleErrors => validateRules(rules, schedule(), h24)

  const scheduleGroups = (): string =>
    // Visual 21: the switch names the group, so the section has no second label saying the same.
    group(
      '',
      `<li><div class="list-row" data-hours>${switchRow({ id: 'rules-hours', label: 'Play hours', checked: playOn })}</div></li>` + (playOn ? daysRow(base, 'rules') : ''),
      playOn ? 'Outside these hours videos and games stay closed. Practice stays open.' : `Videos and games open whenever there’s time in the jar, until bedtime.`,
    ) +
    (playOn ? group('On school days', windowRowsFor(base, 'rules', 'school')) + group('On other days', windowRowsFor(base, 'rules', 'free')) : '') +
    group(
      '',
      `<li><div class="list-row" data-bed>${switchRow({ id: 'rules-bed', label: 'Bedtime', checked: bedOn, disabled: playOn })}</div></li>` + (bedOn ? bedtimeRows(base, 'rules') : ''),
      playOn ? 'Play hours always include a bedtime. At bedtime everything closes, practice too.' : 'At bedtime everything closes, practice too, until the morning.',
    ) +
    (extras.holidays && (playOn || bedOn) ? holidayRows(base, child.nickname, familyToday()) : '')

  const render = () => {
    host.innerHTML =
      backLink(child.nickname, `#child/${child.id}`) +
      header('Rules and schedule') +
      `<form class="pp-rules" novalidate>` +
      `<div data-earning>${earning(rules, child.nickname)}</div>` +
      level(rules, child.nickname) +
      subjects(rules) +
      `<div data-limits>${limits(rules, child.nickname, extras)}</div>` +
      `<div data-sched-groups>${scheduleGroups()}</div>` +
      (autoSupported ? autoAnswer(rules, child.nickname) : '') +
      alsoApply(others) +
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

  const redrawSchedule = (focus: string) => {
    const holder = host.querySelector<HTMLElement>('[data-sched-groups]')
    if (!holder) return
    holder.innerHTML = scheduleGroups()
    bindScheduleGroups()
    bindDayChips(holder, scope, () => base, (next) => ((base = next), update()))
    host.querySelector<HTMLElement>(focus)?.focus()
    update()
  }

  const bindLimits = () => {
    const holder = host.querySelector<HTMLElement>('[data-limits]')
    if (!holder) return
    const redraw = (focus: string) => {
      holder.innerHTML = limits(rules, child.nickname, extras)
      bindLimits()
      host.querySelector<HTMLElement>(focus)?.focus()
      update()
    }
    const capOn = holder.querySelector<HTMLElement>('[data-cap-on]')
    if (capOn) scope.add(bindSwitch(capOn, (on) => ((rules = withOptional(rules, 'dailyPlayMaxMinutes', on ? PLAY_CAP_DEFAULT : null)), redraw('#rules-cap-on'))))
    const carryOn = holder.querySelector<HTMLElement>('[data-carry-on]')
    if (carryOn) scope.add(bindSwitch(carryOn, (on) => ((rules = withOptional(rules, 'carryOverMaxMinutes', on ? CARRY_DEFAULT : null)), redraw('#rules-carry-on'))))
    const footer = (sel: string, text: string) => {
      const el = holder.querySelector<HTMLElement>(`${sel} .section-footer`)
      if (el) el.textContent = text
    }
    const cap = holder.querySelector<HTMLElement>('#rules-playcap')
    if (cap) scope.add(bindStepper(cap, (v) => ((rules = withOptional(rules, 'dailyPlayMaxMinutes', v)), footer('[data-cap-group]', capFooter(rules, child.nickname)), update()), 60))
    const carry = holder.querySelector<HTMLElement>('#rules-carry')
    if (carry) scope.add(bindStepper(carry, (v) => ((rules = withOptional(rules, 'carryOverMaxMinutes', v)), footer('[data-carry-group]', carryFooter(rules)), update()), 15))
  }

  const bindScheduleGroups = () => {
    const holder = host.querySelector<HTMLElement>('[data-sched-groups]')
    if (!holder) return
    const redraw = (focusId: string) => redrawSchedule(`#${focusId}`)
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
          const next = autoFromValue(v)
          rules = next ? { ...rest, autoAnswer: next } : rest
          update()
        }),
      )
    const also = host.querySelector<HTMLElement>('[data-also]')
    if (also) scope.add(bindSwitch(also, (on) => ((applyToOthers = on), updateBar())))
    bindSubjects()
    bindLimits()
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
    const copies = r.ok && applyToOthers ? await Promise.all(others.map((o) => api.saveRules(o.id, ...spread(familyWide({ rules: sent, schedule: next }, o))))) : []
    saving = false
    if (r.ok) void session.store.refresh()
    const copyFailed = copies.some((c) => !c.ok)
    if (scope.dead) return
    setBusy(btn, false)
    if (!r.ok) {
      const text = host.querySelector<HTMLElement>('#bar-text')
      if (text) text.textContent = r.code === 'network' ? 'You’re offline. Your changes are still here.' : 'Couldn’t save. Try again.'
      return
    }
    saved = { rules: sent, schedule: next }
    const copied = applyToOthers && !copyFailed
    if (applyToOthers) {
      applyToOthers = false
      const sw = host.querySelector<HTMLElement>('#rules-also')
      sw?.setAttribute('aria-checked', 'false')
    }
    update()
    if (copyFailed) showToast(`Saved for ${child.nickname}, but couldn’t copy to the others. Try again.`)
    else showToast(copied ? `Saved for everyone. ${nowLine()}` : `Saved. ${nowLine()}`)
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
    const addDays = t.closest<HTMLElement>('[data-holiday-add]')
    if (addDays) {
      void pickHoliday(base.overrides ?? [], familyToday()).then((range) => {
        if (!range || scope.dead) return
        base = withHolidays(base, addHoliday(base.overrides ?? [], range.from, range.to))
        redrawSchedule('[data-holiday-add]')
      })
    }
    const removeDays = t.closest<HTMLElement>('[data-holiday-remove]')
    if (removeDays) {
      base = withHolidays(base, removeHoliday(base.overrides ?? [], Number(removeDays.dataset.holidayRemove)))
      redrawSchedule('[data-holiday-add]')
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
