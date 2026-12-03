/**
 * Day chart (DESIGN 13.23, critique visual 17): Monday to Sunday, earned (minutes amber) and played (neutral data) bars, a 0 and
 * a max gridline in 30-minute steps, a text summary for screen readers and a table alternative.
 * Tap or hover a day for exact values.
 */
import { esc } from '../../../shared/dom'
import { durationText, weekdayName } from '../../lib/format'
import type { WeeklySummary } from '../../lib/model'
import { chartMaxMinutes } from '../../lib/week'

const W = 336
const H = 160
const TOP = 12
const BOTTOM = 24
const LEFT = 48
const BAR = 12
const GAP = 4
const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function summary(w: WeeklySummary): string {
  const earned = w.days.reduce((n, d) => n + d.earnedS, 0)
  const played = w.days.reduce((n, d) => n + d.playedS, 0)
  const best = [...w.days].sort((a, b) => b.earnedS - a.earnedS)[0]
  const top = best && best.earnedS > 0 ? ` Most earned on ${weekdayName(best.date)}: ${durationText(best.earnedS)}.` : ''
  return `Minutes by day. Earned ${durationText(earned)}, played ${durationText(played)} this week.${top}`
}

export function dayChart(w: WeeklySummary, today: string): string {
  const max = chartMaxMinutes(w)
  const plotH = H - TOP - BOTTOM
  const slot = (W - LEFT) / 7
  const y = (min: number) => TOP + plotH - (Math.min(min, max) / max) * plotH
  const bars = w.days
    .map((d, i) => {
      const x = LEFT + i * slot + (slot - (BAR * 2 + GAP)) / 2
      const e = d.earnedS / 60
      const p = d.playedS / 60
      const isToday = d.date === today
      return (
        `<g class="pp-chart__day${isToday ? ' pp-chart__day--today' : ''}" data-day="${i}">` +
        `<rect class="pp-chart__hit" x="${(LEFT + i * slot).toFixed(1)}" y="${TOP}" width="${slot.toFixed(1)}" height="${plotH + BOTTOM}"/>` +
        (e > 0 ? `<rect class="pp-chart__earned" x="${x.toFixed(1)}" y="${y(e).toFixed(1)}" width="${BAR}" height="${(TOP + plotH - y(e)).toFixed(1)}" rx="2"/>` : '') +
        (p > 0 ? `<rect class="pp-chart__played" x="${(x + BAR + GAP).toFixed(1)}" y="${y(p).toFixed(1)}" width="${BAR}" height="${(TOP + plotH - y(p)).toFixed(1)}" rx="2"/>` : '') +
        `<text class="pp-chart__label" x="${(LEFT + i * slot + slot / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${LETTERS[i]}</text></g>`
      )
    })
    .join('')
  const grid =
    `<line class="pp-chart__grid" x1="${LEFT}" x2="${W}" y1="${TOP + plotH}" y2="${TOP + plotH}"/>` +
    `<line class="pp-chart__grid" x1="${LEFT}" x2="${W}" y1="${TOP}" y2="${TOP}"/>` +
    `<text class="pp-chart__axis" x="${LEFT - 6}" y="${TOP + plotH + 4}" text-anchor="end">0</text>` +
    `<text class="pp-chart__axis" x="${LEFT - 6}" y="${TOP + 4}" text-anchor="end">${max} min</text>`
  return (
    `<div class="pp-chart">` +
    `<div class="pp-chart__legend t-small"><span><i class="pp-key pp-key--earned"></i>Earned</span><span><i class="pp-key pp-key--played"></i>Played</span></div>` +
    `<div class="pp-chart__plot"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(summary(w))}">${grid}${bars}</svg>` +
    `<div class="pp-chart__tip" hidden></div></div>` +
    `<button type="button" class="btn btn--quiet btn--flush btn--s" data-chart-table aria-expanded="false" aria-controls="week-table"><span class="btn__label">Show as table</span></button>` +
    `<div id="week-table" hidden>${dayTable(w)}</div></div>`
  )
}

function dayTable(w: WeeklySummary): string {
  const rows = w.days
    .map((d) => `<tr><th scope="row">${esc(weekdayName(d.date))}</th><td class="tnum">${d.sets}</td><td class="tnum">${esc(durationText(d.earnedS))}</td><td class="tnum">${esc(durationText(d.playedS))}</td></tr>`)
    .join('')
  return `<table class="pp-table"><caption class="visually-hidden">Minutes by day</caption><thead><tr><th scope="col">Day</th><th scope="col">Sets</th><th scope="col">Earned</th><th scope="col">Played</th></tr></thead><tbody>${rows}</tbody></table>`
}

/** Tooltip on hover/tap and the table toggle. */
export function bindChart(root: HTMLElement, w: WeeklySummary): () => void {
  const tip = root.querySelector<HTMLElement>('.pp-chart__tip')
  const plot = root.querySelector<HTMLElement>('.pp-chart__plot')
  const show = (e: Event) => {
    const g = (e.target as Element).closest<SVGGElement>('[data-day]')
    const d = g ? w.days[Number(g.dataset.day)] : undefined
    if (!tip || !plot || !d || !g) return
    tip.innerHTML = `<strong>${esc(weekdayName(d.date))}</strong><span>Earned ${esc(durationText(d.earnedS))}</span><span>Played ${esc(durationText(d.playedS))}</span><span>${d.sets === 1 ? '1 set' : `${d.sets} sets`}</span>`
    tip.hidden = false
    const box = g.getBoundingClientRect()
    const host = plot.getBoundingClientRect()
    const left = Math.min(Math.max(box.left - host.left + box.width / 2, 60), host.width - 60)
    tip.style.left = `${left}px`
  }
  const hide = () => {
    if (tip) tip.hidden = true
  }
  const toggle = (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-chart-table]')
    if (!btn) return
    const open = btn.getAttribute('aria-expanded') !== 'true'
    btn.setAttribute('aria-expanded', String(open))
    const label = btn.querySelector('.btn__label')
    if (label) label.textContent = open ? 'Hide table' : 'Show as table'
    const table = root.querySelector<HTMLElement>('#week-table')
    if (table) table.hidden = !open
  }
  plot?.addEventListener('pointerover', show)
  plot?.addEventListener('click', show)
  plot?.addEventListener('pointerleave', hide)
  root.addEventListener('click', toggle)
  return () => {
    plot?.removeEventListener('pointerover', show)
    plot?.removeEventListener('click', show)
    plot?.removeEventListener('pointerleave', hide)
    root.removeEventListener('click', toggle)
  }
}
