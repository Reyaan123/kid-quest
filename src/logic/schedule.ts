/**
 * Play state (PRODUCT 4.2, API 7.1): the same algorithm the database runs in `play_state`,
 * so the child device can enforce play hours, bedtime and pauses offline.
 * All wall-clock maths happens in the family time zone and is DST-correct.
 */
import { clampInt, isRecord } from './sanitize'

export type HHMM = string
export interface DayWindow {
  readonly playFrom: HHMM
  readonly playUntil: HHMM
  readonly bedtime: HHMM
}
/** A no-school range (schedule.overrides): those days use the `free` window and are not school days. */
export interface Holiday {
  readonly from: string
  readonly to: string
  readonly type: 'free'
}
export interface Schedule {
  readonly v: 1
  readonly enabled: boolean
  /** ISO weekdays, Monday = 1. */
  readonly schoolDays: readonly number[]
  readonly school: DayWindow
  readonly free: DayWindow
  readonly wake: HHMM
  /** Holiday ranges (API 14.6). Absent means none. */
  readonly overrides?: readonly Holiday[]
}

export type PlayBlock = 'ok' | 'paused' | 'bedtime' | 'before_window' | 'after_window' | 'play_cap' | 'empty'
export interface PlayState {
  readonly canPlay: boolean
  readonly canPractice: boolean
  readonly block: PlayBlock
  /** When play can next start (ISO), or null (indefinite pause, empty jar, ok). */
  readonly until: string | null
}

export interface PlayStateInput {
  readonly schedule: Schedule
  readonly locked: boolean
  readonly lockedUntil: string | null
  readonly balanceSeconds: number
  readonly now: Date
  readonly timeZone: string
  /** settings.dailyPlayMaxMinutes; null or absent means no cap. */
  readonly playCapMinutes?: number | null
  /** Seconds played on `playedDate` (the server's `played_seconds` / `played_date`). */
  readonly playedSeconds?: number
  readonly playedDate?: string | null
}

export const DEFAULT_SCHEDULE: Schedule = {
  v: 1,
  enabled: false,
  schoolDays: [1, 2, 3, 4, 5],
  school: { playFrom: '15:00', playUntil: '19:30', bedtime: '20:00' },
  free: { playFrom: '08:00', playUntil: '19:30', bedtime: '20:30' },
  wake: '07:00',
}

const HHMM_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/

const time = (raw: unknown, fallback: HHMM): HHMM => (typeof raw === 'string' && HHMM_RE.test(raw) ? raw : fallback)

function sanitizeWindow(raw: unknown, d: DayWindow): DayWindow {
  const r = isRecord(raw) ? raw : {}
  const w = { playFrom: time(r.playFrom, d.playFrom), playUntil: time(r.playUntil, d.playUntil), bedtime: time(r.bedtime, d.bedtime) }
  return w.playFrom < w.playUntil && w.playUntil <= w.bedtime ? w : d
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/
/** At most the server's limit of ranges (valid_overrides: 10 ranges); malformed or backwards ranges are dropped. */
const MAX_OVERRIDES = 10

function sanitizeOverrides(raw: unknown): Holiday[] {
  if (!Array.isArray(raw)) return []
  const out: Holiday[] = []
  for (const o of raw) {
    if (!isRecord(o) || typeof o.from !== 'string' || typeof o.to !== 'string') continue
    if (!YMD_RE.test(o.from) || !YMD_RE.test(o.to) || o.to < o.from) continue
    out.push({ from: o.from, to: o.to, type: 'free' })
    if (out.length === MAX_OVERRIDES) break
  }
  return out
}

/** Is the family-local day "YYYY-MM-DD" inside one of the holiday ranges? (database: schedule_overridden) */
export function isHolidayDay(overrides: readonly Holiday[] | undefined, day: string): boolean {
  return (overrides ?? []).some((h) => h.from <= day && day <= h.to)
}

/** Accepts server or cached data; anything malformed falls back to the default (schedule off). */
export function sanitizeSchedule(raw: unknown): Schedule {
  if (!isRecord(raw)) return DEFAULT_SCHEDULE
  const days = Array.isArray(raw.schoolDays) ? raw.schoolDays : DEFAULT_SCHEDULE.schoolDays
  const schoolDays = [...new Set(days.map((d) => clampInt(d, 0, 8, 0)))].filter((d) => d >= 1 && d <= 7).sort()
  const overrides = sanitizeOverrides(raw.overrides)
  return {
    v: 1,
    enabled: raw.enabled === true,
    schoolDays,
    school: sanitizeWindow(raw.school, DEFAULT_SCHEDULE.school),
    free: sanitizeWindow(raw.free, DEFAULT_SCHEDULE.free),
    wake: time(raw.wake, DEFAULT_SCHEDULE.wake),
    ...(overrides.length > 0 ? { overrides } : {}),
  }
}

export function isTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz === '') return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export interface LocalParts {
  readonly year: number
  readonly month: number
  readonly day: number
  readonly hour: number
  readonly minute: number
  /** ISO weekday, Monday = 1. */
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
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    formatters.set(tz, f)
  }
  return f
}

/** Wall-clock parts of `at` in `tz`. */
export function localParts(at: Date, tz: string): LocalParts {
  const parts: Record<string, number> = {}
  for (const p of formatter(tz).formatToParts(at)) if (p.type !== 'literal') parts[p.type] = Number(p.value)
  const year = parts.year ?? 1970
  const month = parts.month ?? 1
  const day = parts.day ?? 1
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return { year, month, day, hour: (parts.hour ?? 0) % 24, minute: parts.minute ?? 0, isoDow: dow === 0 ? 7 : dow }
}

