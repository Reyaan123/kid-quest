/**
 * Pending request cards (P4, DESIGN 13.21): one tap answers, realtime removes cards answered
 * elsewhere, expiry ticks every 30 s and an expired card says so instead of granting anything.
 * "Answer with a note" sends a short reason with the answer (API.md 14.5), and a Give can be
 * undone for a few seconds by taking the minutes back (API.md 14.3).
 */
import { esc } from '../../../shared/dom'
import { button, openSheet, requestCard, setBusy, resolveRequestCard, revealRequestCard, setRequestBusy, showToast, updateRequestExpiry } from '../../../shared/ui'
import type { Scope } from '../../app/scope'
import type { Session } from '../../app/session'
import * as api from '../../data/api'
import { can, hasFeature } from '../../lib/access'
import { NOTE_TEXT, REASON_TEXT } from '../../lib/activityText'
import type { ChildToday, RequestNote, TimeRequest } from '../../lib/model'
import { msLeft, requestContext } from '../../lib/today'
import { undoable } from '../../app/undo'

const TICK_MS = 30_000
/** Undo after Give stays up as long as an action toast. */
const GIVE_UNDO_MS = 8000

interface NoteChoice {
  readonly note: RequestNote
  readonly give: number
  readonly title: string
}

/** The quick answers (critique M11): three kinds of "not now" and one "yes, briefly". */
const NOTE_CHOICES: readonly NoteChoice[] = [
  { note: 'do_a_set', give: 0, title: 'No · Do a set first' },
  { note: 'homework', give: 0, title: 'No · Homework first' },
  { note: 'dinner', give: 0, title: 'No · After dinner' },
  { note: 'bedtime_soon', give: 5, title: 'Give 5 min · Bedtime soon' },
]

export function cardFor(child: ChildToday, request: TimeRequest, now: Date): string {
  const noteButton = hasFeature(child, 'request_note')
    ? button({ label: 'Answer with a note', variant: 'quiet', size: 'S', attrs: { 'data-note-answer': '', 'aria-label': `Answer ${child.nickname} with a note` } })
    : ''
  return requestCard({
    id: request.id,
    childName: child.nickname,
    avatar: child.avatar,
    minutes: request.minutes,
    reason: REASON_TEXT[request.reason],
    context: requestContext(child),
    expiresInMs: msLeft(request.expiresAt, now),
    footer: noteButton,
  })
}

function outcomeText(status: string | null, name: string): string {
  if (status === 'expired') return 'This request expired. Nothing was added.'
  if (status === 'cancelled') return `${name} cancelled this request. Nothing was added.`
  return 'This was already answered on another device.'
}

function answerButtons(card: HTMLElement): HTMLElement[] {
  return [...card.querySelectorAll<HTMLElement>('[data-give], [data-note-answer]')]
}

function restoreButtons(card: HTMLElement, message: string): void {
  delete card.dataset.resolving
  for (const b of answerButtons(card)) {
    b.removeAttribute('aria-disabled')
    b.removeAttribute('aria-busy')
    b.querySelector('.spinner')?.remove()
  }
  card.querySelector('.pp-request-error')?.remove()
  card.querySelector('.request__actions')?.insertAdjacentHTML('beforebegin', `<p class="pp-request-error" role="alert">${esc(message)}</p>`)
}

/** "No" waits behind Undo for a few seconds: a mis-tap costs nothing (critique M3). */
function sayNo(session: Session, card: HTMLElement, name: string, note?: RequestNote): void {
  const id = card.dataset.request ?? ''
  card.dataset.resolving = ''
  const said = note ? `You said no to ${name}: “${NOTE_TEXT[note]}”.` : `You said no to ${name}.`
  void resolveRequestCard(card, said, false)
  session.store.hold(id)
  undoable({
    message: note ? `Said no to ${name}: “${NOTE_TEXT[note]}”.` : `Said no to ${name}.`,
    undoneMessage: `${name}’s request is back.`,
    undo: () => {
      card.remove()
      session.store.release(id)
      if (!session.store.pending().some((p) => p.request.id === id)) showToast(`${name}’s request ran out while you waited.`)
    },
    commit: async () => {
      try {
        const r = await api.decide(id, false, undefined, note)
        if (r.ok || r.code === 'not_pending' || r.code === 'not_found') session.store.forgetRequest(id)
        else showToast('Couldn’t send your answer. The request is back on Today.')
      } finally {
        session.store.release(id)
        void session.store.refresh()
      }
    },
  })
}

