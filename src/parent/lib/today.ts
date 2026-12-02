/** Words for the Today panel and request cards (DESIGN 3.2, 13.20, 13.21). Pure. */
import { agoText, clockText, durationText, isoWeekday, localDay, minutesOf, percentText, timeText } from './format'
import type { ChildToday, Schedule } from './model'
import { SUBJECT_NAMES } from './rules'

export interface Clock {
  readonly tz: string
  readonly h24: boolean
  readonly now: Date
}

export type StatusTone = 'online' | 'practising' | 'offline'

/** P3.3 status line. */
export function statusText(c: ChildToday, clock: Clock): { text: string; tone: StatusTone } {
  switch (c.status) {
    case 'playing':
      return { text: c.statusDetail.title ? `Playing · ${c.statusDetail.title}` : 'Playing', tone: 'online' }
    case 'practising': {
      const s = c.statusDetail.subject
      return { text: s && s !== 'lesson' ? `Practising ${SUBJECT_NAMES[s]}` : s === 'lesson' ? 'Doing a teacher lesson' : 'Practising', tone: 'practising' }
    }
    case 'online':
      return { text: 'Online, not playing', tone: 'online' }
    case 'offline': {
      const ago = agoText(c.lastSeen, clock.now, clock.tz)
      return { text: ago ? `Last seen ${ago}` : 'Offline', tone: 'offline' }
    }
    case 'no_device':
      return { text: 'No device linked', tone: 'offline' }
  }
}

/** The day window that applies today in the family zone. */
export function todayWindow(s: Schedule, clock: Clock): Schedule['school'] {
  const wd = isoWeekday(localDay(clock.now, clock.tz))
  return s.schoolDays.includes(wd) ? s.school : s.free
}

/** Paused chip text, or null when not paused. */
export function pausedText(c: ChildToday, clock: Clock): string | null {
  if (c.playState.block !== 'paused') return null
  return c.playState.until ? `Paused until ${timeText(c.playState.until, clock.tz, clock.h24)}` : 'Paused'
}

/** Right side of the jar row: up to two short lines ("Play until 7:30 pm", "Bedtime 8:00 pm"). */
export function scheduleLines(c: ChildToday, clock: Clock): string[] {
  const s = c.schedule
  if (!s.enabled) return ['No play hours set']
  const w = todayWindow(s, clock)
  const bed = `Bedtime ${clockText(w.bedtime, clock.h24)}`
  switch (c.playState.block) {
    case 'bedtime':
      return [`Bedtime until ${clockText(s.wake, clock.h24)}`]
    case 'before_window':
      return [`Play opens ${clockText(w.playFrom, clock.h24)}`, bed]
    case 'after_window':
      return ['Play is done for today', bed]
    default:
      return [`Play until ${clockText(w.playUntil, clock.h24)}`, bed]
  }
}

/** "24 min" (jar readout); under a minute "0:42". */
export function jarText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  if (s > 0 && s < 60) return `0:${String(s).padStart(2, '0')}`
  return `${Math.floor(s / 60)} min`
}

/** Earned stat value "40 / 60 min". */
export const earnedText = (c: ChildToday): string => `${Math.floor(c.earnedTodaySeconds / 60)} / ${c.rules.dailyMaxMinutes} min`

/** Practice stat: "3 sets" and its sub "87% right", or null values when there was no practice. */
export function practiceStat(c: ChildToday): { value: string | null; sub: string } {
  if (c.setsToday === 0) return { value: null, sub: 'No sets yet' }
  const pct = percentText(c.correctToday, c.totalToday)
  return { value: c.setsToday === 1 ? '1 set' : `${c.setsToday} sets`, sub: pct ? `${pct} right` : '' }
}

/** Played stat: "36 min" (a real 0 is shown as "0 min": nothing was played). */
export function playedStat(c: ChildToday): { value: string | null; sub: string } {
  return { value: c.playedTodaySeconds > 0 ? durationText(c.playedTodaySeconds) : '0 min', sub: '' }
}

/** P4.2 context line: "Played 45 min today · Earned 60 of 60 · 3 sets". */
export function requestContext(c: ChildToday): string {
  const sets = c.setsToday === 1 ? '1 set' : `${c.setsToday} sets`
  return `Played ${minutesOf(c.playedTodaySeconds)} min today · Earned ${Math.floor(c.earnedTodaySeconds / 60)} of ${c.rules.dailyMaxMinutes} · ${sets}`
}

/** Milliseconds until a request expires (negative when past). */
export const msLeft = (expiresAt: string, now: Date): number => new Date(expiresAt).getTime() - now.getTime()

/** A pause is in force (even when bedtime currently outranks it in play state). */
export function isPaused(c: ChildToday, now: Date): boolean {
  if (c.playState.block === 'paused') return true
  return c.locked && (c.lockedUntil === null || new Date(c.lockedUntil).getTime() > now.getTime())
}
