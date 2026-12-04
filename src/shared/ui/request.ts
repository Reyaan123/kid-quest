import { Check, Clock, icon } from '../icons'
import { esc } from '../dom'
import { attrs } from './attrs'
import { button, setBusy } from './button'
import { monogram, type AvatarColor } from './display'

export interface RequestCardOptions {
  id: string
  childName: string
  avatar: AvatarColor
  /** Minutes asked for (5, 10 or 15). */
  minutes: number
  /** Reason as typed/picked by the child (shown in curly quotes). */
  reason?: string
  /** "Played 45 min today · Earned 60 of 60 · 3 sets" */
  context: string
  /** Milliseconds until the request expires. */
  expiresInMs: number
  /** Trusted markup under the answer buttons (parent: "Answer with a note"). */
  footer?: string
}

/** "Expires in 8 min" (rounded up), "Expires in under a minute", "Expired". */
export function expiresText(ms: number): string {
  if (ms <= 0) return 'Expired'
  if (ms < 60_000) return 'Expires in under a minute'
  return `Expires in ${Math.ceil(ms / 60_000)} min`
}

/** Answer buttons: No / Give 5 / Give 10 / Give {n}, the requested amount is the one primary (critique M12: a middle amount). */
export function requestActions(minutes: number): Array<{ label: string; give: number; primary: boolean }> {
  const out = [{ label: 'No', give: 0, primary: false }]
  if (minutes > 5) out.push({ label: 'Give 5 min', give: 5, primary: false })
  if (minutes > 10) out.push({ label: 'Give 10 min', give: 10, primary: false })
  out.push({ label: `Give ${minutes} min`, give: minutes, primary: true })
  return out
}

/** Request approval card (v2: a plain cell; No = gray, Give 5 = tinted, Give n = filled). Buttons carry data-give="0|5|n". */
export function requestCard(o: RequestCardOptions): string {
  const title = `${o.childName} asks for ${o.minutes} more minutes`
  const reason = o.reason ? `<p class="request__reason">“${esc(o.reason)}”</p>` : ''
  const buttons = requestActions(o.minutes)
    .map((a) =>
      button({
        label: a.label,
        variant: a.primary ? 'primary' : a.give === 0 ? 'gray' : 'secondary',
        size: 'M',
        className: a.primary ? 'request__give' : undefined,
        attrs: { 'data-give': a.give },
      }),
    )
    .join('')
  return (
    `<section${attrs({ class: 'request', role: 'region', 'aria-label': `Request from ${o.childName}`, 'data-request': o.id })}>` +
    `<div class="request__clip"><div class="request__body">` +
    `<div class="request__head">${monogram(o.childName, o.avatar, 32)}<h3 class="request__title">${esc(title)}</h3></div>` +
    reason +
    `<p class="request__context">${esc(o.context)}</p>` +
    `<p class="request__expiry">${icon(Clock, { size: 16 })}<span data-request-expiry>${esc(expiresText(o.expiresInMs))}</span></p>` +
    `<div class="request__actions">${buttons}</div>` +
    (o.footer ? `<div class="request__more">${o.footer}</div>` : '') +
    `</div></div></section>`
  )
}

/** Refresh the expiry line (call every 30 s). */
export function updateRequestExpiry(card: HTMLElement, ms: number): void {
  const el = card.querySelector('[data-request-expiry]')
  if (el) el.textContent = expiresText(ms)
}

/** Busy state on the tapped button; the others become inactive. */
export function setRequestBusy(card: HTMLElement, tapped: HTMLElement): void {
  for (const b of card.querySelectorAll<HTMLElement>('[data-give]')) {
    if (b === tapped) setBusy(b, true)
    else b.setAttribute('aria-disabled', 'true')
  }
}

const DONE_MS = 4000
const COLLAPSE_MS = 180

/**
 * After the decision: the card collapses to one row ("Gave Maya 10 minutes.") with a success check
 * for 4 s, then removes itself with a height collapse. Resolves when removed.
 */
export function resolveRequestCard(card: HTMLElement, message: string, success = true, holdMs = DONE_MS): Promise<void> {
  const body = card.querySelector<HTMLElement>('.request__body')
  const hadFocus = card.contains(document.activeElement)
  if (body) {
    body.innerHTML = `<p class="request__done" tabindex="-1">${success ? icon(Check, { size: 20 }) : ''}<span>${esc(message)}</span></p>`
  }
  card.classList.add('request--done')
  // The tapped button is gone: keep focus (and the screen reader) on the outcome line.
  if (hadFocus) card.querySelector<HTMLElement>('.request__done')?.focus()
  return new Promise((resolve) => {
    window.setTimeout(() => {
      card.classList.add('request--leaving')
      window.setTimeout(() => {
        const focusInside = card.contains(document.activeElement)
        card.remove()
        if (focusInside) document.querySelector<HTMLElement>('h1[tabindex="-1"], main h1')?.focus()
        resolve()
      }, COLLAPSE_MS)
    }, holdMs)
  })
}

/** Arrival on Today: height expands from 0 and fades in over --d-base. Call right after inserting. */
export function revealRequestCard(card: HTMLElement): void {
  card.classList.add('request--entering')
  requestAnimationFrame(() => requestAnimationFrame(() => card.classList.remove('request--entering')))
}