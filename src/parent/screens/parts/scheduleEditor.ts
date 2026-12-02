/**
 * Play hours + bedtime controls (DESIGN 14.6), shared by onboarding step 2 ("Edit times") and
 * Rules. Native time inputs in 5-minute steps; errors show inline at the offending field.
 */
import { esc } from '../../../shared/dom'
import { TriangleAlert, icon } from '../../../shared/icons'
import { bindChipToggles, chipToggles, timeField } from '../../../shared/ui'
import type { Scope } from '../../app/scope'
import type { Schedule } from '../../lib/model'
import type { RuleErrors, RuleField } from '../../lib/rules'

const DAYS = [
  { value: '1', label: 'M', ariaLabel: 'Monday' },
  { value: '2', label: 'T', ariaLabel: 'Tuesday' },
  { value: '3', label: 'W', ariaLabel: 'Wednesday' },
  { value: '4', label: 'T', ariaLabel: 'Thursday' },
  { value: '5', label: 'F', ariaLabel: 'Friday' },
  { value: '6', label: 'S', ariaLabel: 'Saturday' },
  { value: '7', label: 'S', ariaLabel: 'Sunday' },
]

function time(prefix: string, key: RuleField, label: string, value: string): string {
  return `<div class="pp-time" data-field="${esc(key)}">${timeField({ id: `${prefix}-${key.replace('.', '-')}`, label, value, attrs: { 'data-sched': key } })}</div>`
}

/** Play hours windows + school days (shown only when play hours are on). */
export function windowsMarkup(s: Schedule, prefix: string): string {
  return (
    `<div class="pp-sched__group"><span class="pp-sched__label" id="${prefix}-days-label">School days</span>` +
    chipToggles({ labelledBy: `${prefix}-days-label`, days: true, values: s.schoolDays.map(String), options: DAYS }) +
    `</div>` +
    `<div class="pp-sched__group"><span class="pp-sched__label">Play on school days</span><div class="pp-sched__pair">` +
    time(prefix, 'school.playFrom', 'From', s.school.playFrom) +
    time(prefix, 'school.playUntil', 'Until', s.school.playUntil) +
    `</div></div>` +
    `<div class="pp-sched__group"><span class="pp-sched__label">Play on other days</span><div class="pp-sched__pair">` +
    time(prefix, 'free.playFrom', 'From', s.free.playFrom) +
    time(prefix, 'free.playUntil', 'Until', s.free.playUntil) +
    `</div></div>`
  )
}

/** Bedtime and wake. */
export function bedtimeMarkup(s: Schedule, prefix: string): string {
  return (
    `<div class="pp-sched__pair pp-sched__pair--three">` +
    time(prefix, 'school.bedtime', 'School nights', s.school.bedtime) +
    time(prefix, 'free.bedtime', 'Other nights', s.free.bedtime) +
    time(prefix, 'wake', 'Everything back on', s.wake) +
    `</div>`
  )
}

function setTime(s: Schedule, key: string, value: string): Schedule {
  if (key === 'wake') return { ...s, wake: value }
  const [part, field] = key.split('.') as ['school' | 'free', 'playFrom' | 'playUntil' | 'bedtime']
  return { ...s, [part]: { ...s[part], [field]: value } }
}

/** Wire every time input and the school-day chips inside `root`. */
export function bindSchedule(root: HTMLElement, scope: Scope, get: () => Schedule, onChange: (s: Schedule) => void): void {
  scope.listen(root, 'change', (e) => {
    const input = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-sched]')
    if (!input || !input.value) return
    onChange(setTime(get(), input.dataset.sched ?? '', input.value))
  })
  scope.listen(root, 'input', (e) => {
    const input = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-sched]')
    if (!input || !/^\d\d:\d\d$/.test(input.value)) return
    onChange(setTime(get(), input.dataset.sched ?? '', input.value))
  })
  for (const group of root.querySelectorAll<HTMLElement>('.chip-group--days')) {
    scope.add(
      bindChipToggles(group, (values) => onChange({ ...get(), schoolDays: values.map(Number).sort((a, b) => a - b) })),
    )
  }
}

/** Put (or clear) inline errors next to schedule fields. */
export function showScheduleErrors(root: HTMLElement, errors: RuleErrors): void {
  for (const wrap of root.querySelectorAll<HTMLElement>('[data-field]')) {
    const key = wrap.dataset.field as RuleField
    const input = wrap.querySelector<HTMLInputElement>('input, [role="group"]')
    wrap.querySelector('.field__error')?.remove()
    const message = errors[key]
    if (!input) continue
    const errId = `${input.id || key}-err`
    const described = (input.getAttribute('aria-describedby') ?? '').split(' ').filter((x) => x && x !== errId)
    if (!message) {
      input.removeAttribute('aria-invalid')
      if (described.length) input.setAttribute('aria-describedby', described.join(' '))
      else input.removeAttribute('aria-describedby')
      continue
    }
    input.setAttribute('aria-invalid', 'true')
    input.setAttribute('aria-describedby', [errId, ...described].join(' '))
    wrap.insertAdjacentHTML('beforeend', `<p class="field__error" id="${esc(errId)}">${icon(TriangleAlert, { size: 16 })}<span>${esc(message)}</span></p>`)
  }
}
