import { icon, X } from '../icons'
import { esc } from '../dom'
import { attrs, cx, uid } from './attrs'
import { button } from './button'

export interface SheetOptions {
  title: string
  /** Trusted markup for the body (build it with the ui helpers; escape dynamic text). */
  body: string
  /** 640 px centred dialog on tablet/desktop instead of 480. */
  wide?: boolean
  /** false = no scrim/Escape/X close (time's up). Default true. */
  dismissible?: boolean
  onClose?: () => void
  closeLabel?: string
  /** Element that gets focus back on close. Defaults to the focused or last pressed control. */
  opener?: HTMLElement
  /** Extra class on the sheet ('sheet--confirm' gives the centred iOS alert layout). */
  className?: string
}

export interface SheetController {
  root: HTMLElement
  sheet: HTMLElement
  body: HTMLElement
  title: HTMLElement
  /** Replace the body with trusted markup (e.g. ask-for-time waiting state). Focus moves to the title. */
  setContent(markup: string, title?: string): void
  close(): Promise<void>
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Leaving animation fallback if animationend never fires (reduced motion, hidden tab). */
const CLOSE_FALLBACK_MS = 320

const stack: SheetController[] = []

export function focusableIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[hidden], [inert]'))
}

function sheetMarkup(o: SheetOptions, titleId: string): string {
  const dismissible = o.dismissible !== false
  const close = dismissible
    ? `<button${attrs({ type: 'button', class: 'icon-btn icon-btn--secondary sheet__close', 'data-sheet-close': true, 'aria-label': o.closeLabel ?? 'Close' })}>${icon(X, { size: 20 })}</button>`
    : ''
  return (
    `<div class="sheet-layer">` +
    `<div class="sheet-scrim" data-sheet-scrim></div>` +
    `<div class="${cx('sheet', o.wide && 'sheet--wide', o.className)}" role="dialog" aria-modal="true" aria-labelledby="${esc(titleId)}">` +
    `<div class="sheet__grabber" aria-hidden="true"></div>` +
    `<div class="sheet__head"><h2 class="sheet__title" id="${esc(titleId)}" tabindex="-1">${esc(o.title)}</h2>${close}</div>` +
    `<div class="sheet__body">${o.body}</div>` +
    `</div></div>`
  )
}

/** How many open sheets hold each element inert (sheets may close out of order). */
const inertHolds = new WeakMap<HTMLElement, number>()

/** Make everything except `keep` (and the toast region) inert; returns a restore function. */
function inertOthers(keep: HTMLElement): () => void {
  const held: HTMLElement[] = []
  for (const child of [...document.body.children] as HTMLElement[]) {
    if (child === keep || child.classList.contains('toast-region')) continue
    const holds = inertHolds.get(child) ?? 0
    // Something inert before any sheet opened stays the page's business.
    if (holds === 0 && child.inert) continue
    inertHolds.set(child, holds + 1)
    child.inert = true
    held.push(child)
  }
  return () => {
    for (const el of held) {
      const left = (inertHolds.get(el) ?? 1) - 1
      inertHolds.set(el, left)
      if (left === 0) el.inert = false
    }
  }
}

/** Safari does not focus buttons on click, so remember the last pressed control as the opener. */
let lastPressed: HTMLElement | null = null
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (e) => {
      lastPressed = (e.target as Element | null)?.closest<HTMLElement>(FOCUSABLE) ?? null
    },
    true,
  )
}

