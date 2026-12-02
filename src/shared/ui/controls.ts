import { Check, icon } from '../icons'
import { esc } from '../dom'
import { attrs, cx, uid } from './attrs'

export interface Option<V extends string = string> {
  value: V
  label: string
  /** Accessible name when the visible label is abbreviated (e.g. "K" -> "Kindergarten"). */
  ariaLabel?: string
  disabled?: boolean
}

export interface SegmentedOptions<V extends string = string> {
  /** Accessible name of the group (or pass labelledBy). */
  label?: string
  labelledBy?: string
  options: Array<Option<V>>
  value: V
  name?: string
  className?: string
}

/** DESIGN 13.4. role=radiogroup; arrow keys move and select (bindRadioGroup). */
export function segmented<V extends string>(o: SegmentedOptions<V>): string {
  const hasValue = o.options.some((x) => x.value === o.value)
  const items = o.options
    .map((opt, i) => {
      const on = opt.value === o.value
      const focusable = on || (!hasValue && i === 0)
      return `<button${attrs({
        type: 'button',
        class: 'segmented__item',
        role: 'radio',
        'aria-checked': String(on),
        'aria-label': opt.ariaLabel,
        'aria-disabled': opt.disabled ? 'true' : undefined,
        tabindex: focusable ? 0 : -1,
        'data-value': opt.value,
      })}>${esc(opt.label)}</button>`
    })
    .join('')
  return `<div${attrs({
    class: cx('segmented', o.className),
    role: 'radiogroup',
    'aria-label': o.label,
    'aria-labelledby': o.labelledBy,
    'data-name': o.name,
  })}>${items}</div>`
}

export interface ChipChoiceOptions<V extends string = string> extends SegmentedOptions<V> {
  /** Stack full width (child request reasons on phone). */
  stack?: boolean
}

/** DESIGN 13.6 selectable chips as a single-choice radio group. */
export function chipChoices<V extends string>(o: ChipChoiceOptions<V>): string {
  const hasValue = o.options.some((x) => x.value === o.value)
  const items = o.options
    .map((opt, i) => {
      const on = opt.value === o.value
      const focusable = on || (!hasValue && i === 0)
      return `<button${attrs({
        type: 'button',
        class: 'select-chip',
        role: 'radio',
        'aria-checked': String(on),
        'aria-label': opt.ariaLabel,
        'aria-disabled': opt.disabled ? 'true' : undefined,
        tabindex: focusable ? 0 : -1,
        'data-value': opt.value,
      })}>${icon(Check, { size: 16 })}<span>${esc(opt.label)}</span></button>`
    })
    .join('')
  return `<div${attrs({
    class: cx('chip-group', o.stack && 'chip-group--stack', o.className),
    role: 'radiogroup',
    'aria-label': o.label,
    'aria-labelledby': o.labelledBy,
  })}>${items}</div>`
}

export interface ChipToggleOptions {
  label?: string
  labelledBy?: string
  options: Option[]
  values: string[]
  /** Seven equal square-ish cells without the check glyph (school days M T W T F S S). */
  days?: boolean
}

/** Multi-select chips (school days M T W T F S S): each chip is a checkbox. */
export function chipToggles(o: ChipToggleOptions): string {
  const items = o.options
    .map((opt) => {
      const on = o.values.includes(opt.value)
      return `<button${attrs({
        type: 'button',
        class: 'select-chip',
        role: 'checkbox',
        'aria-checked': String(on),
        'aria-label': opt.ariaLabel,
        'aria-disabled': opt.disabled ? 'true' : undefined,
        'data-value': opt.value,
      })}>${icon(Check, { size: 16 })}<span>${esc(opt.label)}</span></button>`
    })
    .join('')
  return `<div${attrs({ class: cx('chip-group', o.days && 'chip-group--days'), role: 'group', 'aria-label': o.label, 'aria-labelledby': o.labelledBy })}>${items}</div>`
}

/** Toggle behaviour for chipToggles(). */
export function bindChipToggles(group: HTMLElement, onChange: (values: string[]) => void): () => void {
  const handler = (e: Event) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>('[role="checkbox"]')
    if (!chip || !group.contains(chip) || chip.getAttribute('aria-disabled') === 'true') return
    chip.setAttribute('aria-checked', String(chip.getAttribute('aria-checked') !== 'true'))
    const values = [...group.querySelectorAll<HTMLElement>('[role="checkbox"][aria-checked="true"]')].map((c) => c.dataset.value ?? '')
    onChange(values)
  }
  group.addEventListener('click', handler)
  return () => group.removeEventListener('click', handler)
}

