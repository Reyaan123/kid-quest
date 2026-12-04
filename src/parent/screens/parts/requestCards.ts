/**
 * Pending request cards (P4, DESIGN 13.21): one tap answers, realtime removes cards answered
 * elsewhere, expiry ticks every 30 s and an expired card says so instead of granting anything.
 * "Answer with a note" sends a short reason with the answer (API.md 14.5). Every answer waits a
 * few seconds behind Undo before it is sent, so an undone Give never reaches the child (critique H2).
 */
import { esc } from '../../../shared/dom'
import { bindRadioGroup, button, openSheet, requestActions, requestCard, resolveRequestCard, revealRequestCard, sectionLabel, segmented, showToast, updateRequestExpiry } from '../../../shared/ui'
import type { Scope } from '../../app/scope'
import type { Session } from '../../app/session'
import * as api from '../../data/api'
import { hasFeature } from '../../lib/access'
import { NOTE_TEXT, REASON_TEXT } from '../../lib/activityText'
import { minutesWord } from '../../lib/format'
import type { ChildToday, RequestNote, TimeRequest } from '../../lib/model'
import { msLeft, requestContext } from '../../lib/today'
import { undoable } from '../../app/undo'

const TICK_MS = 30_000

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
  return 'This request was already answered, by another grown-up or by your rule for when you can’t answer.'
}

/**
 * Every answer waits behind Undo for a few seconds before it is sent (critique H2, M3): the child is
 * told only once it sticks, so Undo really means nothing happened. It needs no take-back right, so
 * "Requests only" grown-ups get it too. "Give" and "No" behave the same way.
 */
function answerHeld(session: Session, card: HTMLElement, name: string, minutes: number, note?: RequestNote): void {
  const id = card.dataset.request ?? ''
  const approve = minutes > 0
  card.dataset.resolving = ''
  const noteText = note ? `: “${NOTE_TEXT[note]}”` : ''
  const said = approve ? `Gave ${name} ${minutesWord(minutes)}${noteText}.` : `You said no to ${name}${noteText}.`
  void resolveRequestCard(card, said, approve)
  session.store.hold(id)
  undoable({
    message: approve ? `Gave ${name} ${minutesWord(minutes)}.` : `Said no to ${name}${noteText}.`,
    undoneMessage: () =>
      session.store.pending().some((p) => p.request.id === id) ? `${name}’s request is back. Nothing was sent.` : `Nothing was sent, but ${name}’s request ran out while you waited.`,
    undo: () => {
      card.remove()
      session.store.release(id)
    },
    commit: async () => {
      try {
        const r = await api.decide(id, approve, approve ? minutes : undefined, note)
        if (r.ok) {
          session.store.forgetRequest(id)
          // The jar holds at most 24 hours, so the server may grant less than asked: say what really went in.
          const granted = r.data.grantedMinutes ?? minutes
          if (approve && granted < minutes) showToast(`Only ${minutesWord(granted)} fit in ${name}’s jar (it holds 24 hours).`)
        } else if (r.code === 'not_pending' || r.code === 'not_found') {
          session.store.forgetRequest(id)
          showToast(outcomeText(r.code === 'not_found' ? 'cancelled' : r.details, name))
        } else if (r.code === 'bonus_limit') {
          // Requests-only grown-ups: minutes beyond what was asked count toward 30 a day (API.md 15).
          showToast(`Not sent. With “Requests only”, minutes beyond what ${name} asked count toward 30 a day, and today’s are used. The request is back on Today.`)
        } else {
          showToast(r.code === 'network' ? 'You’re offline, so your answer wasn’t sent. The request is back on Today.' : 'Couldn’t send your answer. The request is back on Today.')
        }
      } finally {
        session.store.release(id)
        void session.store.refresh()
      }
    },
  })
}

function answer(session: Session, card: HTMLElement, btn: HTMLElement): void {
  const id = card.dataset.request ?? ''
  const name = session.store.pending().find((p) => p.request.id === id)?.child.nickname ?? 'your child'
  answerHeld(session, card, name, Math.max(0, Number(btn.dataset.give) || 0))
}

interface NotePick {
  readonly note: RequestNote
  readonly give: number
}

const NOTES: readonly RequestNote[] = ['do_a_set', 'homework', 'dinner', 'bedtime_soon']

/** The note sheet: pick the answer (No or an amount), then tap a note to send. Resolves the pick, or null when closed. */
function pickNote(name: string, asked: number): Promise<NotePick | null> {
  return new Promise((resolve) => {
    let picked: NotePick | null = null
    let give = 0
    let off: () => void = () => undefined
    const amounts = requestActions(asked).map((a) => ({ value: String(a.give), label: a.give === 0 ? 'No' : `Give ${a.give}` }))
    const rows = NOTES.map(
      (n) =>
        `<li><button type="button" class="list-row list-row--action" data-note="${n}"><span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(NOTE_TEXT[n])}</span></span></span></button></li>`,
    ).join('')
    const sheet = openSheet({
      title: `Answer ${name} with a note`,
      body:
        `<p class="sheet__line">${esc(name)} sees your answer and the note on their device.</p>` +
        `<section class="pp-group">${sectionLabel('Your answer', 'note-answer')}<div class="pp-sheet-ctl">${segmented({ labelledBy: 'note-answer', value: '0', options: amounts, className: 'pp-note-answer' })}</div></section>` +
        `<section class="section pp-group">${sectionLabel('Note', 'note-pick')}<ul class="list pp-sheet-list" role="list" aria-labelledby="note-pick">${rows}</ul>` +
        `<p class="section-footer">Tap a note to send.</p></section>`,
      onClose: () => {
        off()
        resolve(picked)
      },
    })
    const group = sheet.body.querySelector<HTMLElement>('.pp-note-answer')
    if (group) off = bindRadioGroup(group, (v) => (give = Number(v) || 0))
    sheet.body.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-note]')
      if (!row) return
      picked = { note: row.dataset.note as RequestNote, give }
      void sheet.close()
    })
  })
}

async function answerWithNote(session: Session, card: HTMLElement): Promise<void> {
  const id = card.dataset.request ?? ''
  const found = session.store.pending().find((p) => p.request.id === id)
  const name = found?.child.nickname ?? 'your child'
  const choice = await pickNote(name, found?.request.minutes ?? 10)
  if (!choice || !card.isConnected || card.dataset.resolving !== undefined) return
  if (!session.store.pending().some((p) => p.request.id === id)) {
    await resolveRequestCard(card, outcomeText('expired', name), false)
    return
  }
  answerHeld(session, card, name, choice.give, choice.note)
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
    const run = btn.matches('[data-note-answer]') ? answerWithNote(session, card) : Promise.resolve(answer(session, card, btn))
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
