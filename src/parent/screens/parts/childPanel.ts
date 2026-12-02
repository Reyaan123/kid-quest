/**
 * Today child panel (DESIGN 13.20): who, what now, the jar, earned / played / practice, the last
 * three things that happened, and the two quick actions. Live updates patch it in place.
 */
import { esc } from '../../../shared/dom'
import { ChevronRight, Link, Pause, icon } from '../../../shared/icons'
import { button, chip, jar, monogram, progressBar, stat, statusLine } from '../../../shared/ui'
import type { Session } from '../../app/session'
import { localDay } from '../../lib/format'
import type { ChildToday } from '../../lib/model'
import { earnedText, jarText, pausedText, playedStat, practiceStat, scheduleLines, statusText } from '../../lib/today'
import { quickActions } from './actions'
import { activityList } from './activityRows'

function jarRow(c: ChildToday, session: Session): string {
  const clock = session.clock()
  const paused = pausedText(c, clock)
  const right = paused
    ? chip(paused, 'neutral', Pause)
    : scheduleLines(c, clock)
        .map((l) => `<span>${esc(l)}</span>`)
        .join('')
  const minutes = c.balanceSeconds / 60
  return (
    `<div class="pp-panel__jar">` +
    `<div class="pp-panel__jarfig">${jar({ balance: minutes, cap: c.rules.dailyMaxMinutes, size: 'compact' })}</div>` +
    `<div class="pp-panel__amount"><span class="t-stat-lg" data-live="jar">${esc(jarText(c.balanceSeconds))}</span><span class="t-small ink-2">in the jar</span></div>` +
    `<div class="pp-panel__sched">${right}</div></div>`
  )
}

function statsRow(c: ChildToday): string {
  const practice = practiceStat(c)
  const played = playedStat(c)
  const earnedMin = Math.floor(c.earnedTodaySeconds / 60)
  const bar = progressBar({
    value: earnedMin,
    max: c.rules.dailyMaxMinutes,
    label: `Earned today by ${c.nickname}`,
    earned: true,
    valueText: `${earnedMin} of ${c.rules.dailyMaxMinutes} minutes`,
  })
  return (
    `<div class="stat-row pp-panel__stats">` +
    `<div class="stat"><span class="stat__label">Earned</span><span class="stat__value" data-live="earned">${esc(earnedText(c))}</span>${bar}</div>` +
    stat({ label: 'Played', value: played.value, sub: played.sub || undefined }) +
    stat({ label: 'Practice', value: practice.value, sub: practice.sub }) +
    `</div>`
  )
}

function recent(c: ChildToday, session: Session): string {
  const clock = session.clock()
  const link = `<a class="btn btn--quiet btn--flush pp-panel__all" href="#activity/${esc(c.id)}"><span class="btn__label">All activity</span></a>`
  if (c.recent.length === 0) {
    return `<div class="pp-panel__recent"><p class="t-small ink-2">Nothing yet today.</p>${link}</div>`
  }
  const list = activityList(c.recent.slice(0, 3), { tz: clock.tz, h24: clock.h24, meId: session.userId }, { compact: true, today: localDay(clock.now, clock.tz) })
  return `<div class="pp-panel__recent">${list}${link}</div>`
}

function noDevice(c: ChildToday): string {
  if (c.status !== 'no_device') return ''
  return `<div class="pp-panel__link">${button({ label: 'Link a device', icon: Link, variant: 'quiet', size: 'S', flush: true, href: `#child/${c.id}/devices` })}</div>`
}

/** The whole panel. `data-child` lets live updates find it. */
export function childPanel(c: ChildToday, session: Session): string {
  const status = statusText(c, session.clock())
  return (
    `<section class="panel pp-panel" data-child="${esc(c.id)}" aria-labelledby="panel-${esc(c.id)}">` +
    `<a class="pp-panel__head" href="#child/${esc(c.id)}">${monogram(c.nickname, c.avatar, 40)}` +
    `<span class="pp-panel__who"><h2 class="t-h3" id="panel-${esc(c.id)}">${esc(c.nickname)}</h2>${statusLine(status.text, status.tone)}</span>` +
    `${icon(ChevronRight, { size: 20, className: 'icon--chevron' })}</a>` +
    noDevice(c) +
    jarRow(c, session) +
    statsRow(c) +
    recent(c, session) +
    quickActions(c) +
    `</section>`
  )
}

/**
 * Patch a panel in place: swap its parts, keep focus on the same control if it was inside, and
 * flash changed numbers once (DESIGN 13.20).
 */
export function patchPanel(panel: HTMLElement, c: ChildToday, session: Session): void {
  const before = new Map([...panel.querySelectorAll<HTMLElement>('[data-live]')].map((el) => [el.dataset.live, el.textContent]))
  const focused = document.activeElement instanceof HTMLElement && panel.contains(document.activeElement) ? focusKey(document.activeElement) : null
  const tpl = document.createElement('template')
  tpl.innerHTML = childPanel(c, session)
  const next = tpl.content.firstElementChild as HTMLElement
  panel.replaceChildren(...next.childNodes)
  for (const el of panel.querySelectorAll<HTMLElement>('[data-live]')) {
    const old = before.get(el.dataset.live)
    if (old !== undefined && old !== el.textContent) el.classList.add('pp-changed')
  }
  if (focused) panel.querySelector<HTMLElement>(focused)?.focus({ preventScroll: true })
}

function focusKey(el: HTMLElement): string | null {
  for (const key of ['data-bonus', 'data-pause', 'data-resume']) {
    const v = el.getAttribute(key)
    if (v) return `[data-bonus="${CSS.escape(v)}"], [data-pause="${CSS.escape(v)}"], [data-resume="${CSS.escape(v)}"]`
  }
  if (el.matches('.pp-panel__head')) return '.pp-panel__head'
  if (el.matches('.pp-panel__all')) return '.pp-panel__all'
  return null
}
