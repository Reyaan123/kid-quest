/**
 * Ask for more time (K8, DESIGN 15.11): amount + reason, send, then a waiting state that follows the
 * parent's live answer (realtime -> kid_state) and survives restarts (pending_request / last_request).
 * An answer "with intent" (API 14.5) shows the grown-up's note: "Mom says: Do a set first."
 */
import { esc } from '../shared/dom'
import { sound } from '../shared/sound'
import { animateJar, bindRadioGroup, button, chipChoices, openSheet, setBusy, type SheetController } from '../shared/ui'
import { goLearn, type App } from './app'
import { capitalize, clockTime, minutesText, noteLine, REASON_LABELS } from './copy'
import { kidJar } from './jarKit'
import { serverNow, type KidModel } from './model'
import { REQUEST_REASONS, type RequestReason, type TimeRequest } from './state'

/** Requests are offered only when the schedule allows play, nothing is paused and the jar holds under 5 minutes. */
export function canAsk(m: KidModel): boolean {
  return (m.playState.block === 'ok' || m.playState.block === 'empty') && m.balanceSeconds < 300
}

type Minutes = 5 | 10 | 15

function formMarkup(m: KidModel, online: boolean): string {
  const name = capitalize(m.parentName)
  const reasons = REQUEST_REASONS.map((r) => ({ value: r, label: REASON_LABELS[r] }))
  return `
    <p class="kid-label kid-label--first" id="ask-amount">How many minutes?</p>
    ${chipChoices({ labelledBy: 'ask-amount', value: '10', options: [5, 10, 15].map((n) => ({ value: String(n), label: `${n} min`, ariaLabel: `${n} minutes` })) })}
    <p class="kid-label" id="ask-why">Why?</p>
    ${chipChoices({ labelledBy: 'ask-why', value: '', options: reasons })}
    <p class="k-small kid-ask__error" role="status" data-ask-error>${online ? '' : 'Connect to the internet to ask.'}</p>
    <div class="sheet__actions">${button({ label: `Send to ${name}`, variant: 'primary', size: 'L', block: true, disabled: true, describedBy: 'ask-why', attrs: { 'data-send': '' } })}</div>`
}

/** The same centred jar in every state, so it never jumps size (visual critique 49). */
function stateJar(seconds: number, cap: number): string {
  return `<div class="kid-ask__jar" data-fill>${kidJar({ balance: seconds / 60, cap, size: 'results', seconds })}</div>`
}

function waitingMarkup(app: App, r: TimeRequest): string {
  const m = app.store.model()
  const sent = clockTime(r.createdAt, m.timeZone)
  const name = capitalize(m.parentName)
  return `
    <div class="kid-ask__state">
      ${stateJar(m.balanceSeconds, m.settings.dailyMaxMinutes)}
      <p class="kid-ask__line">You asked for ${esc(minutesText(r.minutes))} at ${esc(sent)}.</p>
      <p class="k-small ink-2">If ${esc(name)} doesn’t answer in 10 minutes, ask in person.</p>
      ${app.demo ? `<p class="k-small ink-2">${esc(app.demo.tip)}</p>` : ''}
    </div>
    <div class="sheet__actions">${button({ label: 'Cancel request', variant: 'secondary', size: 'L', block: true, attrs: { 'data-cancel': '' } })}</div>`
}

function endMarkup(line: string, practice: boolean, jarMarkup = '', note = ''): string {
  const actions = practice
    ? button({ label: 'Practice', variant: 'primary', size: 'L', block: true, attrs: { 'data-practice': '' } }) + button({ label: 'Close', variant: 'gray', size: 'L', block: true, attrs: { 'data-sheet-close': '' } })
    : button({ label: 'Keep playing', variant: 'primary', size: 'L', block: true, attrs: { 'data-sheet-close': '' } })
  // One live region, so the note and the outcome are read out together.
  const said = note ? `<span class="kid-ask__note" data-note>${esc(note)}</span> ` : ''
  return `<div class="kid-ask__state">${jarMarkup}<p class="kid-ask__line" role="status">${said}${esc(line)}</p></div><div class="btn-stack sheet__actions">${actions}</div>`
}

/** "Mom says: Do a set first." when the grown-up answered with a note, else ''. */
const noteFor = (m: KidModel, r: TimeRequest): string => (r.note ? noteLine(m.parentName, r.note) : '')

interface Flow {
  readonly app: App
  readonly sheet: SheetController
  watching: string | null
  balanceAtSend: number
  expiryTimer: number
  unsubscribe: () => void
}

function wireEnd(flow: Flow): void {
  flow.sheet.body.querySelector('[data-practice]')?.addEventListener('click', () => {
    void flow.sheet.close().then(() => goLearn(flow.app))
  })
}

