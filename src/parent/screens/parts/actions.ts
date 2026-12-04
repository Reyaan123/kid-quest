/**
 * Quick actions shared by Today and child detail: "+10 min" (add_bonus, behind a 5 s Undo) and
 * Pause / Resume (set_pause, P6), for one child or the whole family.
 */
import { esc } from '../../../shared/dom'
import { Clock, Minus, Moon, Pause, Play } from '../../../shared/icons'
import { button, iconSquare, openSheet, setBusy, showToast } from '../../../shared/ui'
import type { Session } from '../../app/session'
import { undoable } from '../../app/undo'
import * as api from '../../data/api'
import { clockText, localDay, addDays, timeText, weekdayName } from '../../lib/format'
import { isPaused } from '../../lib/today'
import { can } from '../../lib/access'
import { openTakeBack } from './takeBack'
import type { ChildToday } from '../../lib/model'

export const BONUS_MINUTES = 10
const PAUSE_ALL = 'all'

/**
 * Tinted quick buttons: "+10 min", "Take back" (when this grown-up may, critique H5) and Pause /
 * Resume. While this phone is offline they show as unavailable instead of failing after the tap
 * (visual finding 14).
 */
export function quickActions(child: ChildToday, online = true): string {
  const paused = isPaused(child, new Date())
  const off = online ? {} : { 'aria-disabled': 'true' }
  return (
    `<div class="btn-row btn-row--equal pp-quick">` +
    button({ label: `+${BONUS_MINUTES} min`, attrs: { 'data-bonus': child.id, 'aria-label': `+${BONUS_MINUTES} min for ${child.nickname}`, ...off } }) +
    (can(child, 'adjust') ? button({ label: 'Take back', icon: Minus, attrs: { 'data-take': child.id, 'aria-label': `Take minutes back from ${child.nickname}`, ...off } }) : '') +
    (paused
      ? button({ label: 'Resume', icon: Play, attrs: { 'data-resume': child.id, 'aria-label': `Resume play for ${child.nickname}`, ...off } })
      : button({ label: 'Pause', icon: Pause, attrs: { 'data-pause': child.id, 'aria-label': `Pause play for ${child.nickname}`, ...off } })) +
    `</div>`
  )
}

/** "Pause all" / "Resume all" for the Today header (only with two or more children). */
export function familyAction(children: readonly ChildToday[]): string {
  if (children.length < 2) return ''
  const now = new Date()
  const allPaused = children.every((c) => isPaused(c, now))
  return allPaused
    ? button({ label: 'Resume all', size: 'S', variant: 'gray', attrs: { 'data-resume': PAUSE_ALL } })
    : button({ label: 'Pause all', size: 'S', variant: 'gray', icon: Pause, attrs: { 'data-pause': PAUSE_ALL, 'aria-label': 'Pause play for everyone' } })
}

function pauseOption(mode: string, title: string, sub: string, glyph: typeof Clock): string {
  return (
    `<li><button type="button" class="list-row list-row--action" data-mode="${esc(mode)}">` +
    `<span class="list-row__lead">${iconSquare(glyph)}</span>` +
    `<span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(title)}</span>${sub ? `<span class="list-row__sub">${esc(sub)}</span>` : ''}</span></span>` +
    `</button></li>`
  )
}

/** "7:00 am tomorrow" or "7:00 am" when the wake time is still ahead today (polish 66). */
function wakeLine(child: ChildToday, session: Session): string {
  const clock = session.clock()
  const wake = clockText(child.schedule.wake, clock.h24)
  const nowHHMM = timeText(new Date(), clock.tz, true)
  if (nowHHMM < child.schedule.wake) return `Until ${wake} today`
  const tomorrow = addDays(localDay(new Date(), clock.tz), 1)
  return `Until ${wake} ${weekdayName(tomorrow)}`
}