/** DESIGN 13.7. Bottom sheet on phone, centred dialog >= 768 px. Focus trapped, Esc closes, returns focus. */
export function openSheet(o: SheetOptions): SheetController {
  const active = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
  const opener = o.opener ?? active ?? lastPressed
  const titleId = uid('sheet-title')
  const tpl = document.createElement('template')
  tpl.innerHTML = sheetMarkup(o, titleId)
  const root = tpl.content.firstElementChild as HTMLElement
  document.body.append(root)
  const sheet = root.querySelector<HTMLElement>('.sheet') as HTMLElement
  const body = root.querySelector<HTMLElement>('.sheet__body') as HTMLElement
  const title = root.querySelector<HTMLElement>('.sheet__title') as HTMLElement
  const restoreInert = inertOthers(root)
  document.documentElement.classList.add('sheet-open')
  const dismissible = o.dismissible !== false
  let closed = false

  const onKey = (e: KeyboardEvent) => {
    if (stack[stack.length - 1] !== controller) return
    if (e.key === 'Escape' && dismissible) {
      e.preventDefault()
      void controller.close()
      return
    }
    if (e.key !== 'Tab') return
    const items = focusableIn(sheet)
    if (items.length === 0) {
      e.preventDefault()
      title.focus()
      return
    }
    const first = items[0] as HTMLElement
    const last = items[items.length - 1] as HTMLElement
    const active = document.activeElement
    if (e.shiftKey && (active === first || active === title || !sheet.contains(active))) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (active === last || !sheet.contains(active))) {
      e.preventDefault()
      first.focus()
    }
  }

  const onClick = (e: Event) => {
    const target = e.target as HTMLElement
    if (!dismissible) return
    if (target.closest('[data-sheet-close]') || target.hasAttribute('data-sheet-scrim')) void controller.close()
  }

  const controller: SheetController = {
    root,
    sheet,
    body,
    title,
    setContent(markup: string, nextTitle?: string) {
      body.innerHTML = markup
      if (nextTitle !== undefined) title.textContent = nextTitle
      title.focus()
    },
    close() {
      if (closed) return Promise.resolve()
      closed = true
      document.removeEventListener('keydown', onKey, true)
      root.dataset.leaving = ''
      return new Promise<void>((resolve) => {
        let done = false
        const finish = () => {
          if (done) return
          done = true
          root.remove()
          restoreInert()
          const i = stack.indexOf(controller)
          if (i >= 0) stack.splice(i, 1)
          if (stack.length === 0) document.documentElement.classList.remove('sheet-open')
          if (opener?.isConnected) opener.focus()
          o.onClose?.()
          resolve()
        }
        const timer = window.setTimeout(finish, CLOSE_FALLBACK_MS)
        const onEnd = (e: AnimationEvent) => {
          if (e.target !== sheet) return
          sheet.removeEventListener('animationend', onEnd)
          window.clearTimeout(timer)
          finish()
        }
        sheet.addEventListener('animationend', onEnd)
      })
    },
  }

  document.addEventListener('keydown', onKey, true)
  root.addEventListener('click', onClick)
  stack.push(controller)
  title.focus()
  return controller
}

export interface ConfirmOptions {
  /** The question ("Unlink Maya's iPad?"). */
  title: string
  /** One line of consequence. */
  line: string
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
  /**
   * Which answer is the filled button on top. 'cancel' makes staying the primary
   * (e.g. a child leaving a practice set: "Keep going" filled, "Leave" plain below).
   */
  primary?: 'confirm' | 'cancel'
}

/** Confirm sheet (iOS alert layout): centred question and line, action on top, gray Cancel below. Resolves true on confirm. */
export function confirmSheet(o: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    let result = false
    const stay = o.primary === 'cancel'
    const confirmBtn = button({
      label: o.confirmLabel,
      variant: stay ? (o.destructive ? 'danger-quiet' : 'gray') : o.destructive ? 'danger' : 'primary',
      size: 'L',
      block: 'phone',
      attrs: { 'data-confirm': '' },
    })
    const cancelBtn = button({ label: o.cancelLabel ?? 'Cancel', variant: stay ? 'primary' : 'gray', size: 'L', block: 'phone', attrs: { 'data-sheet-close': '' } })
    const actions = `<div class="btn-stack btn-stack--row sheet__actions">${stay ? cancelBtn + confirmBtn : confirmBtn + cancelBtn}</div>`
    const ctl = openSheet({
      title: o.title,
      body: `<p class="sheet__line">${esc(o.line)}</p>${actions}`,
      className: 'sheet--confirm',
      onClose: () => resolve(result),
    })
    ctl.body.querySelector('[data-confirm]')?.addEventListener('click', () => {
      // Ignore a confirm tap that lands while the sheet is already closing (e.g. after Cancel).
      if (ctl.root.dataset.leaving !== undefined) return
      result = true
      void ctl.close()
    })
  })
}

/** Number of open sheets (for tests and route guards). */
export function openSheetCount(): number {
  return stack.length
}
