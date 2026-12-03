/**
 * Child-facing words (DESIGN 3.3–3.5) and small formatters. Short, warm, specific; no superlatives.
 * US English throughout ("practice" is both the noun and the verb). Written for a 6-year-old reader:
 * short words, one idea per sentence, no jargon ("cap", "request expiry").
 */
import type { Subject } from '../logic/types'
import type { KidPlayBlock, KidPlayState } from './playRules'
import type { RequestNote, RequestReason } from './state'

export const SUBJECT_NAMES: Readonly<Record<Subject | 'lesson', string>> = {
  math: 'Math',
  spelling: 'Words',
  reading: 'Reading',
  patterns: 'Logic',
  lesson: 'Lesson',
}

export const REASON_LABELS: Readonly<Record<RequestReason, string>> = {
  finish_video: 'To finish my video',
  finish_game: 'To finish my game',
  weekend: 'It’s the weekend',
  with_friend: 'I’m with a friend',
  something_else: 'Something else',
}

export const capitalize = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

/** "1 minute", "2 minutes". */
export const minutesText = (n: number): string => (n === 1 ? '1 minute' : `${n} minutes`)

/** Unit word only: "minute" or "minutes". */
export const minutesUnit = (n: number): string => (n === 1 ? 'minute' : 'minutes')

/** Whole minutes in the jar, rounded down (never shows minutes that aren't there). */
export const wholeMinutes = (seconds: number): number => Math.floor(Math.max(0, seconds) / 60)

/**
 * The jar chip countdown in minutes and seconds only ("61:55", "4:05", "0:42"), so the format never
 * changes shape when it crosses an hour (child critique 23).
 */
export function kidClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

let h23: boolean | null = null
function uses24h(): boolean {
  if (h23 === null) {
    try {
      const cycle = (new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions() as { hourCycle?: string }).hourCycle
      h23 = cycle === 'h23' || cycle === 'h24'
    } catch {
      h23 = false
    }
  }
  return h23
}

/** "4:30 pm" (lowercase, no leading zero) or "16:30" where the locale uses a 24-hour clock. */
export function clockTime(at: Date | string, timeZone: string): string {
  const date = typeof at === 'string' ? new Date(at) : at
  if (Number.isNaN(date.getTime())) return ''
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', hourCycle: uses24h() ? 'h23' : 'h12' }).formatToParts(date)
    const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? ''
    const hm = `${get('hour')}:${get('minute')}`
    return uses24h() ? hm.padStart(5, '0') : `${hm} ${get('dayPeriod').toLowerCase()}`
  } catch {
    return date.toISOString().slice(11, 16)
  }
}

/**
 * "in 5 minutes", "in 1 hour", "in 3 hours": for children who can't read a clock yet (K–1).
 * Under an hour counts minutes (at least 1); from an hour up rounds to whole hours.
 */
export function fromNow(at: Date | string, now: Date): string {
  const target = typeof at === 'string' ? Date.parse(at) : at.getTime()
  const mins = Math.max(1, Math.ceil((target - now.getTime()) / 60_000))
  if (mins < 60) return `in ${minutesText(mins)}`
  const hours = Math.max(1, Math.round(mins / 60))
  return hours === 1 ? 'in 1 hour' : `in ${hours} hours`
}

export interface BlockCopy {
  readonly title: string
  readonly line: string
  /** One short line for Home beside the jar. */
  readonly homeLine: string
}

export interface BlockContext {
  readonly parentName: string
  readonly timeZone: string
  /** Minutes one passed set adds ("Finish a practice set to add 10 minutes."). */
  readonly minutesPerSet: number
  /** K–1: say "in 3 hours" instead of a clock time. */
  readonly band1?: boolean
  readonly now?: Date
}

