/**
 * No-school days (schedule.overrides, API.md 14.6): date ranges that use the "other days" play
 * window and don't count as school days. Validation mirrors valid_overrides(). Pure.
 */
import { addDays, isYmd, shortDay } from './format'
import type { Holiday, Schedule } from './model'

export const MAX_HOLIDAYS = 10
/** `to - from` may be at most 120 days, so a range covers up to 121 days. */
export const MAX_HOLIDAY_DAYS = 121
const FIRST = '2020-01-01'
const LAST = '2100-12-31'

/** Days in a range, both ends included. */
export function holidayDays(h: Pick<Holiday, 'from' | 'to'>): number {
  let n = 1
  let d = h.from
  while (d < h.to && n <= MAX_HOLIDAY_DAYS + 1) {
    d = addDays(d, 1)
    n++
  }
  return n
}

/** Why a range can't be added, or null. `today` is the family-local date. */
export function holidayError(from: string, to: string, existing: readonly Holiday[], today: string): string | null {
  if (!isYmd(from)) return 'Pick the first day.'
  const end = to || from
  if (!isYmd(end)) return 'Pick the last day.'
  if (end < from) return 'The last day can’t be before the first day.'
  if (from < FIRST || end > LAST) return 'Pick dates between 2020 and 2100.'
  if (end < today) return 'Those days are already over.'
  if (holidayDays({ from, to: end }) > MAX_HOLIDAY_DAYS) return `A range can be up to ${MAX_HOLIDAY_DAYS} days. Add a long break in two parts.`
  if (existing.some((h) => h.from === from && h.to === end)) return 'Those days are already on the list.'
  if (existing.length >= MAX_HOLIDAYS) return `You can add up to ${MAX_HOLIDAYS} ranges. Remove one first.`
  return null
}

/** Sorted, with the new range added. */
export function addHoliday(list: readonly Holiday[], from: string, to: string): Holiday[] {
  return [...list, { from, to: to || from, type: 'free' as const }].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
}

export const removeHoliday = (list: readonly Holiday[], index: number): Holiday[] => list.filter((_, i) => i !== index)

/** "Mon, Dec 22 – Fri, Jan 2" or "Mon, Dec 22". */
export function holidayText(h: Pick<Holiday, 'from' | 'to'>): string {
  return h.from === h.to ? shortDay(h.from) : `${shortDay(h.from)} – ${shortDay(h.to)}`
}

/** "1 day", "12 days", plus "· over" for a range that already ended. */
export function holidaySub(h: Pick<Holiday, 'from' | 'to'>, today: string): string {
  const n = holidayDays(h)
  const days = n === 1 ? '1 day' : `${n} days`
  if (h.to < today) return `${days} · over`
  if (h.from <= today) return `${days} · today is one`
  return days
}

/** The schedule with these holidays; the key is left out when there are none. */
export function withHolidays(s: Schedule, list: readonly Holiday[]): Schedule {
  const { overrides: _old, ...rest } = s
  return list.length ? { ...rest, overrides: list } : rest
}
