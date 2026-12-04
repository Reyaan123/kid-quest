/**
 * Today child panel (DESIGN 13.20, v2): one inset-grouped cell per child, like a Screen Time
 * child row: who and what now, the jar, three stats, the latest event and two quick actions.
 * Live updates patch it in place.
 */
import { esc } from '../../../shared/dom'
import { ChevronRight, Link, icon } from '../../../shared/icons'
import { jar, monogram, progressBar, stat, statusLine } from '../../../shared/ui'
import type { Session } from '../../app/session'
import { activitySentence, decisionsByRequest, foldDecisions, requestLine } from '../../lib/activityText'
import { localDay, shortDay, timeText } from '../../lib/format'
import type { ActivityItem, ChildToday } from '../../lib/model'
import { earnedText, jarText, offlineStatusText, playedStat, practiceStat, scheduleLines, statusText } from '../../lib/today'
import { quickActions } from './actions'

function jarRow(c: ChildToday, session: Session): string {
  const clock = session.clock()
  const lines = scheduleLines(c, clock)
    .filter(Boolean)
    .map((l) => `<span>${esc(l)}</span>`)
    .join('')
  return (
    `<div class="pp-panel__jar">` +
    `<div class="pp-panel__jarfig">${jar({ balance: c.balanceSeconds / 60, cap: c.rules.dailyMaxMinutes, size: 'compact' })}</div>` +
    `<div class="pp-panel__amount"><span class="pp-panel__minutes" data-live="jar">${esc(jarText(c.balanceSeconds))}</span><span class="pp-panel__caption">in the jar</span></div>` +
    `<div class="pp-panel__sched">${lines}</div></div>`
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
  const earned = stat({ label: 'Earned', value: earnedText(c) }).replace('class="stat__value"', 'class="stat__value" data-live="earned"').replace(/<\/div>$/, `${bar}</div>`)
  return `<div class="stat-row pp-panel__stats">${earned}${stat({ label: 'Played', value: played.value, sub: played.sub || undefined })}${stat({ label: 'Practice', value: practice.value, sub: practice.sub })}</div>`
}

/**
 * One line: the newest thing that happened (critique H7). A request carries its outcome ("Asked for
 * 15 min · Answered for you: gave 10 minutes") and is dated by its answer, so an auto-answer or
 * another grown-up's answer made while you were away is what Today shows.
 */
function latest(c: ChildToday, session: Session): string {
  const clock = session.clock()
  const href = `#activity/${esc(c.id)}`
  const ctx = { tz: clock.tz, h24: clock.h24, meId: session.userId }
  const decisions = decisionsByRequest(c.recent)
  const when = (i: ActivityItem): string => (i.kind === 'request' ? (decisions.get(i.data.requestId)?.at ?? i.at) : i.at)
  const item = foldDecisions(c.recent).reduce<ActivityItem | null>((best, i) => (!best || when(i) > when(best) ? i : best), null)
  if (!item) {
    return `<a class="pp-panel__row" href="${href}"><span class="pp-panel__rowtext ink-2">Nothing yet today</span>${icon(ChevronRight, { size: 14, className: 'icon--chevron' })}</a>`
  }
  const text = item.kind === 'request' ? requestLine(item, decisions.get(item.data.requestId), ctx) : activitySentence(item, ctx).text
  const at = when(item)
  const day = localDay(new Date(at), clock.tz)
  const stamp = day === localDay(clock.now, clock.tz) ? timeText(at, clock.tz, clock.h24) : shortDay(day).slice(0, 3)
  return (
    `<a class="pp-panel__row" href="${href}">` +
    `<span class="pp-panel__rowtext"><span class="pp-panel__latest">${esc(text)}</span><span class="pp-panel__when">${esc(stamp)}</span><span class="visually-hidden">, all activity for ${esc(c.nickname)}</span></span>` +
    `${icon(ChevronRight, { size: 14, className: 'icon--chevron' })}</a>`
  )
}

function noDevice(c: ChildToday): string {
  return `<a class="pp-panel__row pp-panel__row--action" href="#child/${esc(c.id)}/devices">${icon(Link, { size: 20 })}<span class="pp-panel__rowtext">Link ${esc(c.nickname)}’s device</span>${icon(ChevronRight, { size: 14, className: 'icon--chevron' })}</a>`
}

/** The whole panel. `data-child` lets live updates find it. */
export function childPanel(c: ChildToday, session: Session): string {
  const status = session.store.online ? statusText(c, session.clock()) : offlineStatusText(c, session.clock())
  return (
    `<section class="pp-panel" data-child="${esc(c.id)}" aria-labelledby="panel-${esc(c.id)}">` +
    `<a class="pp-panel__head" href="#child/${esc(c.id)}">${monogram(c.nickname, c.avatar, 40)}` +
    `<span class="pp-panel__who"><h2 class="pp-panel__name" id="panel-${esc(c.id)}">${esc(c.nickname)}</h2>${statusLine(status.text, status.tone)}</span>` +
    `${icon(ChevronRight, { size: 14, className: 'icon--chevron' })}</a>` +
    `<div class="pp-panel__body">${jarRow(c, session)}${statsRow(c)}</div>` +
    (c.status === 'no_device' ? noDevice(c) : latest(c, session)) +
    `<div class="pp-panel__actions">${quickActions(c, session.store.online)}</div>` +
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
  for (const key of ['data-bonus', 'data-take', 'data-pause', 'data-resume']) {
    const v = el.getAttribute(key)
    if (v) return `[${key}="${CSS.escape(v)}"], [data-pause="${CSS.escape(v)}"], [data-resume="${CSS.escape(v)}"]`
  }
  if (el.matches('.pp-panel__head')) return '.pp-panel__head'
  if (el.matches('.pp-panel__row')) return '.pp-panel__row'
  return null
}
