import { esc, find, html } from '../shared/dom'
import { extraIcon } from './kidArt'

const PIN_LENGTH = 4
const DELETE_KEY = 'del'
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', DELETE_KEY]

export interface PinPad {
  readonly element: HTMLElement
  /** Clear the dots and optionally show a message (shakes on error). */
  reset(message?: string, isError?: boolean): void
  setTitle(title: string): void
  setDisabled(disabled: boolean): void
}

export function createPinPad(title: string, onComplete: (pin: string) => void): PinPad {
  let entry = ''
  let disabled = false
  const element = html(`
    <div class="pin-pad">
      <h2 class="pin-title">${esc(title)}</h2>
      <div class="pin-dots" aria-hidden="true">${'<span></span>'.repeat(PIN_LENGTH)}</div>
      <p class="pin-msg" aria-live="polite"></p>
      <div class="pin-keys">
        ${KEYS.map((k) =>
          k === ''
            ? '<span></span>'
            : `<button class="pin-key" data-key="${k}" aria-label="${k === DELETE_KEY ? 'Delete' : k}">${k === DELETE_KEY ? extraIcon('del', 26) : k}</button>`,
        ).join('')}
      </div>
    </div>`)
  const dots = Array.from(element.querySelectorAll('.pin-dots span'))
  const msg = find(element, '.pin-msg')

  const paint = () => dots.forEach((d, i) => d.classList.toggle('is-filled', i < entry.length))

  const press = (key: string) => {
    if (disabled) return
    if (key === DELETE_KEY) entry = entry.slice(0, -1)
    else if (entry.length < PIN_LENGTH) entry += key
    paint()
    if (entry.length === PIN_LENGTH) {
      const pin = entry
      window.setTimeout(() => onComplete(pin), 120)
    }
  }

  element.querySelectorAll<HTMLButtonElement>('.pin-key').forEach((btn) => {
    btn.addEventListener('click', () => press(btn.dataset.key ?? ''))
  })
  element.addEventListener('keydown', (e) => {
    if (/^\d$/.test(e.key)) press(e.key)
    else if (e.key === 'Backspace') press(DELETE_KEY)
  })
  element.tabIndex = -1

  return {
    element,
    reset(message = '', isError = false) {
      entry = ''
      paint()
      msg.textContent = message
      msg.classList.toggle('is-error', isError)
      if (isError) {
        element.classList.remove('shake')
        void element.offsetWidth
        element.classList.add('shake')
      }
    },
    setTitle(next: string) {
      find(element, '.pin-title').textContent = next
    },
    setDisabled(next: boolean) {
      disabled = next
      element.classList.toggle('is-disabled', next)
    },
  }
}