function openPauseSheet(session: Session, children: readonly ChildToday[]): void {
  const clock = session.clock()
  const first = children[0]
  if (!first) return
  const inHour = timeText(new Date(Math.floor((Date.now() + 3_600_000) / 60_000) * 60_000), clock.tz, clock.h24)
  const everyone = children.length > 1
  const body =
    `<p class="sheet__line">Videos and games stop right away. Practice stays open.</p>` +
    `<ul class="list pp-sheet-list" role="list">` +
    pauseOption('hour', 'For 1 hour', `Until ${inHour}`, Clock) +
    pauseOption('tomorrow', 'Until tomorrow morning', wakeLine(first, session), Moon) +
    pauseOption('indefinite', 'Until I turn it back on', '', Pause) +
    `</ul><p class="pp-sheet-error" role="alert" hidden></p>`
  const sheet = openSheet({ title: everyone ? 'Pause play for everyone' : `Pause play for ${first.nickname}`, body })
  sheet.body.addEventListener('click', async (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]')
    if (!row || row.getAttribute('aria-busy') === 'true' || row.getAttribute('aria-disabled') === 'true') return
    for (const r of sheet.body.querySelectorAll<HTMLElement>('[data-mode]')) r.setAttribute('aria-disabled', 'true')
    row.setAttribute('aria-busy', 'true')
    const mode = row.dataset.mode as api.PauseMode
    const results = await Promise.all(children.map((c) => api.setPause(c.id, mode)))
    const failed = results.find((r) => !r.ok)
    if (failed && !failed.ok) {
      for (const b of sheet.body.querySelectorAll<HTMLElement>('[data-mode]')) b.removeAttribute('aria-disabled')
      row.removeAttribute('aria-busy')
      const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
      if (err) {
        err.textContent = failed.error
        err.hidden = false
      }
      void session.store.refresh()
      return
    }
    await sheet.close()
    const until = mode === 'hour' ? ` until ${inHour}` : mode === 'tomorrow' ? ` until ${clockText(first.schedule.wake, clock.h24)}` : ''
    showToast(`Paused play for ${everyone ? 'everyone' : first.nickname}${until}.`)
    void session.store.refresh()
  })
}

async function resume(btn: HTMLElement, session: Session, children: readonly ChildToday[]): Promise<void> {
  setBusy(btn, true)
  const results = await Promise.all(children.map((c) => api.setPause(c.id, 'off')))
  if (btn.isConnected) setBusy(btn, false)
  const failed = results.find((r) => !r.ok)
  const who = children.length > 1 ? 'everyone' : (children[0]?.nickname ?? '')
  showToast(failed && !failed.ok ? failed.error : `Play is back on for ${who}.`)
  void session.store.refresh()
}

/** "+10 min" waits behind Undo, then calls add_bonus. */
const queuedBonus = new Set<string>()

function bonus(session: Session, child: ChildToday): void {
  if (queuedBonus.has(child.id)) return
  queuedBonus.add(child.id)
  undoable({
    message: `Adding ${BONUS_MINUTES} minutes for ${child.nickname}.`,
    undoneMessage: `Nothing was added for ${child.nickname}.`,
    undo: () => {
      queuedBonus.delete(child.id)
    },
    commit: async () => {
      try {
        const r = await api.addBonus(child.id, BONUS_MINUTES)
        if (!r.ok) showToast(r.code === 'bonus_limit' ? `Nothing was added. Grown-ups with “Requests only” can give ${child.nickname} up to 30 minutes a day.` : r.error)
      } finally {
        queuedBonus.delete(child.id)
        void session.store.refresh()
      }
    },
  })
}

/** Delegated click handler for quick actions inside `host`. */
export function handleQuickAction(e: Event, session: Session): boolean {
  const t = e.target as HTMLElement
  const bonusBtn = t.closest<HTMLElement>('[data-bonus]')
  const takeBtn = t.closest<HTMLElement>('[data-take]')
  const pause = t.closest<HTMLElement>('[data-pause]')
  const resumeBtn = t.closest<HTMLElement>('[data-resume]')
  const id = bonusBtn?.dataset.bonus ?? takeBtn?.dataset.take ?? pause?.dataset.pause ?? resumeBtn?.dataset.resume
  if (!id) return false
  const all = session.store.today ?? []
  const targets = id === PAUSE_ALL ? all : all.filter((c) => c.id === id)
  if (targets.length === 0) return false
  if (!session.store.online) {
    showToast('You’re offline. Connect to change play time.')
    return true
  }
  const one = targets[0] as ChildToday
  if (bonusBtn) bonus(session, one)
  else if (takeBtn) openTakeBack(session, one)
  else if (resumeBtn) void resume(resumeBtn, session, id === PAUSE_ALL ? targets : [one])
  else if (pause) openPauseSheet(session, id === PAUSE_ALL ? targets.filter((c) => !isPaused(c, new Date())) : [one])
  return true
}

