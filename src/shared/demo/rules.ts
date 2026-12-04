/**
 * Pure ports of the database rules (supabase/migrations/*.sql): validators behind the CHECK constraints,
 * play_state_at, streak_days_at and the rules-audit diff. Same inputs, same answers.
 */
import { addDays, dayStart, hhmmToSec, instantOf, isoDow, isoTs, localParts, type DateStr } from './time'
import type { ChildRecord, Json, JsonObject } from './types'

export const SUBJECTS = ['math', 'spelling', 'reading', 'patterns'] as const
export const QUEST_SUBJECTS = [...SUBJECTS, 'lesson'] as const
export const AVATARS = ['blue', 'purple', 'teal', 'green', 'gold', 'red'] as const
export const REQUEST_REASONS = ['finish_video', 'finish_game', 'weekend', 'with_friend', 'something_else'] as const
export const MAX_BALANCE_SECONDS = 86_400

export const DEFAULT_SETTINGS: JsonObject = { minutesPerQuest: 10, dailyMaxMinutes: 60, questionsPerQuest: 5, passMark: 4, difficulty: 1 }

export const DEFAULT_SCHEDULE: JsonObject = {
  v: 1,
  enabled: false,
  schoolDays: [1, 2, 3, 4, 5],
  school: { playFrom: '15:00', playUntil: '19:30', bedtime: '20:00' },
  free: { playFrom: '08:00', playUntil: '19:30', bedtime: '20:30' },
  wake: '07:00',
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const byteLength = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length
const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every((k) => keys.includes(k))
const distinct = (a: readonly unknown[]) => new Set(a.map((x) => JSON.stringify(x))).size === a.length

/** `setting_in_range`: a JSON number of at most 4 digits within lo..hi. */
function settingInRange(s: Record<string, unknown>, key: string, lo: number, hi: number): boolean {
  const v = s[key]
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 9999 && v >= lo && v <= hi
}

/** `valid_auto_answer`: exactly {mode: deny|give, upTo: 5|10|15, ifPassedToday: boolean}. */
export function validAutoAnswer(a: unknown): boolean {
  return isObject(a) && onlyKeys(a, ['mode', 'upTo', 'ifPassedToday'])
    && (a.mode === 'deny' || a.mode === 'give') && (a.upTo === 5 || a.upTo === 10 || a.upTo === 15)
    && typeof a.ifPassedToday === 'boolean'
}

export function validSettings(s: unknown): boolean {
  if (!isObject(s)) return false
  const ranges = settingInRange(s, 'minutesPerQuest', 1, 60) && settingInRange(s, 'dailyMaxMinutes', 5, 300)
    && settingInRange(s, 'questionsPerQuest', 3, 10) && settingInRange(s, 'passMark', 1, 10) && settingInRange(s, 'difficulty', 1, 3)
  if (!ranges) return false
  if ('subjects' in s) {
    const subjects = s.subjects
    if (!(Array.isArray(subjects) && subjects.length >= 1 && subjects.length <= 4
      && subjects.every((x) => typeof x === 'string' && (SUBJECTS as readonly string[]).includes(x)) && distinct(subjects))) return false
  }
  if ('autoAnswer' in s && !validAutoAnswer(s.autoAnswer)) return false
  if ('dailyPlayMaxMinutes' in s && !settingInRange(s, 'dailyPlayMaxMinutes', 15, 300)) return false
  if ('carryOverMaxMinutes' in s && !settingInRange(s, 'carryOverMaxMinutes', 0, 120)) return false
  return true
}

const HHMM = /^([01][0-9]|2[0-3]):[0-5][05]$/
const validHhmm = (t: unknown): t is string => typeof t === 'string' && HHMM.test(t)

function validDayWindow(w: unknown): boolean {
  if (!isObject(w) || !onlyKeys(w, ['playFrom', 'playUntil', 'bedtime'])) return false
  if (!validHhmm(w.playFrom) || !validHhmm(w.playUntil) || !validHhmm(w.bedtime)) return false
  const [from, until, bed] = [w.playFrom, w.playUntil, w.bedtime].map(hhmmToSec)
  return from < until && until <= bed && bed >= hhmmToSec('18:00') && bed <= hhmmToSec('23:30')
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const MS_PER_DAY_N = 86_400_000

/** `valid_overrides`: up to 10 {from, to, type:'free'} ranges of real YYYY-MM-DD dates, from <= to, at most 121 days. */
export function validOverrides(o: unknown): boolean {
  if (!Array.isArray(o) || o.length > 10) return false
  return o.every((e) => {
    if (!isObject(e) || !onlyKeys(e, ['from', 'to', 'type']) || e.type !== 'free') return false
    if (typeof e.from !== 'string' || typeof e.to !== 'string' || !ISO_DATE.test(e.from) || !ISO_DATE.test(e.to)) return false
    const [d1, d2] = [Date.parse(`${e.from}T00:00:00Z`), Date.parse(`${e.to}T00:00:00Z`)]
    if (Number.isNaN(d1) || Number.isNaN(d2)) return false
    if (new Date(d1).toISOString().slice(0, 10) !== e.from || new Date(d2).toISOString().slice(0, 10) !== e.to) return false
    return d1 >= Date.parse('2020-01-01T00:00:00Z') && d2 <= Date.parse('2100-12-31T00:00:00Z') && d2 >= d1 && (d2 - d1) / MS_PER_DAY_N <= 120
  })
}

/** `schedule_overridden(schedule, date)`: inside one of the holiday ranges (a free, non-school day). */
export function scheduleOverridden(schedule: JsonObject, date: DateStr): boolean {
  const o = schedule.overrides
  return Array.isArray(o) && o.some((e) => {
    const r = e as JsonObject
    return typeof r.from === 'string' && typeof r.to === 'string' && date >= r.from && date <= r.to
  })
}

export function validSchedule(s: unknown): boolean {
  if (!isObject(s) || byteLength(s) > 1200) return false
  if (!onlyKeys(s, ['v', 'enabled', 'schoolDays', 'school', 'free', 'wake', 'overrides'])) return false
  if ('overrides' in s && !validOverrides(s.overrides)) return false
  if (s.v !== 1 || typeof s.enabled !== 'boolean') return false
  const days = s.schoolDays
  if (!Array.isArray(days) || days.length > 7) return false
  if (!days.every((d) => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7) || !distinct(days)) return false
  if (!validDayWindow(s.school) || !validDayWindow(s.free) || !validHhmm(s.wake)) return false
  const wake = hhmmToSec(s.wake)
  return wake >= hhmmToSec('05:00') && wake <= hhmmToSec('09:30')
}

/** One or two words of letters (with ' and - inside), 2..30 characters, capitals kept, distinct ignoring case. */
export function validWordList(w: unknown): boolean {
  return Array.isArray(w) && w.length <= 30
    && w.every((e) => typeof e === 'string' && /^[A-Za-z][A-Za-z' -]{0,28}[A-Za-z]$/.test(e)
      && !/ [ '-]|[ '-] /.test(e) && e.split(' ').length <= 2)
    && distinct(w.map((e) => String(e).toLowerCase()))
}

export function validVideos(vs: unknown): boolean {
  if (!Array.isArray(vs) || vs.length > 60 || byteLength(vs) > 20000) return false
  return vs.every((v) => isObject(v) && typeof v.id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(v.id)
    && typeof v.title === 'string' && v.title.length >= 1 && v.title.length <= 100)
}

const NO_ANGLES = /[<>]/
export function validQuestDetail(d: unknown): boolean {
  if (!Array.isArray(d) || d.length > 20 || byteLength(d) > 8192) return false
  return d.every((e) => isObject(e) && onlyKeys(e, ['s', 'ok', 'q', 'a', 'c'])
    && typeof e.s === 'string' && /^[a-z0-9_.]{1,40}$/.test(e.s)
    && typeof e.ok === 'boolean'
    && typeof e.q === 'string' && e.q.length <= 140 && !NO_ANGLES.test(e.q)
    && typeof e.a === 'string' && e.a.length <= 80 && !NO_ANGLES.test(e.a)
    && typeof e.c === 'string' && e.c.length <= 80 && !NO_ANGLES.test(e.c))
}

function validQuestion(q: unknown): boolean {
  if (!isObject(q) || typeof q.prompt !== 'string' || q.prompt.length < 1 || q.prompt.length > 300) return false
  const choices = q.choices
  if (!Array.isArray(choices) || choices.length < 2 || choices.length > 4) return false
  if (!choices.every((c) => typeof c === 'string' && c.length >= 1 && c.length <= 80) || !distinct(choices)) return false
  return typeof q.answer === 'string' && choices.includes(q.answer)
}

export function validQuestions(qs: unknown): boolean {
  return Array.isArray(qs) && qs.length <= 20 && byteLength(qs) <= 30000 && qs.every(validQuestion)
}

export const validDisplayName = (n: unknown): n is string => typeof n === 'string' && n.length <= 60 && !NO_ANGLES.test(n)

// ---------------------------------------------------------------------------
// play_state_at
// ---------------------------------------------------------------------------

export type PlayBlock = 'ok' | 'bedtime' | 'paused' | 'before_window' | 'after_window' | 'play_cap' | 'empty'

export interface PlayStateJson {
  readonly can_play: boolean
  readonly can_practice: boolean
  readonly block: PlayBlock
  readonly until: string | null
}

interface DayWindow {
  readonly playFrom: string
  readonly playUntil: string
  readonly bedtime: string
}

function windowFor(schedule: JsonObject, date: DateStr): DayWindow {
  const days = Array.isArray(schedule.schoolDays) ? (schedule.schoolDays as Json[]) : []
  const key = days.includes(isoDow(date)) && !scheduleOverridden(schedule, date) ? 'school' : 'free'
  return schedule[key] as unknown as DayWindow
}

export type PlayStateChild = Pick<ChildRecord, 'schedule' | 'locked' | 'locked_until' | 'balance_seconds'>
  & Partial<Pick<ChildRecord, 'settings' | 'played_date' | 'played_seconds' | 'played_by_day' | 'locked_at'>>

/** Seconds played on a family-local day (the per-day counter, or the single-day counter of an older document). */
export function playedOn(child: PlayStateChild, date: DateStr): number {
  return child.played_by_day?.[date] ?? (child.played_date === date ? child.played_seconds ?? 0 : 0)
}

/** `play_state_at(child, at)` in the family zone `tz`. */
export function playStateAt(child: PlayStateChild, tz: string, at: number): PlayStateJson {
  const local = localParts(at, tz)
  const sched = child.schedule
  const enabled = sched.enabled === true
  let block: PlayBlock = 'ok'
  let until: number | null = null
  let win: DayWindow | null = null

  if (enabled) {
    const wake = hhmmToSec(String(sched.wake))
    win = windowFor(sched, local.date)
    if (local.sec >= hhmmToSec(win.bedtime) || local.sec < wake) {
      block = 'bedtime'
      until = instantOf(local.sec < wake ? local.date : addDays(local.date, 1), wake, tz)
    }
  }
  const lockedUntil = child.locked_until === null ? null : Date.parse(child.locked_until)
  // A pause counts only from the moment it was set (a pause set after `at` did not exist yet).
  const lockedAt = child.locked_at === null || child.locked_at === undefined ? null : Date.parse(child.locked_at)
  if (block === 'ok' && child.locked && (lockedUntil === null || lockedUntil > at) && (lockedAt === null || lockedAt <= at)) {
    block = 'paused'
    until = lockedUntil
  }
  if (block === 'ok' && enabled && win) {
    if (local.sec < hhmmToSec(win.playFrom)) {
      block = 'before_window'
      until = instantOf(local.date, hhmmToSec(win.playFrom), tz)
    } else if (local.sec >= hhmmToSec(win.playUntil)) {
      block = 'after_window'
      const tomorrow = addDays(local.date, 1)
      until = instantOf(tomorrow, hhmmToSec(windowFor(sched, tomorrow).playFrom), tz)
    }
  }
  // Daily play cap: seconds played on the family-local day of `at` reached settings.dailyPlayMaxMinutes.
  const cap = child.settings?.dailyPlayMaxMinutes
  if (block === 'ok' && typeof cap === 'number' && playedOn(child, local.date) >= cap * 60) {
    block = 'play_cap'
    until = dayStart(tz, addDays(local.date, 1))
  }
  if (block === 'ok' && child.balance_seconds === 0) {
    block = 'empty'
    until = null
  }
  return { can_play: block === 'ok', can_practice: block !== 'bedtime', block, until: isoTs(until) }
}

// ---------------------------------------------------------------------------
// streak_days_at
// ---------------------------------------------------------------------------

const STREAK_LOOKBACK_DAYS = 400

/**
 * Consecutive school days with a passed set ending at `day` or the day before. `passedDays` are the
 * family-local dates of passed sets; `schoolDays` the schedule's ISO weekdays (empty = every day).
 */
export function streakDaysAt(
  passedDays: ReadonlySet<DateStr>, schoolDays: readonly number[], day: DateStr, isHoliday: (d: DateStr) => boolean = () => false,
): number {
  let n = 0
  let d = day
  for (let i = 0; i <= STREAK_LOOKBACK_DAYS; i++) {
    if (passedDays.has(d)) {
      n += 1
    } else {
      const school = (schoolDays.length === 0 || schoolDays.includes(isoDow(d))) && !isHoliday(d)
      if (school && d !== day) break
    }
    d = addDays(d, -1)
  }
  return n
}

// ---------------------------------------------------------------------------
// children_audit: the rules diff
// ---------------------------------------------------------------------------

export interface RuleChange {
  readonly key: string
  readonly from: Json
  readonly to: Json
}

function flatten(j: Json | undefined, prefix = '', out = new Map<string, Json>()): Map<string, Json> {
  if (j !== null && typeof j === 'object' && !Array.isArray(j)) {
    for (const [k, v] of Object.entries(j)) {
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) flatten(v, `${prefix}${k}.`, out)
      else out.set(`${prefix}${k}`, v)
    }
  }
  return out
}

/** `jsonb_diff_flat`: every flattened key whose value differs (missing = null), sorted by key. */
export function diffFlat(oldJ: Json, newJ: Json): RuleChange[] {
  const o = flatten(oldJ)
  const n = flatten(newJ)
  const keys = [...new Set([...o.keys(), ...n.keys()])].sort()
  return keys
    .filter((k) => JSON.stringify(o.get(k) ?? null) !== JSON.stringify(n.get(k) ?? null))
    .map((k) => ({ key: k, from: o.get(k) ?? null, to: n.get(k) ?? null }))
}

const withSubjects = (s: JsonObject): JsonObject => ('subjects' in s ? s : { ...s, subjects: [...SUBJECTS] })

const RULES_PAYLOAD_LIMIT = 1200

/** The `rules` event payload for a settings/schedule save, or null when nothing changed. */
export function rulesChangePayload(oldSettings: JsonObject, newSettings: JsonObject, oldSchedule: JsonObject, newSchedule: JsonObject): JsonObject | null {
  const changes = [
    ...diffFlat(withSubjects(oldSettings), withSubjects(newSettings)),
    ...diffFlat({ schedule: oldSchedule }, { schedule: newSchedule }),
  ]
  if (changes.length === 0) return null
  for (let n = changes.length; ; n--) {
    const candidate: JsonObject = { changes: changes.slice(0, n) as unknown as Json[] }
    if (n < changes.length) candidate.truncated = true
    if (byteLength(candidate) <= RULES_PAYLOAD_LIMIT || n <= 1) return candidate
  }
}

/** `feature_list()`: what this server supports (docs/overhaul/BACKEND-TODO.md). Keep in step with the migration. */
const FAMILY2_FEATURES = [
  'auto_answer', 'jar_adjust', 'late_play', 'word_case', 'word_multiword', 'request_note', 'family_members', 'rename_device',
  'practice_duration', 'play_cap', 'carry_over', 'holidays', 'export_family', 'setup_event',
] as const

/** Round 2 flags; `push` is left out on purpose (the demo has no push service). */
export const ROUND2_FEATURES = [
  'detail_by_role', 'requests_limits', 'member_roles', 'one_open_quest', 'late_play_v2', 'jar_events',
] as const

export const SERVER_FEATURES = [...FAMILY2_FEATURES, ...ROUND2_FEATURES] as const
