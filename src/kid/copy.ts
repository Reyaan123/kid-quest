/** Child-facing words (DESIGN 3.3–3.5) and small formatters. Short, warm, specific; no superlatives. */
import type { PlayBlock, PlayState } from '../logic/schedule'
import type { Subject } from '../logic/types'
import type { RequestReason } from './state'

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

export const minutesText = (n: number): string => (n === 1 ? '1 minute' : `${n} minutes`)

/** Whole minutes in the jar, rounded down (never shows minutes that aren't there). */
export const wholeMinutes = (seconds: number): number => Math.floor(Math.max(0, seconds) / 60)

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

export interface BlockCopy {
  readonly title: string
  readonly line: string
  /** One short line for Home under the jar. */
  readonly homeLine: string
}

/** DESIGN 3.4 locked states. `minutesPerSet` fills "Finish a practice set to add 10 minutes." */
export function blockCopy(state: PlayState, parentName: string, timeZone: string, minutesPerSet: number): BlockCopy | null {
  const at = state.until ? clockTime(state.until, timeZone) : ''
  const who = capitalize(parentName)
  const copy: Record<Exclude<PlayBlock, 'ok'>, BlockCopy> = {
    empty: {
      title: 'Your jar is empty',
      line: `Finish a practice set to add ${minutesText(minutesPerSet)}.`,
      homeLine: 'Your jar is empty. Practice fills it.',
    },
    paused: {
      title: 'Play is paused',
      line: at ? `${who} paused play until ${at}. You can still practise.` : `${who} paused play for now. You can still practise.`,
      homeLine: at ? `Play is paused until ${at}` : 'Play is paused for now',
    },
    before_window: {
      title: at ? `Play opens at ${at}` : 'Play opens later',
      line: 'Practise now and your minutes will be waiting.',
      homeLine: at ? `Play opens at ${at}` : 'Play opens later today',
    },
    after_window: {
      title: 'Play is done for today',
      line: at ? `Play opens again tomorrow at ${at}.` : 'Play opens again tomorrow.',
      homeLine: 'Play is done for today',
    },
    bedtime: {
      title: 'It’s bedtime',
      line: at ? `Minute Jar opens again at ${at}.` : 'Minute Jar opens again in the morning.',
      homeLine: 'It’s bedtime',
    },
  }
  return state.block === 'ok' ? null : copy[state.block]
}

export const OFFLINE_BANNER = 'Offline. Minutes can only be added when you’re online.'
