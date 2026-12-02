/**
 * DESIGN 13.12 toast. One at a time (a new one replaces the old), role="status" region,
 * auto-dismiss after 4 s (8 s with an action), out over --d-fast.
 */
export interface ToastOptions {
  action?: { label: string; onClick: () => void }
  /** Override the dismiss delay (ms). */
  duration?: number
}

export const TOAST_MS = 4000
export const TOAST_ACTION_MS = 8000
const OUT_MS = 120

let timer = 0

/**
 * The single polite live region. initUi() creates it at boot so the first toast is announced
 * (screen readers often miss text added to a region inserted in the same tick).
 */
export function ensureToastRegion(): HTMLElement {
  let el = document.querySelector<HTMLElement>('.toast-region')
  if (!el) {
    el = document.createElement('div')
    el.className = 'toast-region'
    el.setAttribute('role', 'status')
    el.setAttribute('aria-live', 'polite')
    el.setAttribute('aria-atomic', 'true')
    document.body.append(el)
  }
  return el
}

export function dismissToast(): void {
  window.clearTimeout(timer)
  const current = document.querySelector<HTMLElement>('.toast-region .toast')
  if (!current) return
  current.dataset.leaving = ''
  window.setTimeout(() => current.remove(), OUT_MS)
}

export function showToast(message: string, options: ToastOptions = {}): HTMLElement {
  const fresh = !document.querySelector('.toast-region')
  const host = ensureToastRegion()
  window.clearTimeout(timer)
  host.replaceChildren()
  const note = document.createElement('div')
  note.className = 'toast'
  const text = document.createElement('span')
  text.className = 'toast__text'
  text.textContent = message
  note.append(text)
  if (options.action) {
    const { label, onClick } = options.action
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'toast__action'
    btn.textContent = label
    btn.addEventListener('click', () => {
      // Dismiss first so a follow-up toast from onClick (Undo -> Restored) stays up.
      dismissToast()
      onClick()
    })
    note.append(btn)
  }
  if (fresh) requestAnimationFrame(() => host.append(note))
  else host.append(note)
  const ms = options.duration ?? (options.action ? TOAST_ACTION_MS : TOAST_MS)
  timer = window.setTimeout(dismissToast, ms)
  return note
}