/** Index of the next enabled item when moving by `dir` (wraps around). */
export function nextIndex(enabled: boolean[], from: number, dir: 1 | -1): number {
  const n = enabled.length
  for (let step = 1; step <= n; step++) {
    const i = (((from + dir * step) % n) + n) % n
    if (enabled[i]) return i
  }
  return from
}

/** Radio-group behaviour for segmented() and chipChoices(): click, arrows, Home/End. */
export function bindRadioGroup(group: HTMLElement, onChange: (value: string) => void): () => void {
  const radios = () => [...group.querySelectorAll<HTMLElement>('[role="radio"]')]
  const select = (target: HTMLElement, focus: boolean) => {
    if (target.getAttribute('aria-disabled') === 'true') return
    const changed = target.getAttribute('aria-checked') !== 'true'
    for (const r of radios()) {
      const on = r === target
      r.setAttribute('aria-checked', String(on))
      r.tabIndex = on ? 0 : -1
    }
    if (focus) target.focus()
    if (changed) onChange(target.dataset.value ?? '')
  }
  const onClick = (e: Event) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[role="radio"]')
    if (target && group.contains(target)) select(target, false)
  }
  const onKey = (e: KeyboardEvent) => {
    const list = radios()
    const current = list.indexOf(document.activeElement as HTMLElement)
    if (current < 0) return
    const enabled = list.map((r) => r.getAttribute('aria-disabled') !== 'true')
    const keys: Record<string, () => number> = {
      ArrowRight: () => nextIndex(enabled, current, 1),
      ArrowDown: () => nextIndex(enabled, current, 1),
      ArrowLeft: () => nextIndex(enabled, current, -1),
      ArrowUp: () => nextIndex(enabled, current, -1),
      Home: () => nextIndex(enabled, -1 + list.length, 1),
      End: () => nextIndex(enabled, 0, -1),
    }
    const move = keys[e.key]
    if (!move || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    const target = list[move()]
    if (target) select(target, true)
  }
  group.addEventListener('click', onClick)
  group.addEventListener('keydown', onKey)
  return () => {
    group.removeEventListener('click', onClick)
    group.removeEventListener('keydown', onKey)
  }
}

export interface SwitchOptions {
  label: string
  checked: boolean
  help?: string
  disabled?: boolean
  id?: string
  name?: string
}

/** DESIGN 13.5. A row with a visible label; the switch itself is role=switch. */
export function switchRow(o: SwitchOptions): string {
  const id = o.id ?? uid('switch')
  const help = o.help ? `<span class="switch-row__help" id="${esc(id)}-help">${esc(o.help)}</span>` : ''
  return (
    `<div class="switch-row" data-switch-row>` +
    `<span class="switch-row__text"><span class="switch-row__label" id="${esc(id)}-label">${esc(o.label)}</span>${help}</span>` +
    `<button${attrs({
      type: 'button',
      class: 'switch',
      id,
      role: 'switch',
      name: o.name,
      'aria-checked': String(o.checked),
      'aria-labelledby': `${id}-label`,
      'aria-describedby': o.help ? `${id}-help` : undefined,
      'aria-disabled': o.disabled ? 'true' : undefined,
    })}></button></div>`
  )
}

/** Toggle behaviour; a click anywhere on the row flips the switch. */
export function bindSwitch(row: HTMLElement, onChange: (checked: boolean) => void): () => void {
  const sw = row.matches('[role="switch"]') ? row : row.querySelector<HTMLElement>('[role="switch"]')
  if (!sw) return () => undefined
  const handler = (e: Event) => {
    if (sw.getAttribute('aria-disabled') === 'true') return
    if (e.target !== sw && (e.target as HTMLElement).closest('button, a, input') !== null) return
    const next = sw.getAttribute('aria-checked') !== 'true'
    sw.setAttribute('aria-checked', String(next))
    onChange(next)
  }
  row.addEventListener('click', handler)
  return () => row.removeEventListener('click', handler)
}

export interface CheckOptions {
  label: string
  checked?: boolean
  name?: string
  value?: string
  id?: string
  disabled?: boolean
}

/** Native checkbox / radio restyled (DESIGN tokens), label is the whole 44 px row. */
export function checkLine(o: CheckOptions & { type?: 'checkbox' | 'radio' }): string {
  const type = o.type ?? 'checkbox'
  const id = o.id ?? uid(type)
  const input = `<input${attrs({
    type,
    class: type === 'radio' ? 'radio' : 'check',
    id,
    name: o.name,
    value: o.value,
    checked: o.checked,
    disabled: o.disabled,
  })}>`
  return `<label class="choice-line" for="${esc(id)}">${input}<span>${esc(o.label)}</span></label>`
}
