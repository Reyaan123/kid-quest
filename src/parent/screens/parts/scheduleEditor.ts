/**
 * Play hours + bedtime rows (DESIGN 14.6, v2): Settings-style cells with the times at the trailing
 * edge. Shared by onboarding step 2 and Rules. Native time inputs in 5-minute steps; an error
 * appears under the row that causes it.
 */
import { esc } from '../../../shared/dom'
import { TriangleAlert, icon } from '../../../shared/icons'
import { bindChipToggles, chipToggles } from '../../../shared/ui'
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

const inputId = (prefix: string, key: string) => `${prefix}-${key.replace('.', '-')}`

function timeInput(prefix: string, key: RuleField, label: string, value: string): string {
  return `<span class="pp-time" data-field="${esc(key)}"><input type="time" class="input input--time" step="300" id="${esc(inputId(prefix, key))}" value="${esc(value)}" aria-label="${esc(label)}" data-sched="${esc(key)}"></span>`
}

/** A cell: title on the leading side, one or two times trailing. */
function timeRow(title: string, controls: string, sub = ''): string {
  return (
    `<li><div class="list-row pp-trow"><span class="list-row__text"><span class="list-row__title">${esc(title)}</span>${sub ? `<span class="list-row__sub">${esc(sub)}</span>` : ''}</span>` +
    `<span class="pp-trow__ctl">${controls}</span></div></li>`
  )
}

/** The school-day picker as a cell. */
export function daysRow(s: Schedule, prefix: string): string {
  return (
    `<li><div class="list-row pp-days"><span class="list-row__title" id="${prefix}-days-label">School days</span>` +
    chipToggles({ labelledBy: `${prefix}-days-label`, days: true, values: s.schoolDays.map(String), options: DAYS }) +
    `</div></li>`
  )
}

/** "From" and "Until" cells for one kind of day (Screen Time's Downtime layout). */
export function windowRowsFor(s: Schedule, prefix: string, kind: 'school' | 'free'): string {
  const day = kind === 'school' ? 'School days' : 'Other days'
  return (
    timeRow('From', timeInput(prefix, `${kind}.playFrom`, `${day}, play from`, s[kind].playFrom)) +
    timeRow('Until', timeInput(prefix, `${kind}.playUntil`, `${day}, play until`, s[kind].playUntil))
  )
}

/** School days + both windows in one list (onboarding's compact editor). */
export function windowRows(s: Schedule, prefix: string): string {
  return daysRow(s, prefix) + windowRowsFor(s, prefix, 'school').replace(/>From</, '>School days from<').replace(/>Until</, '>School days until<') + windowRowsFor(s, prefix, 'free').replace(/>From</, '>Other days from<').replace(/>Until</, '>Other days until<')
}

/** Bedtime and wake, as cells. */
export function bedtimeRows(s: Schedule, prefix: string): string {
  return (
    timeRow('School nights', timeInput(prefix, 'school.bedtime', 'Bedtime on school nights', s.school.bedtime)) +
    timeRow('Other nights', timeInput(prefix, 'free.bedtime', 'Bedtime on other nights', s.free.bedtime)) +
    timeRow('Back on at', timeInput(prefix, 'wake', 'Everything back on at', s.wake), 'Videos, games and practice')
  )
}

function setTime(s: Schedule, key: string, value: string): Schedule {
  if (key === 'wake') return { ...s, wake: value }
  const [part, field] = key.split('.') as ['school' | 'free', 'playFrom' | 'playUntil' | 'bedtime']
  return { ...s, [part]: { ...s[part], [field]: value } }
}

/** Wire every time input and the school-day chips inside `root`. */
export function bindSchedule(root: HTMLElement, scope: Scope, get: () => Schedule, onChange: (s: Schedule) => void): void {
  const apply = (e: Event) => {
    const input = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-sched]')
    if (!input || !/^\d\d:\d\d$/.test(input.value)) return
    onChange(setTime(get(), input.dataset.sched ?? '', input.value))
  }
  scope.listen(root, 'change', apply)
  scope.listen(root, 'input', apply)
  bindDayChips(root, scope, get, onChange)
}

/** Wire the school-day chips inside `root` (call again after re-rendering them). */
export function bindDayChips(root: HTMLElement, scope: Scope, get: () => Schedule, onChange: (s: Schedule) => void): void {
  for (const group of root.querySelectorAll<HTMLElement>('.chip-group--days')) {
    if (group.dataset.bound !== undefined) continue
    group.dataset.bound = ''
    scope.add(bindChipToggles(group, (values) => onChange({ ...get(), schoolDays: values.map(Number).sort((a, b) => a - b) })))
  }
}

/** Put (or clear) inline errors under the rows whose times are wrong. */
export function showScheduleErrors(root: HTMLElement, errors: RuleErrors): void {
  root.querySelectorAll('.pp-trow__error').forEach((e) => e.remove())
  for (const wrap of root.querySelectorAll<HTMLElement>('.pp-time[data-field]')) {
    const key = wrap.dataset.field as RuleField
    const input = wrap.querySelector<HTMLInputElement>('input')
    if (!input) continue
    const message = errors[key]
    const errId = `${input.id}-err`
    if (!message) {
      input.removeAttribute('aria-invalid')
      input.removeAttribute('aria-describedby')
      continue
    }
    input.setAttribute('aria-invalid', 'true')
    input.setAttribute('aria-describedby', errId)
    const row = wrap.closest('.pp-trow') ?? wrap
    row.insertAdjacentHTML('beforeend', `<p class="field__error pp-trow__error" id="${esc(errId)}" data-error-for="${esc(key)}">${icon(TriangleAlert, { size: 16 })}<span>${esc(message)}</span></p>`)
  }
}
