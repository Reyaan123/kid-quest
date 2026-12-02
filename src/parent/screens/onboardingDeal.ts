/** Onboarding step 2: "Set the deal for {name}" (P2.3, DESIGN 14.3). */
import { esc } from '../../shared/dom'
import { bindSwitch, button, chip, sectionLabel, setBusy, switchRow } from '../../shared/ui'
import type { Scope } from '../app/scope'
import type { Session } from '../app/session'
import * as api from '../data/api'
import type { ChildRecord, Schedule } from '../lib/model'
import { ONBOARDING_SCHEDULE, PRESETS, presetLine, schedulePreview, validateRules, type Preset } from '../lib/rules'
import { frame, saveProgress } from './onboarding'
import { bedtimeMarkup, bindSchedule, showScheduleErrors, windowsMarkup } from './parts/scheduleEditor'
import { pickTimeZone, tzLabel } from './parts/tzSheet'

function presetRows(selected: Preset['id']): string {
  const rows = PRESETS.map((p) => {
    const id = `preset-${p.id}`
    const rec = p.id === 'standard' ? ` ${chip('Recommended')}` : ''
    return (
      `<li><label class="list-row list-row--action pp-radio-row" for="${id}">` +
      `<span class="list-row__text"><span class="list-row__title">${esc(p.name)}${rec}</span><span class="list-row__sub">${esc(presetLine(p))}</span></span>` +
      `<input type="radio" class="radio" name="preset" id="${id}" value="${p.id}"${p.id === selected ? ' checked' : ''}></label></li>`
    )
  }).join('')
  return `<fieldset class="pp-fieldset"><legend class="visually-hidden">How many minutes</legend><ul class="list" role="list">${rows}</ul></fieldset>`
}

function presetOf(child: ChildRecord): Preset['id'] {
  const match = PRESETS.find((p) => p.minutesPerQuest === child.rules.minutesPerQuest && p.dailyMaxMinutes === child.rules.dailyMaxMinutes)
  return match?.id ?? 'standard'
}

export function mountStepTwo(host: HTMLElement, session: Session, child: ChildRecord, scope: Scope): void {
  let preset: Preset['id'] = presetOf(child)
  let schedule: Schedule = child.schedule.enabled ? child.schedule : ONBOARDING_SCHEDULE
  let tz = session.profile().timezone || Intl.DateTimeFormat().resolvedOptions().timeZone
  let open = false
  const h24 = session.clock().h24

  const body =
    `<p class="pp-onb__help ink-2">You can change any of this later.</p>` +
    presetRows(preset) +
    `<div class="section">${sectionLabel('Play hours and bedtime')}` +
    `<div class="list-row">${switchRow({ id: 'onb-hours', label: 'Turn on play hours', checked: schedule.enabled })}</div>` +
    `<p class="pp-preview" data-preview aria-live="polite"></p>` +
    button({ label: 'Edit times', variant: 'quiet', flush: true, attrs: { 'data-edit': '', 'aria-expanded': 'false', 'aria-controls': 'onb-times' } }) +
    `<div class="pp-sched" id="onb-times" hidden>${windowsMarkup(schedule, 'onb')}<div class="pp-sched__group"><span class="pp-sched__label">Bedtime</span>${bedtimeMarkup(schedule, 'onb')}</div></div>` +
    `</div>` +
    `<p class="t-small ink-2 pp-tzline">Times are in <span data-tz>${esc(tzLabel(tz))}</span>. ${button({ label: 'Change', variant: 'quiet', size: 'S', className: 'pp-inline-btn', flush: true, attrs: { 'data-change-tz': '', 'aria-label': 'Change time zone' } })}</p>`
  const bar = `<p class="pp-onb__error" role="alert" hidden></p>` + button({ label: 'Continue', variant: 'primary', size: 'L', block: true, attrs: { 'data-continue': '' } })
  host.innerHTML = frame(2, `Set the deal for ${child.nickname}`, body, bar)

  const errors = () => validateRules({ ...child.rules }, schedule, h24)
  const refresh = () => {
    const preview = host.querySelector<HTMLElement>('[data-preview]')
    if (preview) preview.textContent = schedulePreview(child.nickname, schedule, h24)
    const edit = host.querySelector<HTMLElement>('[data-edit]')
    if (edit) edit.hidden = !schedule.enabled
    const times = host.querySelector<HTMLElement>('#onb-times')
    if (times) times.hidden = !schedule.enabled || !open
    showScheduleErrors(host, errors())
  }
  refresh()

  const hours = host.querySelector<HTMLElement>('.switch-row')?.parentElement
  if (hours)
    scope.add(
      bindSwitch(hours, (on) => {
        schedule = { ...schedule, enabled: on }
        refresh()
      }),
    )
  const times = host.querySelector<HTMLElement>('#onb-times')
  if (times)
    bindSchedule(times, scope, () => schedule, (next) => {
      schedule = next
      refresh()
    })

  const showError = (text: string) => {
    const err = host.querySelector<HTMLElement>('.pp-onb__error')
    if (!err) return
    err.textContent = text
    err.hidden = false
  }

  const submit = async (btn: HTMLElement) => {
    if (Object.keys(errors()).length) {
      open = true
      refresh()
      host.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      showError('Fix the highlighted times first.')
      return
    }
    const p = PRESETS.find((x) => x.id === preset) ?? PRESETS[1]
    setBusy(btn, true)
    const rules = { ...child.rules, minutesPerQuest: p?.minutesPerQuest ?? 10, dailyMaxMinutes: p?.dailyMaxMinutes ?? 60 }
    const saved = await api.saveRules(child.id, rules, schedule)
    const prof = saved.ok ? await api.updateProfile(session.userId, { timezone: tz }) : saved
    if (scope.dead) return
    setBusy(btn, false)
    if (!saved.ok || !prof.ok) {
      showError(prof.ok ? 'Couldn’t save. Your choices are still here. Try again.' : prof.error)
      return
    }
    session.setProfile({ ...session.profile(), timezone: tz })
    saveProgress(session.userId, { childId: child.id, step: 3 })
    void session.store.refresh()
    session.go('#onboarding/3')
  }

  scope.listen(host, 'change', (e) => {
    const radio = (e.target as HTMLElement).closest<HTMLInputElement>('input[name="preset"]')
    if (radio) preset = radio.value as Preset['id']
  })
  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-edit]')) {
      open = !open
      const edit = t.closest('[data-edit]')
      edit?.setAttribute('aria-expanded', String(open))
      const label = edit?.querySelector('.btn__label')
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
    if (go) void submit(go)
  })
}
