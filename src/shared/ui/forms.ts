import { ChevronDown, icon, Minus, Plus, TriangleAlert } from '../icons'
import { esc } from '../dom'
import { attrs, cx, uid, type Attrs } from './attrs'

export interface FieldOptions {
  label: string
  /** Defaults to a generated id. */
  id?: string
  name?: string
  value?: string
  type?: 'text' | 'email' | 'password' | 'search' | 'url' | 'tel' | 'number' | 'time'
  placeholder?: string
  help?: string
  error?: string
  autocomplete?: string
  inputmode?: string
  required?: boolean
  maxlength?: number
  attrs?: Attrs
  /** Extra class on the <input> (e.g. 'input--time'). */
  inputClass?: string
  /** Trusted markup placed right after the input inside a row (e.g. a show/hide icon button). */
  trailing?: string
}

function describedBy(id: string, o: { help?: string; error?: string }): string | undefined {
  const ids = [o.error ? `${id}-error` : '', o.help ? `${id}-help` : ''].filter(Boolean)
  return ids.length ? ids.join(' ') : undefined
}

/** Help line and error message, wired to the control by id. */
export function fieldNotes(id: string, o: { help?: string; error?: string }): string {
  const help = o.help ? `<p class="field__help" id="${esc(id)}-help">${esc(o.help)}</p>` : ''
  const error = o.error
    ? `<p class="field__error" id="${esc(id)}-error">${icon(TriangleAlert, { size: 16 })}<span>${esc(o.error)}</span></p>`
    : ''
  return error + help
}

/** DESIGN 13.3 text input with a visible label above, help below, error with icon. */
export function textField(o: FieldOptions): string {
  const id = o.id ?? uid('field')
  const input = `<input${attrs({
    class: cx('input', o.inputClass),
    id,
    name: o.name,
    type: o.type ?? 'text',
    value: o.value,
    placeholder: o.placeholder,
    autocomplete: o.autocomplete,
    inputmode: o.inputmode,
    required: o.required,
    maxlength: o.maxlength,
    'aria-invalid': o.error ? 'true' : undefined,
    'aria-describedby': describedBy(id, o),
    ...o.attrs,
  })}>`
  const control = o.trailing ? `<div class="input-row">${input}${o.trailing}</div>` : input
  return `<div class="field"><label class="field__label" for="${esc(id)}">${esc(o.label)}</label>${control}${fieldNotes(id, o)}</div>`
}

/** Native time input (iOS wheel), 5-minute steps, 128 px wide. Value is "HH:MM". */
export function timeField(o: Omit<FieldOptions, 'type'>): string {
  return textField({ ...o, type: 'time', inputClass: cx('input--time', o.inputClass), attrs: { step: 300, ...o.attrs } })
}

/** Pairing / class code: one mono field, uppercase, auto-submit handled by bindCodeInput. */
export function codeField(o: Omit<FieldOptions, 'type' | 'placeholder'> & { length?: number }): string {
  const length = o.length ?? 8
  return textField({
    ...o,
    inputClass: cx('input--code', o.inputClass),
    placeholder: 'ABCD2345'.slice(0, length),
    maxlength: length,
    autocomplete: 'one-time-code',
    attrs: { autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false', ...o.attrs },
  })
}

/** Calls onComplete with the normalised code once `length` characters are entered (typed or pasted). */
export function bindCodeInput(input: HTMLInputElement, length: number, onComplete: (code: string) => void): () => void {
  let submitted = ''
  const handler = (e: Event) => {
    if ((e as InputEvent).isComposing) return
    const clean = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, length)
    if (clean !== input.value) input.value = clean
    // Submit once per distinct full code (no double submit while the field stays full).
    if (clean.length === length && clean !== submitted) {
      submitted = clean
      onComplete(clean)
    } else if (clean.length < length) submitted = ''
  }
  input.addEventListener('input', handler)
  return () => input.removeEventListener('input', handler)
}

export interface SelectOptions extends Omit<FieldOptions, 'type' | 'placeholder' | 'trailing'> {
  options: Array<{ value: string; label: string }>
}

