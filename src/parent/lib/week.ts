/** Weekly summary wording and chart scale (DESIGN 14.9, 13.23). No invented praise. Pure. */
import { durationText } from './format'
import type { WeeklySummary } from './model'

const keep = (s: string): string => s.replace(/ /g, ' ')

/**
 * "3 more than last week" / "Same as last week" / "8 min less than last week" (DESIGN 14.9: words,
 * no arrows). The amount never splits ("1 h 5 min" stays on one line), and a partial week is
 * explained once, in the footer, instead of "Mon–Thu last week" in every cell (visual 8).
 */
export function deltaText(now: number, prev: number, unit: 'count' | 'seconds'): string {
  const diff = unit === 'seconds' ? Math.round(now / 60) - Math.round(prev / 60) : now - prev
  if (diff === 0) return 'Same as last week'
  if (unit === 'seconds') return `${keep(durationText(Math.abs(diff) * 60))} ${diff > 0 ? 'more' : 'less'} than last week`
  return `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than last week`
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** "Mon–Wed" for the first n days of a week (n = 1 gives "Mon"), joined so it never splits at the dash. */
export function daysLabel(n: number): string {
  const last = DAY_SHORT[Math.max(0, Math.min(6, n - 1))] ?? 'Sun'
  return n <= 1 ? 'Mon' : `Mon⁠–⁠${last}`
}

export interface PartialTotals {
  readonly sets: number
  readonly earnedS: number
  readonly playedS: number
}

/** Totals of the first `n` days (critique M6: compare a week in progress with the same days). */
export function firstDays(w: WeeklySummary, n: number): PartialTotals {
  const days = w.days.slice(0, n)
  return {
    sets: days.reduce((a, d) => a + d.sets, 0),
    earnedS: days.reduce((a, d) => a + d.earnedS, 0),
    playedS: days.reduce((a, d) => a + d.playedS, 0),
  }
}

/** Accuracy delta in percentage points, or null when either week has no answers. */
export function accuracyDelta(w: WeeklySummary): string | null {
  if (w.totals.total === 0 || w.prevTotals.total === 0) return null
  const a = Math.round((w.totals.correct / w.totals.total) * 100)
  const b = Math.round((w.prevTotals.correct / w.prevTotals.total) * 100)
  if (a === b) return 'Same as last week'
  return `${keep(`${Math.abs(a - b)} points`)} ${a > b ? 'higher' : 'lower'} than last week`
}

/** Y axis max in minutes: the biggest bar rounded up to 30, at least 30. */
export function chartMaxMinutes(w: WeeklySummary): number {
  const biggest = Math.max(0, ...w.days.flatMap((d) => [d.earnedS / 60, d.playedS / 60]))
  return Math.max(30, Math.ceil(biggest / 30) * 30)
}

/** "Asked 4 times · you gave time 3 times · said no once". */
export function requestsLine(r: WeeklySummary['requests']): string {
  if (r.asked === 0) return 'No requests this week.'
  const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)
  const parts = [`Asked ${times(r.asked)}`]
  if (r.approved > 0) parts.push(`you gave time ${times(r.approved)}`)
  if (r.denied > 0) parts.push(`said no ${times(r.denied)}`)
  const other = r.asked - r.approved - r.denied
  // Expired and cancelled both mean nobody answered; the summary doesn't say which (critique 28).
  if (other > 0) parts.push(other === 1 ? '1 wasn’t answered' : `${other} weren’t answered`)
  return parts.join(' · ')
}

export function streakLine(days: number, current: boolean): string {
  if (days === 0) return current ? 'No streak yet this week.' : 'No streak at the end of the week.'
  const lead = days === 1 ? '1 day in a row' : `${days} days in a row`
  return current ? `${lead} so far` : `${lead} at the end of the week`
}

/** Week has any practice at all. */
export const hasPractice = (w: WeeklySummary): boolean => w.totals.sets > 0

/** Skills below 70% right, weakest first (the server already sorts), at most 3 (critique minor 6). */
export const WORTH_BELOW = 0.7
export function worthPractising(w: WeeklySummary): WeeklySummary['skills'] {
  return w.skills.filter((s) => s.total > 0 && s.correct / s.total < WORTH_BELOW).slice(0, 3)
}
