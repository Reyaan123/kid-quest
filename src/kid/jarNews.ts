/**
 * Jar changes the child hasn't seen yet (round 2 `jar_events`): "Grandma gave you 10 minutes",
 * "Alex took 10 minutes back · Consequence". Shown once, calmly, on Learn or Play, with the name of the
 * grown-up who acted, or no name at all when a rule did. The last seen event id is kept on the device.
 */
import { esc } from '../shared/dom'
import { button, openSheet } from '../shared/ui'
import type { App } from './app'
import { capitalize, clockTime, minutesText, NOTE_TEXT } from './copy'
import type { JarEvent } from './state'

export const seenKey = (childId: string): string => `mj.jarSeen.${childId}`

export interface JarNewsLine {
  readonly title: string
  /** A second, smaller line (the reason or the grown-up's note), or ''. */
  readonly detail: string
}

const REASON_TEXT: Readonly<Record<string, string>> = {
  consequence: 'Consequence',
  mistake: 'They were added by mistake',
}

const noteText = (e: JarEvent): string => (e.note ? NOTE_TEXT[e.note] : '')

/** One event in a child's words. Never names a grown-up for something a rule did. */
export function jarEventLine(e: JarEvent): JarNewsLine {
  const n = Math.abs(e.minutes)
  const who = e.actorName ? capitalize(e.actorName) : null
  const minutes = minutesText(n)
  if (e.minutes > 0) {
    if (e.kind === 'auto_answer') return { title: `You got ${minutes} more`, detail: 'Your grown-up set this up to say yes.' }
    if (!who) return { title: `You got ${minutes} more`, detail: '' }
    const note = noteText(e)
    return { title: `${who} gave you ${minutes}`, detail: note ? `${who} says: ${note}` : '' }
  }
  if (e.reason === 'carry_over') {
    return { title: `${minutes} left your jar overnight`, detail: 'Your jar keeps only some minutes for the next day.' }
  }
  const name = who ?? 'Your grown-up'
  if (e.kind === 'undo' || e.reason === 'undo') return { title: `${name} changed their mind: ${minutes} back`, detail: '' }
  return { title: `${name} took ${minutes} back`, detail: e.reason ? (REASON_TEXT[e.reason] ?? '') : noteText(e) }
}

/** "Alex took 10 minutes back · Consequence" (one line, for lists and speech). */
export function jarEventSentence(e: JarEvent): string {
  const l = jarEventLine(e)
  return l.detail ? `${l.title} · ${l.detail}` : l.title
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

export function readSeen(storage: Storage, childId: string): number | null {
  try {
    const raw = storage.getItem(seenKey(childId))
    if (raw === null) return null
    const n = Number(raw)
    return Number.isSafeInteger(n) && n >= 0 ? n : null
  } catch {
    return null
  }
}

export function writeSeen(storage: Storage, childId: string, id: number): void {
  try {
    const before = readSeen(storage, childId) ?? 0
    if (id > before) storage.setItem(seenKey(childId), String(id))
  } catch {
    /* blocked storage: the news may show again, which is harmless */
  }
}

/**
 * The events to show, oldest first. The very first time (nothing stored yet) everything already there
 * counts as seen, so a newly linked device doesn't replay a week of changes. An empty list only sets
 * that starting point when the server really sends jar events (`supported`): a snapshot cached by an
 * older build has none, and must not make the first real pull replay old changes as news.
 */
export function unseenEvents(storage: Storage, childId: string, events: readonly JarEvent[], supported = true): JarEvent[] {
  const newest = events.reduce((max, e) => Math.max(max, e.id), 0)
  const seen = readSeen(storage, childId)
  if (seen === null) {
    if (newest > 0) writeSeen(storage, childId, newest)
    else if (supported)
      try {
        storage.setItem(seenKey(childId), '0')
      } catch {
        /* blocked storage */
      }
    return []
  }
  return events.filter((e) => e.id > seen).sort((a, b) => a.id - b.id)
}

/** Everything the child can see right now counts as seen. */
export function markAllSeen(storage: Storage, childId: string, events: readonly JarEvent[]): void {
  const newest = events.reduce((max, e) => Math.max(max, e.id), 0)
  if (newest > 0) writeSeen(storage, childId, newest)
}

/**
 * The ask sheet just showed an answer: its jar change needn't come back as news. The marker is a
 * high-water mark, so this only moves it when every unseen change is an answer; any other change (a
 * take-back, a gift) still shows later, with the answer beside it.
 */
export function markAnswerSeen(storage: Storage, childId: string, events: readonly JarEvent[]): void {
  const seen = readSeen(storage, childId)
  if (seen === null) return
  const fresh = events.filter((e) => e.id > seen)
  if (fresh.length > 0 && fresh.every((e) => e.kind === 'answer' || e.kind === 'auto_answer')) markAllSeen(storage, childId, fresh)
}

function newsMarkup(events: readonly JarEvent[], timeZone: string): string {
  if (events.length === 1) {
    const l = jarEventLine(events[0] as JarEvent)
    return `${l.detail ? `<p class="sheet__line kid-news__detail">${esc(l.detail)}</p>` : ''}<div class="sheet__actions">${button({ label: 'OK', variant: 'primary', size: 'L', block: true, attrs: { 'data-sheet-close': '' } })}</div>`
  }
  const rows = events
    .map((e) => {
      const l = jarEventLine(e)
      const sign = e.minutes > 0 ? 'kid-news__item--in' : 'kid-news__item--out'
      return `<li class="kid-news__item ${sign}"><p class="kid-news__title">${esc(l.title)}</p><p class="kid-news__meta">${esc([l.detail, clockTime(e.at, timeZone)].filter(Boolean).join(' · '))}</p></li>`
    })
    .join('')
  return `<ul class="kid-news" role="list">${rows}</ul><div class="sheet__actions">${button({ label: 'OK', variant: 'primary', size: 'L', block: true, attrs: { 'data-sheet-close': '' } })}</div>`
}

let showing = false

/** On Learn or Play with no sheet open: show what changed in the jar since the child last looked. */
export function showJarNews(app: App): void {
  if (showing || document.querySelector('.sheet-layer')) return
  const view = app.current().name
  if (view !== 'learn' && view !== 'play') return
  const m = app.store.model()
  const childId = m.childId
  if (!childId) return
  const fresh = unseenEvents(window.localStorage, childId, m.jarEvents, m.features.includes('jar_events'))
  if (fresh.length === 0) return
  showing = true
  const title = fresh.length === 1 ? jarEventLine(fresh[0] as JarEvent).title : 'Your jar changed'
  openSheet({
    title,
    body: newsMarkup(fresh, m.timeZone),
    // Seen once the child closes it (a sheet lost to a reload shows again next time).
    onClose: () => {
      showing = false
      markAllSeen(window.localStorage, childId, fresh)
    },
  })
  if (m.settings.difficulty === 1) {
    const said = fresh.map((e) => jarEventSentence(e).replace(' · ', '. ')).join('. ')
    void import('./speech').then((s) => s.speak(said))
  }
}