/** DESIGN 3.4 locked states, in US English and at a 6-year-old's reading level. */
export function blockCopy(state: KidPlayState, ctx: BlockContext): BlockCopy | null {
  if (state.block === 'ok') return null
  const clock = state.until ? clockTime(state.until, ctx.timeZone) : ''
  const soon = state.until && ctx.now ? fromNow(state.until, ctx.now) : ''
  const when = ctx.band1 && soon ? soon : clock ? `at ${clock}` : ''
  const who = capitalize(ctx.parentName)
  const copy: Record<Exclude<KidPlayBlock, 'ok'>, BlockCopy> = {
    empty: {
      title: 'Your jar is empty',
      line: `Finish a practice set to add ${minutesText(ctx.minutesPerSet)}.`,
      homeLine: 'Your jar is empty. Practice fills it.',
    },
    paused: {
      title: 'Play is paused',
      line: when ? `${who} paused play. It opens again ${when}. You can still practice.` : `${who} paused play for now. You can still practice.`,
      homeLine: when ? `Play is paused. It opens ${when}.` : 'Play is paused for now.',
    },
    before_window: {
      title: when ? `Play opens ${when}` : 'Play opens later',
      line: 'Practice now. Your minutes will be waiting.',
      homeLine: when ? `Play opens ${when}.` : 'Play opens later today.',
    },
    after_window: {
      title: 'Play is done for today',
      line: clock ? `Play opens again tomorrow at ${clock}.` : 'Play opens again tomorrow.',
      homeLine: 'Play is done for today.',
    },
    bedtime: {
      title: 'It’s bedtime',
      line: clock ? `Minute Jar opens again at ${clock}.` : 'Minute Jar opens again in the morning.',
      homeLine: 'It’s bedtime.',
    },
    // The daily play cap (API 14.6): the jar still holds minutes, they wait for tomorrow.
    play_cap: {
      title: 'That’s all the play for today',
      line: 'Your minutes stay in your jar for tomorrow. You can still practice.',
      homeLine: 'That’s all the play for today.',
    },
    // A play state this version of the app doesn't know: play stays shut (fail closed).
    closed: {
      title: 'Play is closed right now',
      line: when ? `Play opens again ${when}. You can still practice.` : 'Ask your grown-up about play. You can still practice.',
      homeLine: 'Play is closed right now.',
    },
  }
  return copy[state.block]
}

/**
 * The grown-up's note on an answer (API 14.5), as one short sentence after "{Name} says:". Reads well
 * after both "gave you 10 minutes" and "not this time".
 */
export const NOTE_TEXT: Readonly<Record<RequestNote, string>> = {
  do_a_set: 'Do a set first.',
  dinner: 'It’s time for dinner.',
  homework: 'Homework first.',
  bedtime_soon: 'It’s almost bedtime.',
}

/** "Mom says: Do a set first." */
export const noteLine = (parentName: string, note: RequestNote): string => `${capitalize(parentName)} says: ${NOTE_TEXT[note]}`

export const OFFLINE_BANNER = 'Offline. Minutes can only be added when you’re online.'
export const RELINK_NOTICE = 'This device needs to be linked again. Ask your grown-up for a new code.'
export const UNLINKED_NOTICE = 'This device was unlinked. Ask your grown-up for a new code.'
export const STOPPED_SET_NOTICE = 'Your last set stopped. Start again any time.'

/** "1 day in a row", "4 days in a row"; never a zero streak (child critique 18). */
export function streakText(days: number): string {
  if (days <= 0) return 'Start a streak today'
  return days === 1 ? '1 day in a row' : `${days} days in a row`
}

/** A wrong answer's headline. Long answers are quoted so a capital letter mid-sentence reads right (G3). */
export function wrongLine(answer: string, lesson: boolean): string {
  const shown = /\s/.test(answer.trim()) && answer.length > 14 ? `“${answer.replace(/[.!?]$/, '')}”` : answer
  return lesson ? `The answer is ${shown}.` : `Not this one. The answer is ${shown}.`
}
