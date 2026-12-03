/**
 * The child device's play state: the shared schedule clock (`logic/schedule`, the same rules as the
 * database's `play_state`) plus what only the server knows (API 14.6). Pure, so it can be tested.
 *
 * - Holidays (`schedule.overrides`) make a school day use the free window.
 * - The daily play cap (`play_cap`): the server says so in `kid_state.play_state`, and between pulls
 *   this device's own count of seconds played today is a floor (it never counts more than the server).
 *   It ranks after bedtime, pauses and play hours and before `empty`, like the server.
 * - A block value this build doesn't know fails closed (`closed`), never open.
 */
import { familyDay, localParts, playState, zonedInstant, type PlayBlock, type Schedule } from '../logic/schedule'
import type { Holiday, PlayedToday, ServerPlay } from './state'

export type KidPlayBlock = PlayBlock | 'play_cap' | 'closed'

export interface KidPlayState {
  readonly canPlay: boolean
  readonly canPractice: boolean
  readonly block: KidPlayBlock
  /** When play can next start (ISO), or null (indefinite pause, empty jar, ok, unknown). */
  readonly until: string | null
}

export interface KidPlayInput {
  readonly schedule: Schedule
  readonly holidays: readonly Holiday[]
  readonly locked: boolean
  readonly lockedUntil: string | null
  readonly balanceSeconds: number
  /** Server-corrected now. */
  readonly now: Date
  readonly timeZone: string
  readonly playCapMinutes: number | null
  readonly serverPlay: ServerPlay | null
  readonly played: PlayedToday | null
}

export const isHoliday = (holidays: readonly Holiday[], day: string): boolean => holidays.some((h) => h.from <= day && day <= h.to)

/** On a holiday, today's weekday is not a school day, so the free window applies (API 14.6). */
export function holidaySchedule(schedule: Schedule, holidays: readonly Holiday[], now: Date, timeZone: string): Schedule {
  if (holidays.length === 0 || !isHoliday(holidays, familyDay(now, timeZone))) return schedule
  const dow = localParts(now, timeZone).isoDow
  return { ...schedule, schoolDays: schedule.schoolDays.filter((d) => d !== dow) }
}

/** The next family-local midnight after `now` (when a daily play cap lifts). */
export function nextMidnight(now: Date, timeZone: string): string {
  const p = localParts(now, timeZone)
  const t = new Date(Date.UTC(p.year, p.month - 1, p.day + 1))
  return zonedInstant(timeZone, t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), '00:00').toISOString()
}

/** Seconds this device played on `day` (0 for any other day). */
export const playedOn = (played: PlayedToday | null, day: string): number => (played && played.date === day ? played.seconds : 0)

const closed = (block: 'play_cap' | 'closed', until: string | null): KidPlayState => ({ canPlay: false, canPractice: true, block, until })

/** The server's own block, while it still applies (same family day, `until` not passed). */
function serverBlock(input: KidPlayInput, today: string): KidPlayState | null {
  const s = input.serverPlay
  if (!s) return null
  const untilMs = s.until ? Date.parse(s.until) : Number.NaN
  if (!Number.isNaN(untilMs) && untilMs <= input.now.getTime()) return null
  if (s.block === 'play_cap') return s.day !== null && s.day !== today ? null : closed('play_cap', s.until ?? nextMidnight(input.now, input.timeZone))
  return closed('closed', s.until)
}

export function kidPlayState(input: KidPlayInput): KidPlayState {
  const { now, timeZone } = input
  const local = playState({
    schedule: holidaySchedule(input.schedule, input.holidays, now, timeZone),
    locked: input.locked,
    lockedUntil: input.lockedUntil,
    balanceSeconds: input.balanceSeconds,
    now,
    timeZone,
  })
  if (local.block !== 'ok' && local.block !== 'empty') return local
  const today = familyDay(now, timeZone)
  const server = serverBlock(input, today)
  if (server) return server
  const cap = input.playCapMinutes
  if (cap !== null && playedOn(input.played, today) >= cap * 60) return closed('play_cap', nextMidnight(now, timeZone))
  return local
}