/** Offset of `tz` from UTC at `at`, in ms (local wall clock minus UTC). */
function offsetMs(at: Date, tz: string): number {
  const p = localParts(at, tz)
  const seconds = at.getUTCSeconds()
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, seconds) - (at.getTime() - at.getUTCMilliseconds())
}

/** The absolute instant of local date y-m-d at hh:mm in `tz` (DST gaps resolve forward). */
export function zonedInstant(tz: string, y: number, m: number, d: number, hhmm: HHMM): Date {
  const [h, mi] = hhmm.split(':').map(Number) as [number, number]
  const wall = Date.UTC(y, m - 1, d, h, mi)
  let guess = wall - offsetMs(new Date(wall), tz)
  guess = wall - offsetMs(new Date(guess), tz)
  return new Date(guess)
}

/** y-m-d shifted by n days (calendar maths, no time zone). */
function shiftDay(p: Pick<LocalParts, 'year' | 'month' | 'day'>, n: number): { year: number; month: number; day: number; isoDow: number } {
  const t = new Date(Date.UTC(p.year, p.month - 1, p.day + n))
  const dow = t.getUTCDay()
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate(), isoDow: dow === 0 ? 7 : dow }
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** The family-local calendar day, "YYYY-MM-DD". */
export function familyDay(at: Date, tz: string): string {
  const p = localParts(at, tz)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

/**
 * The window for a weekday. With `day` ("YYYY-MM-DD") a holiday counts as a non-school day, so it
 * uses the free window, exactly like the database's play_state.
 */
export function windowFor(schedule: Schedule, isoDow: number, day?: string): DayWindow {
  const school = schedule.schoolDays.includes(isoDow) && !(day !== undefined && isHolidayDay(schedule.overrides, day))
  return school ? schedule.school : schedule.free
}

const ymd = (p: Pick<LocalParts, 'year' | 'month' | 'day'>): string => `${p.year}-${pad(p.month)}-${pad(p.day)}`

const state = (block: PlayBlock, until: Date | string | null): PlayState => ({
  canPlay: block === 'ok',
  canPractice: block !== 'bedtime',
  block,
  until: until === null ? null : typeof until === 'string' ? new Date(until).toISOString() : until.toISOString(),
})

function scheduleBlock(s: Schedule, now: Date, tz: string): PlayState | null {
  if (!s.enabled) return null
  const p = localParts(now, tz)
  const clock = `${pad(p.hour)}:${pad(p.minute)}`
  const today = windowFor(s, p.isoDow, ymd(p))
  if (clock < s.wake) return state('bedtime', zonedInstant(tz, p.year, p.month, p.day, s.wake))
  if (clock >= today.bedtime) {
    const t = shiftDay(p, 1)
    return state('bedtime', zonedInstant(tz, t.year, t.month, t.day, s.wake))
  }
  return null
}

function windowBlock(s: Schedule, now: Date, tz: string): PlayState | null {
  if (!s.enabled) return null
  const p = localParts(now, tz)
  const clock = `${pad(p.hour)}:${pad(p.minute)}`
  const today = windowFor(s, p.isoDow, ymd(p))
  if (clock < today.playFrom) return state('before_window', zonedInstant(tz, p.year, p.month, p.day, today.playFrom))
  if (clock >= today.playUntil) {
    const t = shiftDay(p, 1)
    // Tomorrow may be a holiday: then play reopens at the free window, not the school one.
    return state('after_window', zonedInstant(tz, t.year, t.month, t.day, windowFor(s, t.isoDow, ymd(t)).playFrom))
  }
  return null
}

/** Daily play cap: the seconds played on today's family day reached the cap. Lifts at the next local midnight. */
function capBlock(input: PlayStateInput, tz: string): PlayState | null {
  const capMinutes = input.playCapMinutes
  if (capMinutes === null || capMinutes === undefined) return null
  const p = localParts(input.now, tz)
  const played = input.playedDate === ymd(p) ? (input.playedSeconds ?? 0) : 0
  if (played < capMinutes * 60) return null
  const t = shiftDay(p, 1)
  return state('play_cap', zonedInstant(tz, t.year, t.month, t.day, '00:00'))
}

/** API 7.1, in order: bedtime, paused, before_window, after_window, play_cap, empty, ok. */
export function playState(input: PlayStateInput): PlayState {
  const { schedule, now, timeZone } = input
  const tz = isTimeZone(timeZone) ? timeZone : 'UTC'
  const bed = scheduleBlock(schedule, now, tz)
  if (bed) return bed
  const lockedUntil = input.lockedUntil ? new Date(input.lockedUntil) : null
  const pauseRunning = lockedUntil === null || Number.isNaN(lockedUntil.getTime()) ? true : lockedUntil.getTime() > now.getTime()
  if (input.locked && pauseRunning) return state('paused', lockedUntil && !Number.isNaN(lockedUntil.getTime()) ? lockedUntil : null)
  const win = windowBlock(schedule, now, tz)
  if (win) return win
  const cap = capBlock(input, tz)
  if (cap) return cap
  if (input.balanceSeconds <= 0) return state('empty', null)
  return state('ok', null)
}
