/**
 * Quick actions shared by Today and child detail: "+10 min" (add_bonus) and Pause / Resume
 * (set_pause, P6). One tap applies; the store refetch confirms.
 */
import { esc } from '../../../shared/dom'
import { Clock, Moon, Pause, Play, icon } from '../../../shared/icons'
import { button, openSheet, setBusy, showToast } from '../../../shared/ui'
import type { Session } from '../../app/session'
import * as api from '../../data/api'
import { clockText, timeText } from '../../lib/format'
import { isPaused } from '../../lib/today'
import type { ChildToday } from '../../lib/model'

export const BONUS_MINUTES = 10

/** Two equal secondary buttons: "+10 min" and "Pause" / "Resume". */
export function quickActions(child: ChildToday): string {
  const paused = isPaused(child, new Date())
  return (
    `<div class="btn-row btn-row--equal pp-quick">` +
    button({ label: `+${BONUS_MINUTES} min`, attrs: { 'data-bonus': child.id, 'aria-label': `+${BONUS_MINUTES} min for ${child.nickname}` } }) +
    (paused
      ? button({ label: 'Resume', icon: Play, attrs: { 'data-resume': child.id, 'aria-label': `Resume play for ${child.nickname}` } })
      : button({ label: 'Pause', icon: Pause, attrs: { 'data-pause': child.id, 'aria-label': `Pause play for ${child.nickname}` } })) +
    `</div>`
  )
}

function pauseOption(mode: string, title: string, sub: string, glyph: typeof Clock): string {
  return (
    `<li><button type="button" class="list-row list-row--action" data-mode="${esc(mode)}">` +
    `<span class="list-row__lead">${icon(glyph, { size: 24 })}</span>` +
    `<span class="list-row__text"><span class="list-row__title">${esc(title)}</span>${sub ? `<span class="list-row__sub">${esc(sub)}</span>` : ''}</span>` +
    `</button></li>`
  )
}

function openPauseSheet(session: Session, child: ChildToday): void {
  const clock = session.clock()
  const inHour = timeText(new Date(Date.now() + 3_600_000), clock.tz, clock.h24)
  const wake = clockText(child.schedule.wake, clock.h24)
  const body =
    `<p class="sheet__line">Videos and games stop right away. Practice stays open.</p>` +
    `<ul class="list pp-sheet-list" role="list">` +
    pauseOption('hour', 'For 1 hour', `Until ${inHour}`, Clock) +
    pauseOption('tomorrow', 'Until tomorrow morning', `Until ${wake}`, Moon) +
    pauseOption('indefinite', 'Until I turn it back on', '', Pause) +
    `</ul><p class="pp-sheet-error" role="alert" hidden></p>`
  const sheet = openSheet({ title: `Pause play for ${child.nickname}`, body })
  sheet.body.addEventListener('click', async (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]')
    if (!row || row.getAttribute('aria-busy') === 'true') return
    for (const r of sheet.body.querySelectorAll<HTMLElement>('[data-mode]')) r.setAttribute('aria-disabled', 'true')
    row.setAttribute('aria-busy', 'true')
    const mode = row.dataset.mode as api.PauseMode
    const r = await api.setPause(child.id, mode)
    if (!r.ok) {
      for (const b of sheet.body.querySelectorAll<HTMLElement>('[data-mode]')) b.removeAttribute('aria-disabled')
      row.removeAttribute('aria-busy')
      const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
      if (err) {
        err.textContent = r.error
        err.hidden = false
      }
      return
    }
    await sheet.close()
    const until = mode === 'hour' ? ` until ${inHour}` : mode === 'tomorrow' ? ` until ${wake}` : ''
    showToast(`Paused play for ${child.nickname}${until}.`)
    void session.store.refresh()
  })
}

async function runAction(btn: HTMLElement, work: () => Promise<{ ok: boolean; error?: string }>, done: string): Promise<void> {
  setBusy(btn, true)
  const r = await work()
  if (btn.isConnected) setBusy(btn, false)
  showToast(r.ok ? done : (r.error ?? 'Couldn’t do that. Try again.'))
}

/** Delegated click handler for quick actions inside `host`. */
export function handleQuickAction(e: Event, session: Session): boolean {
  const t = e.target as HTMLElement
  const bonus = t.closest<HTMLElement>('[data-bonus]')
  const pause = t.closest<HTMLElement>('[data-pause]')
  const resume = t.closest<HTMLElement>('[data-resume]')
  const id = bonus?.dataset.bonus ?? pause?.dataset.pause ?? resume?.dataset.resume
  const child = id ? session.store.child(id) : undefined
  if (!child) return false
  if (!session.store.online) {
    showToast('You’re offline. Connect to change play time.')
    return true
  }
  if (bonus) {
    void runAction(bonus, () => api.addBonus(child.id, BONUS_MINUTES), `Added ${BONUS_MINUTES} minutes for ${child.nickname}.`).then(() => session.store.refresh())
  } else if (resume) {
    void runAction(resume, () => api.setPause(child.id, 'off'), `Play is back on for ${child.nickname}.`).then(() => session.store.refresh())
  } else if (pause) {
    openPauseSheet(session, child)
  }
  return true
}
