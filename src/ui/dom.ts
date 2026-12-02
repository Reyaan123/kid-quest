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

export function toast(message: string, tone: 'info' | 'good' | 'warn' = 'info'): void {
  let shelf = document.querySelector<HTMLElement>('.toast-shelf')
  if (!shelf) {
    shelf = html('<div class="toast-shelf" role="status" aria-live="polite"></div>')
    document.body.append(shelf)
  }
  const note = html(`<div class="toast toast--${tone}">${esc(message)}</div>`)
  shelf.append(note)
  window.setTimeout(() => note.classList.add('toast--leaving'), 2600)
  window.setTimeout(() => note.remove(), 3100)
}

const CONFETTI_COLORS = ['#ff6b9d', '#ffd166', '#06d6a0', '#4cc9f0', '#9b5de5', '#ff9f1c']

export function confetti(count = 60): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const layer = html('<div class="confetti" aria-hidden="true"></div>')
  for (let i = 0; i < count; i++) {
    const bit = document.createElement('i')
    bit.style.left = `${Math.random() * 100}%`
    bit.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length] ?? '#fff'
    bit.style.animationDelay = `${Math.random() * 0.4}s`
    bit.style.animationDuration = `${1.6 + Math.random() * 1.4}s`
    bit.style.setProperty('--spin', `${Math.random() * 720 - 360}deg`)
    bit.style.setProperty('--drift', `${Math.random() * 160 - 80}px`)
    layer.append(bit)
  }
  document.body.append(layer)
  window.setTimeout(() => layer.remove(), 3500)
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