/** After a Give: a toast whose Undo takes the minutes back (only for grown-ups who may do that). */
function offerUndoGive(session: Session, child: ChildToday | undefined, minutes: number): void {
  if (!child || !can(child, 'adjust')) return
  let undone = false
  showToast(`${minutes} minutes are in ${child.nickname}’s jar.`, {
    duration: GIVE_UNDO_MS,
    action: {
      label: 'Undo',
      onClick: () => {
        if (undone) return
        undone = true
        void api.adjustJar(child.id, minutes, 'undo').then((r) => {
          showToast(r.ok ? `Took the ${minutes} minutes back from ${child.nickname}.` : r.error)
          void session.store.refresh()
        })
      },
    },
  })
}

async function give(session: Session, card: HTMLElement, btn: HTMLElement, minutes: number, note?: RequestNote): Promise<void> {
  const id = card.dataset.request ?? ''
  const pending = session.store.pending().find((p) => p.request.id === id)
  const name = pending?.child.nickname ?? 'your child'
  setRequestBusy(card, btn)
  for (const b of card.querySelectorAll<HTMLElement>('[data-note-answer]')) {
    if (b === btn) setBusy(b, true)
    else b.setAttribute('aria-disabled', 'true')
  }
  const r = await api.decide(id, true, minutes, note)
  card.dataset.resolving = ''
  if (r.ok) {
    session.store.forgetRequest(id)
    // The jar holds at most 24 hours, so the server may grant less than asked: say (and undo) what really went in.
    const granted = r.data.grantedMinutes ?? minutes
    const done = resolveRequestCard(card, `Gave ${name} ${granted} minutes.`, true)
    if (granted > 0) offerUndoGive(session, pending?.child, granted)
    await done
  } else if (r.code === 'not_pending' || r.code === 'not_found') {
    session.store.forgetRequest(id)
    await resolveRequestCard(card, outcomeText(r.code === 'not_found' ? 'cancelled' : r.details, name), false)
  } else {
    restoreButtons(card, r.code === 'network' ? 'You’re offline. Connect to answer.' : 'Couldn’t send your answer. Try again.')
  }
  void session.store.refresh()
}

async function answer(session: Session, card: HTMLElement, btn: HTMLElement): Promise<void> {
  const id = card.dataset.request ?? ''
  const name = session.store.pending().find((p) => p.request.id === id)?.child.nickname ?? 'your child'
  const minutes = Number(btn.dataset.give)
  if (minutes <= 0) {
    sayNo(session, card, name)
    return
  }
  await give(session, card, btn, minutes)
}

/** The note sheet: one tap answers. Resolves the choice, or null when closed. */
function pickNote(name: string): Promise<NoteChoice | null> {
  return new Promise((resolve) => {
    let picked: NoteChoice | null = null
    const rows = NOTE_CHOICES.map(
      (c, i) =>
        `<li><button type="button" class="list-row list-row--action" data-note="${i}"><span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(c.title)}</span></span></span></button></li>`,
    ).join('')
    const sheet = openSheet({
      title: `Answer ${name} with a note`,
      body: `<p class="sheet__line">${esc(name)} sees your answer and the note on their device.</p><ul class="list pp-sheet-list" role="list">${rows}</ul>`,
      onClose: () => resolve(picked),
    })
    sheet.body.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-note]')
      if (!row) return
      picked = NOTE_CHOICES[Number(row.dataset.note)] ?? null
      void sheet.close()
    })
  })
}

async function answerWithNote(session: Session, card: HTMLElement): Promise<void> {
  const id = card.dataset.request ?? ''
  const name = session.store.pending().find((p) => p.request.id === id)?.child.nickname ?? 'your child'
  const choice = await pickNote(name)
  if (!choice || !card.isConnected || card.dataset.resolving !== undefined) return
  if (!session.store.pending().some((p) => p.request.id === id)) {
    await resolveRequestCard(card, outcomeText('expired', name), false)
    return
  }
  if (choice.give <= 0) {
    sayNo(session, card, name, choice.note)
    return
  }
  const btn = card.querySelector<HTMLElement>('[data-note-answer]') ?? card
  await give(session, card, btn, choice.give, choice.note)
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
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-give], [data-note-answer]')
    const card = btn?.closest<HTMLElement>('[data-request]')
    if (!btn || !card || card.dataset.resolving !== undefined || btn.getAttribute('aria-disabled') === 'true') return
    if (!session.store.online) {
      card.querySelector('.pp-request-error')?.remove()
      card.querySelector('.request__actions')?.insertAdjacentHTML('beforebegin', `<p class="pp-request-error" role="alert">You’re offline. Connect to answer.</p>`)
      return
    }
    const run = btn.matches('[data-note-answer]') ? answerWithNote(session, card) : answer(session, card, btn)
    void run.then(() => {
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
