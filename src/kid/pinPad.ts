/** DESIGN 13.26 PIN pad: four dots, a 3 × 4 keypad of 72 px keys, a delete key, shake on error. */
import { esc, find, html } from '../shared/dom'
import { Delete, icon } from '../shared/icons'

const PIN_LENGTH = 4
const DELETE_KEY = 'del'
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', DELETE_KEY]
/** Let the fourth dot fill before the check runs. */
const SETTLE_MS = 120

export interface PinPad {
  readonly element: HTMLElement
  /** Clear the dots and optionally show a message (shakes on error). */
  reset(message?: string, isError?: boolean): void
  setTitle(title: string): void
  setDisabled(disabled: boolean): void
  destroy(): void
}

export interface PinPadOptions {
  readonly title: string
  /** h1 on a full screen, h2 inside a sheet. */
  readonly level?: 1 | 2
  readonly help?: string
  readonly onComplete: (pin: string) => void
}

function keyMarkup(k: string): string {
  if (k === '') return '<span class="pin-pad__gap" aria-hidden="true"></span>'
  if (k === DELETE_KEY) return `<button type="button" class="pin-pad__key pin-pad__key--del" data-key="${DELETE_KEY}" aria-label="Delete">${icon(Delete, { size: 28 })}</button>`
  return `<button type="button" class="pin-pad__key" data-key="${k}" aria-label="${k}">${k}</button>`
}

export function createPinPad(o: PinPadOptions): PinPad {
  let entry = ''
  let disabled = false
  let settle = 0
  const tag = o.level === 2 ? 'h2' : 'h1'
  const element = html(`
    <div class="pin-pad">
      <${tag} class="pin-pad__title" tabindex="-1">${esc(o.title)}</${tag}>
      ${o.help ? `<p class="pin-pad__help">${esc(o.help)}</p>` : ''}
      <div class="pin-pad__dots" role="img" aria-label="0 of 4 digits entered">${'<span class="pin-pad__dot"></span>'.repeat(PIN_LENGTH)}</div>
      <p class="pin-pad__msg" role="status" aria-live="polite"></p>
      <div class="pin-pad__keys">${KEYS.map(keyMarkup).join('')}</div>
    </div>`)
  const dotsBox = find(element, '.pin-pad__dots')
  const dots = [...element.querySelectorAll('.pin-pad__dot')]
  const msg = find(element, '.pin-pad__msg')
  const keys = [...element.querySelectorAll<HTMLButtonElement>('.pin-pad__key')]

  const paint = () => {
    dots.forEach((d, i) => d.classList.toggle('is-filled', i < entry.length))
    dotsBox.setAttribute('aria-label', `${entry.length} of ${PIN_LENGTH} digits entered`)
  }

  const press = (key: string) => {
    if (disabled || entry.length === PIN_LENGTH) return
    if (key === DELETE_KEY) entry = entry.slice(0, -1)
    else entry += key
    paint()
    if (entry.length === PIN_LENGTH) {
      const pin = entry
      settle = window.setTimeout(() => o.onComplete(pin), SETTLE_MS)
    }
  }

  const onClick = (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-key]')
    if (btn && element.contains(btn)) press(btn.dataset.key ?? '')
  }
  const onKey = (e: KeyboardEvent) => {
    if (!element.isConnected || e.altKey || e.ctrlKey || e.metaKey) return
    if (/^\d$/.test(e.key)) press(e.key)
    else if (e.key === 'Backspace') press(DELETE_KEY)
    else return
    e.preventDefault()
  }
  element.addEventListener('click', onClick)
  document.addEventListener('keydown', onKey)

  return {
    element,
    reset(message = '', isError = false) {
      entry = ''
      paint()
      msg.textContent = message
      msg.classList.toggle('is-error', isError)
      if (isError) {
        dotsBox.classList.remove('is-shaking')
        void dotsBox.offsetWidth
        dotsBox.classList.add('is-shaking')
      }
    },
    setTitle(next: string) {
      find(element, '.pin-pad__title').textContent = next
    },
    setDisabled(next: boolean) {
      disabled = next
      for (const k of keys) {
        if (next) k.setAttribute('aria-disabled', 'true')
        else k.removeAttribute('aria-disabled')
      }
    },
    destroy() {
      window.clearTimeout(settle)
      element.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKey)
    },
  }
}
