import { showToast } from './ui/toast'

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** Escape text before putting it inside an HTML template. */
export function esc(text: string | number): string {
  return String(text).replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c)
}

/** Build one element from trusted template markup (dynamic parts must go through esc). */
export function html<T extends HTMLElement = HTMLElement>(markup: string): T {
  const tpl = document.createElement('template')
  tpl.innerHTML = markup.trim()
  const node = tpl.content.firstElementChild
  if (!node) throw new Error('Template produced no element')
  return node as T
}

export function find<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
  const node = root.querySelector<T>(selector)
  if (!node) throw new Error(`Missing element: ${selector}`)
  return node
}

/**
 * Compatibility wrapper for the old toast API. New code: `showToast` from './ui/toast'
 * (one toast at a time, optional action). `tone` is ignored: DESIGN 13.12 has a single style.
 */
export function toast(message: string, _tone: 'info' | 'good' | 'warn' = 'info'): void {
  showToast(message)
}

/**
 * Retired: DESIGN 9 forbids confetti and particles. Kept as a no-op so old callers compile.
 * @deprecated
 */
export function confetti(_count = 60): void {
  /* intentionally empty */
}

/** Fires `onHold` only after the element is pressed for `ms` (keeps small fingers out). */
export function onLongPress(target: HTMLElement, ms: number, onHold: () => void): () => void {
  let timer = 0
  const start = (e: PointerEvent) => {
    e.preventDefault()
    target.classList.add('holding')
    timer = window.setTimeout(() => {
      target.classList.remove('holding')
      onHold()
    }, ms)
  }
  const cancel = () => {
    target.classList.remove('holding')
    window.clearTimeout(timer)
  }
  target.addEventListener('pointerdown', start)
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) target.addEventListener(type, cancel)
  target.addEventListener('contextmenu', (e) => e.preventDefault())
  return cancel
}
