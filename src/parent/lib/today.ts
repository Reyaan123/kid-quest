/** Words for the Today panel and request cards (DESIGN 3.2, 13.20, 13.21). Pure. */
import { agoText, clockText, durationText, isoWeekday, localDay, minutesOf, percentText, timeText } from './format'
import type { ChildToday, PlayState, Schedule } from './model'
import { SUBJECT_NAMES, bedtimeOnly } from './rules'

export interface Clock {
  readonly tz: string
  readonly h24: boolean
  readonly now: Date
}

export type StatusTone = 'online' | 'practising' | 'offline'

/**
 * "8:12:40 pm" reads as "8:13 pm": a block ends at the start of the next minute, and the child
 * app rounds the same way, so both apps name the same minute (critique round 1, minor 3).
 */
export function untilText(iso: string, clock: Clock): string {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  return timeText(new Date(Math.ceil(t / 60_000) * 60_000), clock.tz, clock.h24)
}

/** What a block means right now, in a few words ("Paused until 8:15 pm"), or null when play is open. */
export function blockText(state: PlayState, schedule: Schedule, clock: Clock): string | null {
  switch (state.block) {
    case 'ok':
      return null
    case 'paused':
      return state.until ? `Paused until ${untilText(state.until, clock)}` : 'Paused'
    case 'bedtime':
      return `Bedtime until ${clockText(schedule.wake, clock.h24)}`
    case 'before_window':
      return state.until ? `Play opens ${untilText(state.until, clock)}` : 'Play hasn’t opened yet'
    case 'after_window':
      return 'Play is done for today'
    case 'play_cap':
      return 'Daily play limit reached'
    case 'empty':
      return 'Jar is empty'
  }
}

/**
 * P3.3 status line. The server's "playing" lags up to 90 s and doesn't know about blocks, so it
 * never wins over play state: a paused child is never shown as "Playing" (critique M1).
 */
export function statusText(c: ChildToday, clock: Clock): { text: string; tone: StatusTone } {
  const blocked = c.playState.block !== 'ok' && c.playState.block !== 'empty'
  switch (c.status) {
    case 'playing': {
      const title = c.statusDetail.title
      if (c.playState.block === 'paused') return { text: title ? `Paused · was on ${title}` : 'Paused', tone: 'offline' }
      if (blocked || c.playState.block === 'empty') return { text: title ? `Stopped · was on ${title}` : 'Stopped playing', tone: 'offline' }
      return { text: title ? `Playing · ${title}` : 'Playing', tone: 'online' }
    }
    case 'practising': {
      if (c.playState.block === 'bedtime') return { text: 'Bedtime', tone: 'offline' }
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

/** Paused text, or null when not paused. */
export function pausedText(c: ChildToday, clock: Clock): string | null {
  if (c.playState.block !== 'paused') return null
  return blockText(c.playState, c.schedule, clock)
}

/** Trailing side of the jar row: up to two short lines ("Play until 7:30 pm", "Bedtime 8:00 pm"). */
export function scheduleLines(c: ChildToday, clock: Clock): string[] {
  const s = c.schedule
  const block = blockText(c.playState, s, clock)
  if (!s.enabled) return [block && c.playState.block !== 'empty' ? block : 'Any time, no schedule']
  const w = todayWindow(s, clock)
  const bed = `Bedtime ${clockText(w.bedtime, clock.h24)}`
  switch (c.playState.block) {
    case 'bedtime':
      return [block ?? 'Bedtime']
    case 'paused':
    case 'before_window':
    case 'after_window':
    case 'play_cap':
      return [block ?? '', bed]
    default:
      return bedtimeOnly(s) ? [bed] : [`Play until ${clockText(w.playUntil, clock.h24)}`, bed]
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

export interface MissedSummary {
  readonly count: number
  readonly text: string
}

/**
 * "While you were away" (critique B2): requests that ran out unanswered since the parent last
 * looked. One sentence per child: "Maya asked twice. Both ran out."
 */
export function missedText(missed: readonly { nickname: string }[]): MissedSummary | null {
  if (missed.length === 0) return null
  const byChild = new Map<string, number>()
  for (const m of missed) byChild.set(m.nickname, (byChild.get(m.nickname) ?? 0) + 1)
  const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)
  const parts = [...byChild.entries()].map(([name, n]) => `${name} asked ${times(n)} and ${n === 1 ? 'it' : n === 2 ? 'both' : 'all'} ran out.`)
  return { count: missed.length, text: parts.join(' ') }
}
