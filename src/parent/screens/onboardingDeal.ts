/** Onboarding step 2: "Set the deal for {name}" (P2.3, DESIGN 14.3, v2 grouped cells). */
import { esc } from '../../shared/dom'
import { Check, icon } from '../../shared/icons'
import { bindRadioGroup, bindSwitch, button, sectionFooter, sectionLabel, setBusy, switchRow } from '../../shared/ui'
import type { Scope } from '../app/scope'
import type { Session } from '../app/session'
import * as api from '../data/api'
import type { ChildRecord, Schedule } from '../lib/model'
import { ONBOARDING_SCHEDULE, PRESETS, autoFromValue, composeSchedule, limitsSentence, presetLine, scheduleModes, schedulePreview, validateRules, withPlayDefaults, type Preset } from '../lib/rules'
import type { AutoAnswer, Rules } from '../lib/model'
import { frame, saveProgress, showStepError } from './onboarding'
import { bedtimeRows, bindDayChips, bindSchedule, showScheduleErrors, windowRows } from './parts/scheduleEditor'
import { pickTimeZone, tzLabel } from './parts/tzSheet'

/** iOS selection list: title + sub, trailing checkmark on the chosen row. */
function presetRows(selected: Preset['id']): string {
  const rows = PRESETS.map((p) => {
    const on = p.id === selected
    const name = p.id === 'standard' ? `${p.name} (recommended)` : p.name
    return (
      `<li role="none"><button type="button" role="radio" class="list-row list-row--action pp-select" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-value="${p.id}">` +
      `<span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(name)}</span><span class="list-row__sub">${esc(presetLine(p))}</span></span>` +
      `<span class="list-row__trail pp-select__check">${icon(Check, { size: 20 })}</span></span></button></li>`
    )
  }).join('')
  return `<div role="radiogroup" aria-labelledby="preset-label"><ul class="list" role="none">${rows}</ul></div>`
}

const AUTO_ROWS: readonly { value: string; title: string }[] = [
  { value: 'give-5', title: 'Give up to 5 min' },
  { value: 'give-10', title: 'Give up to 10 min' },
  { value: 'give-15', title: 'Give up to 15 min' },
  { value: 'deny', title: 'Say no' },
]

/** "If you can't answer in 10 minutes" (critique B1): picked during setup, so a busy parent's child isn't left waiting. */
function autoRows(selected: string): string {
  const rows = AUTO_ROWS.map((r) => {
    const on = r.value === selected
    const title = r.value === 'give-10' ? `${r.title} (recommended)` : r.title
    return (
      `<li role="none"><button type="button" role="radio" class="list-row list-row--action pp-select" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-value="${r.value}">` +
      `<span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(title)}</span></span>` +
      `<span class="list-row__trail pp-select__check">${icon(Check, { size: 20 })}</span></span></button></li>`
    )
  }).join('')
  return `<div role="radiogroup" aria-labelledby="auto-label" class="pp-auto-onb"><ul class="list" role="none">${rows}</ul></div>`
}

function autoValueOf(a: AutoAnswer | undefined): string {
  if (!a) return 'give-10'
  return a.mode === 'give' ? `give-${a.upTo}` : 'deny'
}

function presetOf(child: ChildRecord): Preset['id'] {
  const match = PRESETS.find((p) => p.minutesPerQuest === child.rules.minutesPerQuest && p.dailyMaxMinutes === child.rules.dailyMaxMinutes)
  return match?.id ?? 'standard'
}

