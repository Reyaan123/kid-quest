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
 * "8:12:40 pm" reads as "8:12 pm": one rounding rule (cut to the minute, as the server and the
 * child app do) so the card, the activity row and the child name the same minute (critique M16).
 */
export function untilText(iso: string, clock: Clock): string {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  return timeText(new Date(Math.floor(t / 60_000) * 60_000), clock.tz, clock.h24)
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
  // Visual finding 11: while paused, the subtitle says so (gray), never "Online" with a green dot.
  if (c.playState.block === 'paused' && (c.status === 'online' || (c.status === 'playing' && !c.statusDetail.title))) {
    return { text: blockText(c.playState, c.schedule, clock) ?? 'Paused', tone: 'offline' }
  }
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
      return { text: s && s !== 'lesson' ? `Practicing ${SUBJECT_NAMES[s]}` : s === 'lesson' ? 'Doing a teacher lesson' : 'Practicing', tone: 'practising' }
    }
    case 'online':
      return { text: blocked ? 'Online · play is closed' : 'Online, not playing', tone: 'online' }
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
  const sets = c.setsToday === 1 ? '1 set' : `${c.setsToday} sets`
  const given = minutesOf(c.givenTodaySeconds)
  // Critique M12: what grown-ups already gave today sits next to what was earned.
  const parts = [`Played ${minutesOf(c.playedTodaySeconds)} min today`, `Earned ${Math.floor(c.earnedTodaySeconds / 60)} of ${c.rules.dailyMaxMinutes}`, sets]
  if (given > 0) parts.push(`Given ${given} min`)
  return parts.join(' · ')
}

/**
 * The status line while this phone is offline (visual finding 14): live presence can't be known,
 * so it says when the child was last seen, in gray.
 */
export function offlineStatusText(c: ChildToday, clock: Clock): { text: string; tone: StatusTone } {
  if (c.status === 'no_device') return { text: 'No device linked', tone: 'offline' }
  if (!c.lastSeen) return { text: 'Not seen yet', tone: 'offline' }
  const day = localDay(new Date(c.lastSeen), clock.tz)
  const at = timeText(c.lastSeen, clock.tz, clock.h24)
  return { text: day === localDay(clock.now, clock.tz) ? `Last seen ${at}` : `Last seen ${agoText(c.lastSeen, clock.now, clock.tz)}`, tone: 'offline' }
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

export interface AwayRequest {
  readonly nickname: string
  readonly status: string
  readonly grantedMinutes: number | null
  readonly answeredByName: string | null
}

export interface AwaySummary {
  readonly count: number
  readonly title: string
  readonly text: string
}

const timesWord = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

/**
 * "While you were away" (critique B1, H7): what happened to each child's requests that the signed-in
 * grown-up didn't answer: "Maya asked twice: the jar rule gave 10 min, 1 expired." Requests this
 * grown-up answered (named `meName`), pending and cancelled ones are left out. Pure.
 */
export function awaySummary(reqs: readonly AwayRequest[], meName: string): AwaySummary | null {
  const mine = (r: AwayRequest) => r.answeredByName !== null && meName !== '' && r.answeredByName === meName
  const shown = reqs.filter((r) => (r.status === 'approved' || r.status === 'denied' || r.status === 'expired') && !mine(r))
  if (shown.length === 0) return null
  const only = shown.length === 1 ? shown[0] : undefined
  // Critique 28: one expired request gets its own plain title, not "1 request ... it ran out".
  if (only?.status === 'expired') return { count: 1, title: `${only.nickname}’s request expired`, text: 'No one answered within 10 minutes.' }
  const byChild = new Map<string, AwayRequest[]>()
  for (const r of shown) byChild.set(r.nickname, [...(byChild.get(r.nickname) ?? []), r])
  const sentences = [...byChild.entries()].map(([name, list]) => {
    const parts: string[] = []
    const autoGave = list.filter((r) => r.status === 'approved' && r.answeredByName === null)
    const autoNo = list.filter((r) => r.status === 'denied' && r.answeredByName === null).length
    if (autoGave.length) parts.push(`the jar rule gave ${autoGave.reduce((n, r) => n + (r.grantedMinutes ?? 0), 0)} min`)
    if (autoNo) parts.push(autoNo === 1 ? 'the jar rule said no' : `the jar rule said no ${timesWord(autoNo)}`)
    const people = new Map<string, { gave: number; no: number }>()
    for (const r of list) {
      if (r.answeredByName === null || r.status === 'expired') continue
      const p = people.get(r.answeredByName) ?? { gave: 0, no: 0 }
      people.set(r.answeredByName, r.status === 'approved' ? { ...p, gave: p.gave + (r.grantedMinutes ?? 0) } : { ...p, no: p.no + 1 })
    }
    for (const [who, p] of people) {
      if (p.gave) parts.push(`${who} gave ${p.gave} min`)
      if (p.no) parts.push(`${who} said no${p.no > 1 ? ` ${timesWord(p.no)}` : ''}`)
    }
    const ran = list.filter((r) => r.status === 'expired').length
    if (ran) parts.push(list.length === 1 ? 'it expired' : `${ran} expired`)
    return `${name} asked ${timesWord(list.length)}: ${parts.join(', ')}.`
  })
  return { count: shown.length, title: shown.length === 1 ? '1 request while you were away' : `${shown.length} requests while you were away`, text: sentences.join(' ') }
}
