/**
 * Activity sentences (DESIGN 14.8). The database stores data, never sentences; everything a parent
 * reads about an event is built here. Pure.
 */
import { clockRange, clockText, durationText, minutesWord, timeText } from './format'
import type { ActivityItem, RequestReason, RequestStatus, RuleChange } from './model'
import { SUBJECT_NAMES, BAND_NAMES } from './rules'

export const REASON_TEXT: Record<RequestReason, string> = {
  finish_video: 'To finish my video',
  finish_game: 'To finish my game',
  weekend: 'It’s the weekend',
  with_friend: 'I’m with a friend',
  something_else: 'Something else',
}

export interface Sentence {
  /** Main line. */
  readonly text: string
  /** Meta line under it, or ''. */
  readonly meta: string
  /** Tone for the row icon. */
  readonly tone: 'subject' | 'minutes' | 'plain'
}

export interface TextContext {
  readonly tz: string
  readonly h24: boolean
  /** The signed-in parent, so their own actions read "You ...". */
  readonly meId: string
}

const who = (item: ActivityItem, ctx: TextContext): string => (item.actorId && item.actorId !== ctx.meId ? 'Another grown-up' : 'You')

function practiceMeta(d: Extract<ActivityItem, { kind: 'practice' }>['data']): string {
  if (d.secondsAwarded > 0) return `+${Math.round(d.secondsAwarded / 60)} min`
  if (!d.passed) return 'Didn’t pass · no minutes'
  if (d.capped) return 'No minutes · daily cap reached'
  return 'No minutes added'
}

function practiceSentence(item: Extract<ActivityItem, { kind: 'practice' }>): Sentence {
  const d = item.data
  const score = `${d.correct} of ${d.total} right`
  const what = d.subject === 'lesson' ? `“${d.lessonTitle ?? 'a lesson'}”` : SUBJECT_NAMES[d.subject]
  return { text: `Finished ${what} · ${score}`, meta: practiceMeta(d), tone: 'subject' }
}

function playSentence(item: Extract<ActivityItem, { kind: 'play' }>, ctx: TextContext): Sentence {
  const d = item.data
  const text = d.type === 'game' ? `Played ${d.title}` : `Watched “${d.title}”`
  const duration = durationText(d.seconds)
  if (!item.endedAt) return { text, meta: `${duration} played`, tone: 'plain' }
  const start = timeText(item.at, ctx.tz, true)
  const end = timeText(item.endedAt, ctx.tz, true)
  const range = start === end ? timeText(item.at, ctx.tz, ctx.h24) : clockRange(start, end, ctx.h24)
  // Critique M13: the span includes pauses, so it never pretends to equal the minutes played.
  const spanMin = Math.round((new Date(item.endedAt).getTime() - new Date(item.at).getTime()) / 60_000)
  const played = Math.max(1, Math.round(d.seconds / 60))
  const gap = spanMin - played
  return { text, meta: gap >= 1 ? `${duration} played · ${range}, with breaks` : `${duration} played · ${range}`, tone: 'plain' }
}

function requestOutcome(status: RequestStatus | null, granted: number | null): string {
  switch (status) {
    case 'approved':
      return granted ? `You gave ${minutesWord(granted)}` : 'You gave time'
    case 'denied':
      return 'You said no'
    case 'expired':
      return 'No answer in time'
    case 'cancelled':
      return 'Cancelled'
    case 'pending':
      return 'Waiting for you'
    default:
      return ''
  }
}

function pauseSentence(item: Extract<ActivityItem, { kind: 'pause' }>, ctx: TextContext): string {
  const actor = who(item, ctx)
  if (!item.data.until) return `${actor} paused play until you turn it back on`
  return `${actor} paused play until ${timeText(item.data.until, ctx.tz, ctx.h24)}`
}

/** The sentence and meta for one event. */
export function activitySentence(item: ActivityItem, ctx: TextContext): Sentence {
  switch (item.kind) {
    case 'practice':
      return practiceSentence(item)
    case 'play':
      return playSentence(item, ctx)
    case 'bonus':
      return { text: `${who(item, ctx)} added ${minutesWord(item.data.minutes)}`, meta: '', tone: 'minutes' }
    case 'request': {
      const outcome = requestOutcome(item.data.status, item.data.grantedMinutes)
      return { text: `Asked for ${item.data.minutes} more minutes`, meta: [`“${REASON_TEXT[item.data.reason]}”`, outcome].filter(Boolean).join(' · '), tone: 'plain' }
    }
    case 'decision': {
      const actor = who(item, ctx)
      const text = item.data.approved ? `${actor} gave ${minutesWord(item.data.minutesGranted)}` : `${actor} said no`
      return { text, meta: `Asked for ${item.data.minutesRequested} min`, tone: item.data.approved ? 'minutes' : 'plain' }
    }
    case 'pause':
      return { text: pauseSentence(item, ctx), meta: '', tone: 'plain' }
    case 'resume':
      return { text: `${who(item, ctx)} resumed play`, meta: '', tone: 'plain' }
    case 'pause_ended':
      return { text: 'Pause ended', meta: '', tone: 'plain' }
    case 'rules': {
      const parts = item.data.changes.map((c) => changeText(c, ctx.h24))
      const meta = parts.join(' · ') + (item.data.truncated ? ' · and more' : '')
      return { text: `${who(item, ctx)} changed the rules`, meta, tone: 'plain' }
    }
    case 'words':
      return { text: `${who(item, ctx)} updated the word list`, meta: item.data.count === 1 ? '1 word' : `${item.data.count} words`, tone: 'plain' }
    case 'device_linked':
      return { text: `Linked ${item.data.label}`, meta: '', tone: 'plain' }
    case 'device_unlinked':
      return { text: `Unlinked ${item.data.label}`, meta: '', tone: 'plain' }
  }
}

