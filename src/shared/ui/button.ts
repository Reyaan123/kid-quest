import { icon, type IconNode } from '../icons'
import { esc } from '../dom'
import { attrs, cx, isKidApp, type Attrs } from './attrs'

/** primary = filled, secondary = tinted, gray = neutral fill, quiet = plain text. */
export type ButtonVariant = 'primary' | 'secondary' | 'gray' | 'quiet' | 'danger' | 'danger-quiet'
export type ButtonSize = 'L' | 'M' | 'S'

export interface ButtonOptions {
  label: string
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconNode
  /** Full width always (`true`) or only below 768 px (`'phone'`). */
  block?: boolean | 'phone'
  /** Remove side padding (quiet buttons aligned with text). */
  flush?: boolean
  type?: 'button' | 'submit'
  /** Renders an <a> instead of a <button>. */
  href?: string
  disabled?: boolean
  /** Id of the element that explains why it is disabled (keeps the button focusable). */
  describedBy?: string
  busy?: boolean
  className?: string
  attrs?: Attrs
}

const SPINNER = '<span class="spinner" aria-hidden="true"></span>'

function buttonClass(o: ButtonOptions): string {
  return cx(
    'btn',
    `btn--${o.variant ?? 'secondary'}`,
    `btn--${(o.size ?? 'M').toLowerCase()}`,
    o.block === true && 'btn--block',
    o.block === 'phone' && 'btn--block-phone',
    o.flush && 'btn--flush',
    o.className,
  )
}

/** DESIGN 13.1. One primary per view; label is a verb that says what happens. */
export function button(o: ButtonOptions): string {
  const glyph = o.busy ? SPINNER : o.icon ? icon(o.icon, { size: 20 }) : ''
  const inner = `${glyph}<span class="btn__label">${esc(o.label)}</span>`
  const state: Attrs = {
    class: buttonClass(o),
    'aria-disabled': o.disabled ? 'true' : undefined,
    'aria-describedby': o.describedBy,
    'aria-busy': o.busy ? 'true' : undefined,
    ...o.attrs,
  }
  if (o.href !== undefined) return `<a${attrs({ href: o.href, ...state })}>${inner}</a>`
  return `<button${attrs({ type: o.type ?? 'button', ...state })}>${inner}</button>`
}

export interface IconButtonOptions {
  icon: IconNode
  /** Required accessible name. */
  label: string
  variant?: 'plain' | 'secondary'
  disabled?: boolean
  className?: string
  attrs?: Attrs
}

/** DESIGN 13.2. 44 x 44 (child 56 x 56), always labelled. */
export function iconButton(o: IconButtonOptions): string {
  const size = isKidApp() ? 24 : 20
  return `<button${attrs({
    type: 'button',
    class: cx('icon-btn', o.variant === 'secondary' && 'icon-btn--secondary', o.className),
    'aria-label': o.label,
    'aria-disabled': o.disabled ? 'true' : undefined,
    ...o.attrs,
  })}>${icon(o.icon, { size })}</button>`
}

const savedGlyph = new WeakMap<HTMLElement, string>()

/** Busy state: keeps the label, swaps the icon for the spinner, ignores clicks (see initUi). */
export function setBusy(el: HTMLElement, busy: boolean): void {
  const current = el.querySelector('.icon, .spinner')
  if (busy) {
    if (el.getAttribute('aria-busy') === 'true') return
    el.setAttribute('aria-busy', 'true')
    if (current) savedGlyph.set(el, current.outerHTML)
    if (current) current.outerHTML = SPINNER
    else el.insertAdjacentHTML('afterbegin', SPINNER)
    return
  }
  el.removeAttribute('aria-busy')
  const spinner = el.querySelector('.spinner')
  const glyph = savedGlyph.get(el)
  if (spinner && glyph) spinner.outerHTML = glyph
  else spinner?.remove()
  savedGlyph.delete(el)
}

export function setDisabled(el: HTMLElement, disabled: boolean, describedBy?: string): void {
  if (disabled) el.setAttribute('aria-disabled', 'true')
  else el.removeAttribute('aria-disabled')
  if (disabled && describedBy) el.setAttribute('aria-describedby', describedBy)
  else if (!disabled) el.removeAttribute('aria-describedby')
}

/** True when a click on this control must be ignored (aria-disabled or busy). */
export function isInactive(el: Element): boolean {
  return el.getAttribute('aria-disabled') === 'true' || el.getAttribute('aria-busy') === 'true'
}