export function selectField(o: SelectOptions): string {
  const id = o.id ?? uid('select')
  const opts = o.options
    .map((opt) => `<option${attrs({ value: opt.value, selected: opt.value === o.value })}>${esc(opt.label)}</option>`)
    .join('')
  const select = `<select${attrs({
    class: 'input',
    id,
    name: o.name,
    'aria-invalid': o.error ? 'true' : undefined,
    'aria-describedby': describedBy(id, o),
    ...o.attrs,
  })}>${opts}</select>`
  return `<div class="field"><label class="field__label" for="${esc(id)}">${esc(o.label)}</label><div class="select">${select}${icon(ChevronDown, { size: 20 })}</div>${fieldNotes(id, o)}</div>`
}

export interface TextareaOptions extends Omit<FieldOptions, 'type' | 'trailing' | 'inputClass'> {
  rows?: number
}

/** Textarea with a counter that appears within 20% of maxlength (see bindTextareaCounter). */
export function textareaField(o: TextareaOptions): string {
  const id = o.id ?? uid('textarea')
  const area = `<textarea${attrs({
    class: 'input input--textarea',
    id,
    name: o.name,
    rows: o.rows,
    placeholder: o.placeholder,
    maxlength: o.maxlength,
    'aria-invalid': o.error ? 'true' : undefined,
    'aria-describedby': describedBy(id, o),
    ...o.attrs,
  })}>${esc(o.value ?? '')}</textarea>`
  const counter = o.maxlength ? `<span class="textarea-count" aria-hidden="true" hidden></span>` : ''
  return `<div class="field"><label class="field__label" for="${esc(id)}">${esc(o.label)}</label><div class="textarea-wrap">${area}${counter}</div>${fieldNotes(id, o)}</div>`
}

/** Counter text, or null when the count should stay hidden (more than 20% of the limit left). */
export function counterText(length: number, max: number): string | null {
  return length >= max * 0.8 ? `${length} / ${max}` : null
}

export function bindTextareaCounter(field: HTMLElement): () => void {
  const area = field.querySelector<HTMLTextAreaElement>('textarea')
  const count = field.querySelector<HTMLElement>('.textarea-count')
  const max = Number(area?.getAttribute('maxlength'))
  if (!area || !count || !max) return () => undefined
  const update = () => {
    const text = counterText(area.value.length, max)
    count.hidden = text === null
    count.textContent = text ?? ''
    count.classList.toggle('textarea-count--over', area.value.length >= max)
  }
  update()
  area.addEventListener('input', update)
  return () => area.removeEventListener('input', update)
}

export interface StepperOptions {
  /** Accessible name, e.g. "Minutes per set". */
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  id?: string
}

/** DESIGN 13.3 stepper. Behaviour (long-press repeat, min/max) comes from bindStepper. */
export function stepper(o: StepperOptions): string {
  const id = o.id ?? uid('stepper')
  const unit = o.unit ? ` <span class="stepper__unit">${esc(o.unit)}</span>` : ''
  const btn = (dir: 'down' | 'up', disabled: boolean) =>
    `<button${attrs({
      type: 'button',
      class: 'stepper__btn',
      'data-step': dir,
      'aria-label': `${dir === 'down' ? 'Decrease' : 'Increase'} ${o.label.toLowerCase()}`,
      'aria-disabled': disabled ? 'true' : undefined,
      'aria-controls': `${id}-value`,
    })}>${icon(dir === 'down' ? Minus : Plus, { size: 20 })}</button>`
  return (
    `<div${attrs({ class: 'stepper', id, role: 'group', 'aria-label': o.label, 'data-min': o.min, 'data-max': o.max, 'data-step-size': o.step ?? 1, 'data-value': o.value })}>` +
    btn('down', o.value <= o.min) +
    `<output class="stepper__value" id="${esc(id)}-value" aria-live="polite"><span class="stepper__num">${esc(o.value)}</span>${unit}</output>` +
    btn('up', o.value >= o.max) +
    `</div>`
  )
}

/** Clamp a stepped value to [min, max]. */
export function stepValue(value: number, dir: 1 | -1, step: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value + dir * step))
}