const KEY_NAMES: Record<string, string> = {
  minutesPerQuest: 'Minutes per set',
  dailyMaxMinutes: 'Daily limit',
  questionsPerQuest: 'Questions per set',
  passMark: 'Pass mark',
  difficulty: 'Level',
  subjects: 'Subjects',
  'schedule.enabled': 'Play hours',
  'schedule.schoolDays': 'School days',
  'schedule.school.playFrom': 'School-day play starts',
  'schedule.school.playUntil': 'School-day play ends',
  'schedule.school.bedtime': 'Bedtime on school nights',
  'schedule.free.playFrom': 'Other-day play starts',
  'schedule.free.playUntil': 'Other-day play ends',
  'schedule.free.bedtime': 'Bedtime on other nights',
  'schedule.wake': 'Back on at',
}

const DAY_LETTERS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function valueText(key: string, v: unknown, h24: boolean): string {
  if (key === 'difficulty' && (v === 1 || v === 2 || v === 3)) return BAND_NAMES[v]
  if (key === 'subjects' && Array.isArray(v)) return v.length >= 4 ? 'all four' : v.map((s) => SUBJECT_NAMES[s as 'math'] ?? String(s)).join(', ')
  if (key === 'schedule.schoolDays' && Array.isArray(v)) return v.length === 0 ? 'none' : v.map((d) => DAY_LETTERS[Number(d)] ?? '').join(' ')
  if (key === 'schedule.enabled') return v === true ? 'on' : 'off'
  if (typeof v === 'string' && /^\d\d:\d\d$/.test(v)) return clockText(v, h24)
  if (typeof v === 'number' || typeof v === 'string') return String(v)
  return '—'
}

const UNITS: Record<string, string> = { minutesPerQuest: ' min', dailyMaxMinutes: ' min' }

/** "Daily limit 60 → 45 min", "Bedtime on school nights 8:00 pm → 7:45 pm". */
export function changeText(change: RuleChange, h24 = false): string {
  const name = KEY_NAMES[change.key] ?? change.key
  const unit = UNITS[change.key] ?? ''
  return `${name} ${valueText(change.key, change.from, h24)} → ${valueText(change.key, change.to, h24)}${unit}`
}

/** Requests history chip: [label, tone]. */
export function requestChip(status: RequestStatus, granted: number | null): { label: string; tone: 'success' | 'neutral' | 'minutes' } {
  switch (status) {
    case 'approved':
      return { label: `Gave ${granted ?? 0} min`, tone: 'success' }
    case 'denied':
      return { label: 'Said no', tone: 'neutral' }
    case 'expired':
      return { label: 'Ran out', tone: 'neutral' }
    case 'cancelled':
      return { label: 'Cancelled', tone: 'neutral' }
    case 'pending':
      return { label: 'Waiting', tone: 'minutes' }
  }
}

/** A request row already says how it was answered, so its decision row is folded into it (critique M10). */
export function foldDecisions(items: readonly ActivityItem[]): ActivityItem[] {
  const asked = new Set(items.flatMap((i) => (i.kind === 'request' ? [i.data.requestId] : [])))
  return items.filter((i) => !(i.kind === 'decision' && asked.has(i.data.requestId)))
}

/** Prompts as the child saw them: "80 − 61" with a real minus, not a hyphen (critique polish 5). */
export const promptText = (q: string): string => q.replace(/(\d)\s-\s(\d)/g, '$1 − $2')

/** Day summary: "3 sets · 36 min played · 1 request". */
export function daySummary(items: readonly ActivityItem[]): string {
  let sets = 0
  let played = 0
  let requests = 0
  for (const it of items) {
    if (it.kind === 'practice') sets++
    else if (it.kind === 'play') played += it.data.seconds
    else if (it.kind === 'request') requests++
  }
  const parts = [sets === 1 ? '1 set' : `${sets} sets`, `${durationText(played)} played`]
  if (requests > 0) parts.push(requests === 1 ? '1 request' : `${requests} requests`)
  return parts.join(' · ')
}
