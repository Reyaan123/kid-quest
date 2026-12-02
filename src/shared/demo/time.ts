/**
 * Family-time-zone arithmetic for the demo backend: the same day/instant rules Postgres applies with
 * `timestamptz at time zone tz` (DST-correct), using only Intl.
 */

export const MS_PER_SECOND = 1_000
export const MS_PER_MINUTE = 60_000
export const MS_PER_HOUR = 3_600_000
export const MS_PER_DAY = 86_400_000

/** A calendar date, `YYYY-MM-DD`, with no time zone. */
export type DateStr = string

export interface LocalParts {
  readonly date: DateStr
  /** Seconds since local midnight (0..86399). */
  readonly sec: number
  /** ISO weekday, Monday = 1 .. Sunday = 7. */
  readonly isoDow: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formatters.set(tz, f)
  }
  return f
}

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length === 0 || tz.length > 64) return false
  try {
    formatter(tz)
    return true
  } catch {
    return false
  }
}

/** The browser's own zone, or New York (the database default) when it is unknown. */
export function browserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return isValidTimeZone(tz) ? tz : 'America/New_York'
  } catch {
    return 'America/New_York'
  }
}

interface Wall {
  readonly y: number
  readonly m: number
  readonly d: number
  readonly sec: number
}

function wallOf(ms: number, tz: string): Wall {
  const parts: Record<string, number> = {}
  for (const p of formatter(tz).formatToParts(new Date(ms))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value)
  }
  const hour = parts.hour === 24 ? 0 : parts.hour
  return { y: parts.year, m: parts.month, d: parts.day, sec: hour * 3600 + parts.minute * 60 + parts.second }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

function dateOf(y: number, m: number, d: number): DateStr {
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`
}

function parseDate(date: DateStr): { y: number; m: number; d: number } {
  const [y, m, d] = date.split('-').map(Number)
  return { y, m, d }
}

export function localParts(ms: number, tz: string): LocalParts {
  const w = wallOf(ms, tz)
  const date = dateOf(w.y, w.m, w.d)
  return { date, sec: w.sec, isoDow: isoDow(date) }
}

export function localDate(ms: number, tz: string): DateStr {
  return localParts(ms, tz).date
}

/** Offset (local - UTC) in ms of `tz` at the instant `ms`, to the second. */
function offsetAt(ms: number, tz: string): number {
  const w = wallOf(ms, tz)
  const asUtc = Date.UTC(w.y, w.m - 1, w.d) + w.sec * MS_PER_SECOND
  return asUtc - Math.floor(ms / MS_PER_SECOND) * MS_PER_SECOND
}

/**
 * The absolute instant of local wall time `sec` on `date` in `tz` (Postgres `(date + time) at time zone tz`).
 * A time skipped by a spring-forward jump uses the offset from before the jump; a repeated time after a
 * fall-back jump uses the offset from after it — both exactly as PostgreSQL resolves them.
 */
export function instantOf(date: DateStr, sec: number, tz: string): number {
  const { y, m, d } = parseDate(date)
  const guess = Date.UTC(y, m - 1, d) + sec * MS_PER_SECOND
  const before = offsetAt(guess - MS_PER_DAY, tz)
  const after = offsetAt(guess + MS_PER_DAY, tz)
  const valid = [after, before].filter((o, i, all) => all.indexOf(o) === i).map((o) => guess - o)
    .filter((t) => {
      const w = wallOf(t, tz)
      return dateOf(w.y, w.m, w.d) === date && w.sec === sec
    })
  if (valid.length === 0) return guess - before
  // Two valid readings (fall back): the later instant carries the offset in force after the transition.
  return Math.max(...valid)
}

export function dayStart(tz: string, date: DateStr): number {
  return instantOf(date, 0, tz)
}

export function addDays(date: DateStr, n: number): DateStr {
  const { y, m, d } = parseDate(date)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return dateOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

export function isoDow(date: DateStr): number {
  const { y, m, d } = parseDate(date)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return day === 0 ? 7 : day
}

/** Monday of the ISO week holding `date` (Postgres `date_trunc('week', ...)`). */
export function mondayOf(date: DateStr): DateStr {
  return addDays(date, 1 - isoDow(date))
}

export function isDateStr(v: unknown): v is DateStr {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const { y, m, d } = parseDate(v)
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

/** `HH:MM` to seconds since midnight. */
export function hhmmToSec(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 3600 + m * 60
}

/** RPC JSON timestamp: ISO 8601 UTC with milliseconds and `Z` (the database's `iso_ts`). */
export function isoTs(ms: number | null): string | null {
  return ms === null ? null : new Date(ms).toISOString()
}

/** Direct table reads (PostgREST) render timestamptz as `...+00:00`. */
export function pgTs(iso: string | null): string | null {
  return iso === null ? null : iso.replace(/Z$/, '+00:00')
}

export function ms(iso: string): number {
  return Date.parse(iso)
}