export function mountStepTwo(host: HTMLElement, session: Session, child: ChildRecord, scope: Scope): void {
  let preset: Preset['id'] = presetOf(child)
  const features = session.store.child(child.id)?.features ?? session.store.today?.[0]?.features ?? []
  const autoOn = features.includes('auto_answer')
  let auto = autoValueOf(child.rules.autoAnswer)
  const dealRules = (): Rules => {
    const p = PRESETS.find((x) => x.id === preset) ?? PRESETS[1]
    const { autoAnswer: _old, dailyPlayMaxMinutes: _cap, ...rest } = child.rules
    // A preset change moves the play limit with it; a limit the parent set elsewhere is kept only when it was set.
    const base: Rules = { ...rest, minutesPerQuest: p?.minutesPerQuest ?? 10, dailyMaxMinutes: p?.dailyMaxMinutes ?? 60 }
    const withLimits = withPlayDefaults(base, features)
    const rule = autoOn ? autoFromValue(auto) : null
    return rule ? { ...withLimits, autoAnswer: rule } : withLimits
  }
  const modes = child.schedule.enabled ? scheduleModes(child.schedule) : { playHours: true, bedtime: true, base: ONBOARDING_SCHEDULE }
  let base: Schedule = modes.base
  let playOn = modes.playHours
  let open = false
  let tz = session.profile().timezone || Intl.DateTimeFormat().resolvedOptions().timeZone
  const h24 = session.clock().h24
  const schedule = () => composeSchedule(base, playOn, true)

  const timesMarkup = () => `<ul class="list" role="list">${playOn ? windowRows(base, 'onb') : ''}${bedtimeRows(base, 'onb')}</ul>`
  const body =
    `<p class="pp-onb__help">You can change any of this later.</p>` +
    `<section class="pp-group">${sectionLabel('Minutes for practice', 'preset-label')}${presetRows(preset)}${sectionFooter('A set is 5 questions and takes about 3 minutes. Passing one adds the minutes to the jar.')}<p class="section-footer" data-limits aria-live="polite"></p></section>` +
    (autoOn
      ? `<section class="section pp-group">${sectionLabel('If you can’t answer in 10 minutes', 'auto-label')}${autoRows(auto)}` +
        sectionFooter(`Only if ${child.nickname} passed a set that day; otherwise the answer is no. ${child.nickname} sees the answer, and you see it on Today. You can change this in Rules.`) +
        `</section>`
      : '') +
    `<section class="section pp-group">${sectionLabel('Play hours and bedtime')}` +
    `<ul class="list" role="list"><li><div class="list-row" data-hours>${switchRow({ id: 'onb-hours', label: 'Turn on play hours', checked: playOn })}</div></li>` +
    `<li><button type="button" class="list-row list-row--action" data-edit aria-expanded="false" aria-controls="onb-times"><span class="list-row__main"><span class="list-row__text"><span class="list-row__title pp-link-title">Edit times</span></span></span></button></li></ul>` +
    `<p class="section-footer" data-preview aria-live="polite"></p>` +
    `<div class="pp-times" id="onb-times" hidden></div></section>` +
    `<p class="section-footer pp-tzline">Times are in <span data-tz>${esc(tzLabel(tz))}</span>. ${button({ label: 'Change', variant: 'quiet', size: 'S', className: 'pp-inline-btn', flush: true, attrs: { 'data-change-tz': '', 'aria-label': 'Change time zone' } })}</p>`
  const bar = `<p class="pp-onb__error" role="alert" hidden></p>` + button({ label: 'Continue', variant: 'primary', size: 'L', block: true, attrs: { 'data-continue': '' } })
  host.innerHTML = frame(2, `Set the deal for ${child.nickname}`, body, bar)

  const errors = () => validateRules({ ...child.rules }, schedule(), h24)
  const times = host.querySelector<HTMLElement>('#onb-times') as HTMLElement
  const refresh = () => {
    const preview = host.querySelector<HTMLElement>('[data-preview]')
    if (preview) preview.textContent = schedulePreview(child.nickname, schedule(), h24)
    const limits = host.querySelector<HTMLElement>('[data-limits]')
    if (limits) limits.textContent = limitsSentence(child.nickname, dealRules())
    times.hidden = !open
    showScheduleErrors(host, errors())
  }
  const onSchedule = (next: Schedule) => {
    base = next
    refresh()
  }
  const drawTimes = () => {
    times.innerHTML = timesMarkup()
    bindDayChips(times, scope, () => base, onSchedule)
    refresh()
  }
  times.innerHTML = timesMarkup()
  bindSchedule(times, scope, () => base, onSchedule)
  refresh()

  const hours = host.querySelector<HTMLElement>('[data-hours]')
  if (hours)
    scope.add(
      bindSwitch(hours, (on) => {
        playOn = on
        drawTimes()
      }),
    )
  const presets = host.querySelector<HTMLElement>('[role="radiogroup"][aria-labelledby="preset-label"]')
  if (presets) scope.add(bindRadioGroup(presets, (v) => ((preset = v as Preset['id']), refresh())))
  const autos = host.querySelector<HTMLElement>('.pp-auto-onb')
  if (autos) scope.add(bindRadioGroup(autos, (v) => (auto = v)))

  const submit = async (btn: HTMLElement) => {
    if (Object.keys(errors()).length) {
      open = true
      refresh()
      host.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      showStepError(host, 'Fix the highlighted times first.')
      return
    }
    setBusy(btn, true)
    const rules = dealRules()
    const saved = await api.saveRules(child.id, rules, schedule())
    const prof = saved.ok ? await api.updateProfile(session.userId, { timezone: tz }) : saved
    if (scope.dead) return
    setBusy(btn, false)
    if (!saved.ok || !prof.ok) {
      showStepError(host, prof.ok ? 'Couldn’t save. Your choices are still here. Try again.' : prof.error)
      return
    }
    session.setProfile({ ...session.profile(), timezone: tz })
    saveProgress(session.userId, { childId: child.id, step: 3 })
    void session.store.refresh()
    session.go('#onboarding/3')
  }

  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    const edit = t.closest<HTMLElement>('[data-edit]')
    if (edit) {
      open = !open
      edit.setAttribute('aria-expanded', String(open))
      const label = edit.querySelector('.list-row__title')
      if (label) label.textContent = open ? 'Hide times' : 'Edit times'
      refresh()
    }
    if (t.closest('[data-change-tz]'))
      void pickTimeZone(tz).then((picked) => {
        if (!picked || scope.dead) return
        tz = picked
        const el = host.querySelector('[data-tz]')
        if (el) el.textContent = tzLabel(tz)
      })
    const go = t.closest<HTMLElement>('[data-continue]')
    if (go && go.getAttribute('aria-busy') !== 'true') void submit(go)
  })
}
