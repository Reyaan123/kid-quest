/**
 * Pending request cards (P4, DESIGN 13.21): one tap answers, realtime removes cards answered
 * elsewhere, expiry ticks every 30 s and an expired card says so instead of granting anything.
 */
import { requestCard, resolveRequestCard, revealRequestCard, setRequestBusy, updateRequestExpiry } from '../../../shared/ui'
import type { Scope } from '../../app/scope'
import type { Session } from '../../app/session'
import * as api from '../../data/api'
import { REASON_TEXT } from '../../lib/activityText'
import type { ChildToday, TimeRequest } from '../../lib/model'
import { msLeft, requestContext } from '../../lib/today'

const TICK_MS = 30_000

export function cardFor(child: ChildToday, request: TimeRequest, now: Date): string {
  return requestCard({
    id: request.id,
    childName: child.nickname,
    avatar: child.avatar,
    minutes: request.minutes,
    reason: REASON_TEXT[request.reason],
    context: requestContext(child),
    expiresInMs: msLeft(request.expiresAt, now),
  })
}

function outcomeText(status: string | null, name: string): string {
  if (status === 'expired') return 'This request expired. Nothing was added.'
  if (status === 'cancelled') return `${name} cancelled this request. Nothing was added.`
  return 'This was already answered on another device.'
}

async function answer(session: Session, card: HTMLElement, btn: HTMLElement): Promise<void> {
  const id = card.dataset.request ?? ''
  const pending = session.store.pending().find((p) => p.request.id === id)
  const name = pending?.child.nickname ?? 'your child'
  const give = Number(btn.dataset.give)
  setRequestBusy(card, btn)
  const r = await api.decide(id, give > 0, give > 0 ? give : undefined)
  card.dataset.resolving = ''
  if (r.ok) {
    const text = give > 0 ? `Gave ${name} ${give} minutes.` : `Told ${name} not this time.`
    session.store.forgetRequest(id)
    await resolveRequestCard(card, text, true)
  } else if (r.code === 'not_pending' || r.code === 'not_found') {
    session.store.forgetRequest(id)
    await resolveRequestCard(card, outcomeText(r.code === 'not_found' ? 'cancelled' : r.details, name), false)
  } else {
    delete card.dataset.resolving
    for (const b of card.querySelectorAll<HTMLElement>('[data-give]')) {
      b.removeAttribute('aria-disabled')
      b.removeAttribute('aria-busy')
      b.querySelector('.spinner')?.remove()
    }
    card.querySelector('.pp-request-error')?.remove()
    card.querySelector('.request__actions')?.insertAdjacentHTML('beforebegin', `<p class="pp-request-error" role="alert">Couldn’t send your answer. Try again.</p>`)
  }
  void session.store.refresh()
}

/**
 * Keeps `host` in sync with the store's pending requests: adds new cards (with the arrival
 * animation), removes cards answered elsewhere, leaves cards that are mid-answer alone.
 */
export function syncRequestCards(host: HTMLElement, session: Session, animate: boolean): void {
  const now = new Date()
  const pending = session.store.pending(now)
  const wanted = new Set(pending.map((p) => p.request.id))
  for (const card of host.querySelectorAll<HTMLElement>('[data-request]')) {
    if (card.dataset.resolving !== undefined) continue
    if (!wanted.has(card.dataset.request ?? '')) card.remove()
  }
  for (const { child, request } of pending) {
    const existing = host.querySelector<HTMLElement>(`[data-request="${CSS.escape(request.id)}"]`)
    if (existing) {
      updateRequestExpiry(existing, msLeft(request.expiresAt, now))
      continue
    }
    host.insertAdjacentHTML('beforeend', cardFor(child, request, now))
    const card = host.lastElementChild as HTMLElement | null
    if (card && animate) revealRequestCard(card)
  }
}

/** Click handling + the 30 s expiry tick for a host of request cards. */
export function bindRequestCards(host: HTMLElement, session: Session, scope: Scope, onEmpty?: () => void): void {
  scope.listen(host, 'click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-give]')
    const card = btn?.closest<HTMLElement>('[data-request]')
    if (!btn || !card || card.dataset.resolving !== undefined) return
    if (!session.store.online) {
      card.querySelector('.pp-request-error')?.remove()
      card.querySelector('.request__actions')?.insertAdjacentHTML('beforebegin', `<p class="pp-request-error" role="alert">You’re offline. Connect to answer.</p>`)
      return
    }
    void answer(session, card, btn).then(() => {
      if (!host.querySelector('[data-request]')) onEmpty?.()
    })
  })
  scope.interval(() => {
    const now = new Date()
    let expired = false
    for (const card of host.querySelectorAll<HTMLElement>('[data-request]')) {
      if (card.dataset.resolving !== undefined) continue
      const req = session.store.pending(new Date(0)).find((p) => p.request.id === card.dataset.request)?.request
      if (!req) continue
      const left = msLeft(req.expiresAt, now)
      updateRequestExpiry(card, left)
      if (left <= 0) expired = true
    }
    if (expired) void session.store.refresh()
  }, TICK_MS)
}