function showApproved(flow: Flow, r: TimeRequest): void {
  const m = flow.app.store.model()
  const granted = r.grantedMinutes ?? r.minutes
  const name = capitalize(m.parentName)
  // "Do a set first" with a grant still leads to Practice; any other note keeps the "Keep playing" end.
  const practice = r.note === 'do_a_set'
  flow.sheet.setContent(
    endMarkup(`Now you have ${minutesText(Math.floor(m.balanceSeconds / 60))} in your jar.`, practice, stateJar(flow.balanceAtSend, m.settings.dailyMaxMinutes), noteFor(m, r)),
    `${name} gave you ${minutesText(granted)}`,
  )
  sound.play('approved')
  const fillEl = flow.sheet.body.querySelector<HTMLElement>('[data-fill]')
  if (fillEl) void animateJar(fillEl, { from: Math.floor(flow.balanceAtSend / 60), to: Math.floor(m.balanceSeconds / 60), cap: m.settings.dailyMaxMinutes, onTick: (i) => sound.tick(i) })
}

/** Show the outcome for the watched request, if it has one. Returns true when the flow is over. */
function settle(flow: Flow): boolean {
  const m = flow.app.store.model()
  const r = m.lastRequest?.id === flow.watching ? m.lastRequest : m.pendingRequest?.id === flow.watching ? m.pendingRequest : null
  if (!r || r.status === 'pending') return false
  const name = capitalize(m.parentName)
  flow.watching = null
  window.clearTimeout(flow.expiryTimer)
  if (r.status === 'approved') showApproved(flow, r)
  else if (r.status === 'denied') {
    const note = noteFor(m, r)
    flow.sheet.setContent(endMarkup(note ? 'You can still practice to add minutes.' : `${name} said not this time. You can still practice to add minutes.`, true, '', note), 'Not this time')
  }
  else if (r.status === 'expired') flow.sheet.setContent(endMarkup(`${name} didn’t answer in time. Try asking in person.`, true), 'No answer yet')
  else flow.sheet.setContent(endMarkup('You cancelled this ask.', true), 'Ask cancelled')
  wireEnd(flow)
  return true
}

function showWaiting(flow: Flow, r: TimeRequest): void {
  const m = flow.app.store.model()
  flow.watching = r.id
  flow.sheet.setContent(waitingMarkup(flow.app, r), `Waiting for ${capitalize(m.parentName)}`)
  flow.sheet.body.querySelector<HTMLElement>('[data-cancel]')?.addEventListener('click', (e) => {
    setBusy(e.currentTarget as HTMLElement, true)
    void flow.app.store.cancelRequest(r.id).then(() => settle(flow))
  })
  // Expiry is lazy on the server: run a local timer on expires_at (API 6), then re-check.
  const left = Date.parse(r.expiresAt) - serverNow(m).getTime()
  window.clearTimeout(flow.expiryTimer)
  flow.expiryTimer = window.setTimeout(() => {
    void flow.app.store.pull().then(() => settle(flow))
  }, Math.max(0, left) + 1000)
  settle(flow)
}

const ERRORS: Record<string, string> = {
  daily_limit: 'You’ve asked 5 times today. You can ask again tomorrow.',
  not_now: 'You can’t ask right now.',
  offline: 'Connect to the internet to ask.',
  error: 'Couldn’t send. Try again.',
}

function wireForm(flow: Flow): void {
  const body = flow.sheet.body
  let minutes: Minutes = 10
  let reason: RequestReason | null = null
  const send = body.querySelector<HTMLElement>('[data-send]')
  const error = body.querySelector<HTMLElement>('[data-ask-error]')
  const groups = body.querySelectorAll<HTMLElement>('[role="radiogroup"]')
  if (groups[0]) bindRadioGroup(groups[0], (v) => (minutes = Number(v) as Minutes))
  if (groups[1])
    bindRadioGroup(groups[1], (v) => {
      reason = v as RequestReason
      if (send && flow.app.online()) send.removeAttribute('aria-disabled')
    })
  send?.addEventListener('click', () => {
    if (!reason || send.getAttribute('aria-disabled') === 'true') return
    setBusy(send, true)
    flow.balanceAtSend = flow.app.store.model().balanceSeconds
    void flow.app.store.requestTime(minutes, reason).then((res) => {
      setBusy(send, false)
      if (res.ok) return showWaiting(flow, res.request)
      if (res.code === 'daily_limit') {
        flow.sheet.setContent(endMarkup(ERRORS.daily_limit as string, true), 'That’s 5 asks today')
        return wireEnd(flow)
      }
      if (error) error.textContent = ERRORS[res.code] ?? (ERRORS.error as string)
    })
  })
}

/** Open the sheet; if a request is already pending, open straight into waiting. */
export function openAskSheet(app: App): void {
  const m = app.store.model()
  const name = capitalize(m.parentName)
  const sheet = openSheet({ title: `Ask ${name} for more time`, body: formMarkup(m, app.online()), onClose: () => stop() })
  const flow: Flow = { app, sheet, watching: null, balanceAtSend: m.balanceSeconds, expiryTimer: 0, unsubscribe: () => undefined }
  const stop = () => {
    window.clearTimeout(flow.expiryTimer)
    flow.unsubscribe()
  }
  flow.unsubscribe = app.store.onChange(() => {
    if (flow.watching) settle(flow)
  })
  if (m.pendingRequest) showWaiting(flow, m.pendingRequest)
  else wireForm(flow)
}