const REPEAT_DELAY = 400
const REPEAT_EVERY = 120

/** Wires +/- with long-press repeat (every 120 ms after 400 ms). `accelerate` = step used while repeating. */
export function bindStepper(root: HTMLElement, onChange: (value: number) => void, accelerate?: number): () => void {
  const min = Number(root.dataset.min)
  const max = Number(root.dataset.max)
  const step = Number(root.dataset.stepSize ?? 1)
  const num = root.querySelector<HTMLElement>('.stepper__num')
  const down = root.querySelector<HTMLElement>('[data-step="down"]')
  const up = root.querySelector<HTMLElement>('[data-step="up"]')
  let value = Number(root.dataset.value)
  let delay = 0
  let repeat = 0
  const set = (next: number) => {
    if (next === value) return
    value = next
    root.dataset.value = String(value)
    if (num) num.textContent = String(value)
    down?.setAttribute('aria-disabled', String(value <= min))
    up?.setAttribute('aria-disabled', String(value >= max))
    onChange(value)
  }
  const nudge = (dir: 1 | -1, size = step) => set(stepValue(value, dir, size, min, max))
  const stop = () => {
    window.clearTimeout(delay)
    window.clearInterval(repeat)
  }
  const start = (dir: 1 | -1) => (e: PointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    stop()
    nudge(dir)
    delay = window.setTimeout(() => {
      repeat = window.setInterval(() => nudge(dir, accelerate ?? step), REPEAT_EVERY)
    }, REPEAT_DELAY)
  }
  const key = (dir: 1 | -1) => (e: MouseEvent) => {
    // Keyboard activation (detail 0); pointer presses are handled on pointerdown.
    if (e.detail === 0) nudge(dir)
  }
  const pairs: Array<[HTMLElement | null, 1 | -1]> = [[down, -1], [up, 1]]
  const cleanups: Array<() => void> = []
  for (const [el, dir] of pairs) {
    if (!el) continue
    const onDown = start(dir)
    const onClick = key(dir)
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('click', onClick)
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(t, stop)
    cleanups.push(() => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('click', onClick)
      for (const t of ['pointerup', 'pointerleave', 'pointercancel']) el.removeEventListener(t, stop)
    })
  }
  return () => {
    stop()
    cleanups.forEach((fn) => fn())
  }
}

/**
 * Deferred errors: inside `form`, a field's error message and red ring stay hidden until the person
 * leaves that field (blur) or submits the form, so nothing is red before anyone has typed.
 * Re-rendered fields keep their touched state when they carry the same id. Returns a cleanup.
 */
export function bindDeferredErrors(form: HTMLElement): () => void {
  form.setAttribute('data-defer-errors', '')
  const touched = new Set<string>()
  const mark = (field: Element | null) => {
    if (!(field instanceof HTMLElement)) return
    field.setAttribute('data-touched', '')
    const id = field.querySelector('.input')?.id
    if (id) touched.add(id)
  }
  const restore = () => {
    for (const field of form.querySelectorAll<HTMLElement>('.field')) {
      const id = field.querySelector('.input')?.id
      if (id && touched.has(id)) field.setAttribute('data-touched', '')
    }
  }
  const onBlur = (e: Event) => mark((e.target as Element | null)?.closest('.field') ?? null)
  const onSubmit = () => form.querySelectorAll('.field').forEach(mark)
  form.addEventListener('focusout', onBlur)
  form.addEventListener('submit', onSubmit, true)
  const observer = typeof MutationObserver !== 'undefined' ? new MutationObserver(restore) : null
  observer?.observe(form, { childList: true, subtree: true })
  return () => {
    form.removeAttribute('data-defer-errors')
    form.removeEventListener('focusout', onBlur)
    form.removeEventListener('submit', onSubmit, true)
    observer?.disconnect()
  }
}

/** Mark every field in `form` as touched (call when a non-submit button validates the form). */
export function revealErrors(form: HTMLElement): void {
  form.querySelectorAll('.field').forEach((f) => f.setAttribute('data-touched', ''))
}
