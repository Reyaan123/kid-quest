/**
 * The child device's copy of `kid_state` (API 4.1), kept in the server's snake_case shape so the same
 * sanitizer reads fresh server data and the localStorage cache. Pure: no DOM, no storage.
 */
import { sanitizeLessons } from '../logic/lessonSanitize'
import { clampInt, cleanText, isRecord } from '../logic/sanitize'
import { isListWord } from '../logic/listWord'
import { familyDay, isTimeZone, sanitizeSchedule, type Schedule } from '../logic/schedule'
import { sanitizeSettings, sanitizeVideos } from '../logic/store'
import type { Lesson, Settings, Video } from '../logic/types'
import { asAvatar, type Avatar } from './model'

const MAX_SECONDS = 86_400
const MAX_PASS_DAYS = 30
const MAX_HOLIDAYS = 10
const MAX_FEATURES = 40
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

export const REQUEST_REASONS = ['finish_video', 'finish_game', 'weekend', 'with_friend', 'something_else'] as const
export type RequestReason = (typeof REQUEST_REASONS)[number]
export type RequestStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'cancelled'
const STATUSES: readonly RequestStatus[] = ['pending', 'approved', 'denied', 'expired', 'cancelled']
/** What a grown-up may add when answering (API 14.5). */
export const REQUEST_NOTES = ['do_a_set', 'dinner', 'homework', 'bedtime_soon'] as const
export type RequestNote = (typeof REQUEST_NOTES)[number]

export interface TimeRequest {
  readonly id: string
  readonly minutes: 5 | 10 | 15
  readonly reason: RequestReason
  readonly status: RequestStatus
  readonly grantedMinutes: number | null
  readonly createdAt: string
  readonly expiresAt: string
  readonly decidedAt: string | null
  /** The grown-up's "with intent" note on the answer (null until answered, or none given). */
  readonly note: RequestNote | null
  /**
   * Who answered (`answered_by_name`, round 2): a grown-up's display name, or null for an auto-answer
   * or an unanswered request. `undefined` when the server doesn't send the field (older server).
   */
  readonly answeredByName?: string | null
}

/** One jar change made by a grown-up or a rule (`kid_state.jar_events`, round 2 contract item 6). */
export type JarEventKind = 'gift' | 'undo' | 'take_back' | 'auto_answer' | 'answer'
export const JAR_EVENT_KINDS: readonly JarEventKind[] = ['gift', 'undo', 'take_back', 'auto_answer', 'answer']
export type JarEventReason = 'undo' | 'consequence' | 'mistake' | 'carry_over'
const JAR_EVENT_REASONS: readonly JarEventReason[] = ['undo', 'consequence', 'mistake', 'carry_over']

export interface JarEvent {
  readonly id: number
  readonly kind: JarEventKind
  /** Signed: + added to the jar, − taken out. */
  readonly minutes: number
  /** The grown-up's display name, or null when a rule acted. */
  readonly actorName: string | null
  readonly reason: JarEventReason | null
  readonly note: RequestNote | null
  readonly at: string
}

/** A grown-up's holiday range (`schedule.overrides`, API 14.6): those days use the free window. */
export interface Holiday {
  readonly from: string
  readonly to: string
}

/**
 * The server's `play_state` as it stood at `server_now` (API 7.1, 14.6). Only the blocks the device
 * cannot work out itself are kept: `play_cap` (needs the server's played seconds) and any value this
 * build does not know (`closed`: fails closed). The rest is recomputed locally from the schedule.
 */
export interface ServerPlay {
  readonly block: 'play_cap' | 'closed'
  readonly until: string | null
  /** The family-local day the server judged it on. */
  readonly day: string | null
}

/** Seconds this device has spent on a family-local day (a floor for the daily play cap between pulls). */
export interface PlayedToday {
  readonly date: string
  readonly seconds: number
}

export interface KidChild {
  readonly id: string
  readonly nickname: string
  readonly avatar: Avatar
  readonly settings: Settings
  readonly videos: readonly Video[]
  readonly balance_seconds: number
  /** Family-local day of `earned_seconds`. */
  readonly earned_date: string | null
  readonly earned_seconds: number
  readonly stars: number
  readonly quests_done: number
  readonly locked: boolean
  readonly locked_until: string | null
  readonly schedule: Schedule
  readonly word_list: readonly string[]
  /** `settings.dailyPlayMaxMinutes` (15..300), or null when the grown-up set no daily play cap. */
  readonly play_cap_minutes: number | null
  /** `schedule.overrides` holiday ranges. */
  readonly holidays: readonly Holiday[]
}

export interface KidSnapshot {
  readonly child: KidChild
  readonly lessons: readonly Lesson[]
  readonly timeZone: string
  readonly parentName: string
  readonly streakDays: number
  readonly pendingRequest: TimeRequest | null
  readonly lastRequest: TimeRequest | null
  readonly requestsToday: number
  /** server_now minus the device clock when it arrived. */
  readonly serverOffsetMs: number
  /** Family-local days on which this device saw a passed set (for the streak row). */
  readonly passDays: readonly string[]
  /** `kid_state.features` (API 14.1); empty for an older server. */
  readonly features: readonly string[]
  /** A server block the device can't compute itself, or null. */
  readonly serverPlay: ServerPlay | null
  /** The server's `play_state.block` as sent (any value), or null when it sent none. */
  readonly serverBlock: string | null
  /** This device's own count of seconds played (device memory, like passDays). */
  readonly played: PlayedToday | null
  /** Jar changes by grown-ups or rules, newest first (empty for an older server). */
  readonly jarEvents: readonly JarEvent[]
}

const iso = (raw: unknown): string | null => (typeof raw === 'string' && !Number.isNaN(Date.parse(raw)) ? raw : null)

export function sanitizeRequest(raw: unknown): TimeRequest | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || raw.id === '') return null
  const minutes = raw.minutes === 5 || raw.minutes === 10 || raw.minutes === 15 ? raw.minutes : null
  const reason = REQUEST_REASONS.find((r) => r === raw.reason)
  const status = STATUSES.find((s) => s === raw.status)
  const createdAt = iso(raw.created_at ?? raw.createdAt)
  const expiresAt = iso(raw.expires_at ?? raw.expiresAt)
  if (!minutes || !reason || !status || !createdAt || !expiresAt) return null
  const granted = raw.granted_minutes ?? raw.grantedMinutes
  return {
    id: raw.id.slice(0, 40),
    minutes,
    reason,
    status,
    grantedMinutes: typeof granted === 'number' ? clampInt(granted, 1, 60, 1) : null,
    createdAt,
    expiresAt,
    decidedAt: iso(raw.decided_at ?? raw.decidedAt),
    note: REQUEST_NOTES.find((n) => n === raw.note) ?? null,
    ...answeredBy(raw),
  }
}

/** `answered_by_name` (or the cached `answeredByName`): kept only when the server sent the field. */
function answeredBy(raw: Record<string, unknown>): { answeredByName?: string | null } {
  const value = 'answered_by_name' in raw ? raw.answered_by_name : 'answeredByName' in raw ? raw.answeredByName : undefined
  if (value === undefined) return {}
  const name = typeof value === 'string' ? cleanText(value, 60) : ''
  return { answeredByName: name || null }
}

const MAX_JAR_EVENTS = 20

/** `kid_state.jar_events` (or the cached copy): well-formed entries only, newest first, at most 20. */
export function sanitizeJarEvents(raw: unknown): JarEvent[] {
  if (!Array.isArray(raw)) return []
  const out: JarEvent[] = []
  for (const e of raw) {
    if (!isRecord(e)) continue
    const id = typeof e.id === 'number' && Number.isSafeInteger(e.id) && e.id > 0 ? e.id : null
    const kind = JAR_EVENT_KINDS.find((k) => k === e.kind)
    const at = iso(e.at)
    const minutes = typeof e.minutes === 'number' && Number.isFinite(e.minutes) ? Math.trunc(Math.max(-600, Math.min(600, e.minutes))) : null
    if (id === null || !kind || !at || minutes === null || minutes === 0) continue
    const actor = typeof e.actor_name === 'string' ? cleanText(e.actor_name, 60) : typeof e.actorName === 'string' ? cleanText(e.actorName, 60) : ''
    out.push({
      id,
      kind,
      minutes,
      actorName: actor || null,
      reason: JAR_EVENT_REASONS.find((r) => r === e.reason) ?? null,
      note: REQUEST_NOTES.find((n) => n === e.note) ?? null,
      at,
    })
  }
  return out.sort((a, b) => b.id - a.id).slice(0, MAX_JAR_EVENTS)
}

/** Snake-case form for the cache. */
function jarEventsJson(events: readonly JarEvent[]): Record<string, unknown>[] {
  return events.map((e) => ({ id: e.id, kind: e.kind, minutes: e.minutes, actor_name: e.actorName, reason: e.reason, note: e.note, at: e.at }))
}

/** Snake-case form for the cache (mirrors the server JSON). */
export function requestJson(r: TimeRequest | null): Record<string, unknown> | null {
  if (!r) return null
  return {
    id: r.id,
    minutes: r.minutes,
    reason: r.reason,
    status: r.status,
    granted_minutes: r.grantedMinutes,
    created_at: r.createdAt,
    expires_at: r.expiresAt,
    decided_at: r.decidedAt,
    note: r.note,
    ...(r.answeredByName === undefined ? {} : { answered_by_name: r.answeredByName }),
  }
}

/** The grown-up's word list as saved (capitals and two-word items kept, API 14.4), distinct ignoring case. */
function sanitizeWords(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const w of raw) {
    if (typeof w !== 'string' || !isListWord(w) || seen.has(w.toLowerCase())) continue
    seen.add(w.toLowerCase())
    out.push(w)
    if (out.length >= 30) break
  }
  return out
}

/** `settings.dailyPlayMaxMinutes`, or null when absent or out of range. */
function playCap(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 15 && raw <= 300 ? raw : null
}

/** `schedule.overrides` (server shape) or the cached list; only well-formed `free` ranges are kept. */
export function sanitizeHolidays(raw: unknown): Holiday[] {
  if (!Array.isArray(raw)) return []
  const out: Holiday[] = []
  for (const h of raw) {
    if (!isRecord(h) || (h.type !== undefined && h.type !== 'free')) continue
    const { from, to } = h
    if (typeof from !== 'string' || typeof to !== 'string' || !DAY_RE.test(from) || !DAY_RE.test(to) || from > to) continue
    out.push({ from, to })
    if (out.length >= MAX_HOLIDAYS) break
  }
  return out
}

const KNOWN_BLOCKS: readonly string[] = ['ok', 'paused', 'bedtime', 'before_window', 'after_window', 'empty']

/** Keep only what the device can't recompute: `play_cap`, or a block this build doesn't know (fails closed). */
export function sanitizeServerPlay(raw: unknown, day: string | null): ServerPlay | null {
  if (!isRecord(raw)) return null
  const block = raw.block
  if (typeof block === 'string' && KNOWN_BLOCKS.includes(block)) return null
  if (block === undefined || block === null) return null
  return { block: block === 'play_cap' ? 'play_cap' : 'closed', until: iso(raw.until), day: typeof raw.day === 'string' && DAY_RE.test(raw.day) ? raw.day : day }
}

const blockName = (raw: unknown): string | null => (typeof raw === 'string' && /^[a-z_]{1,30}$/.test(raw) ? raw : null)

function sanitizePlayed(raw: unknown): PlayedToday | null {
  if (!isRecord(raw) || typeof raw.date !== 'string' || !DAY_RE.test(raw.date)) return null
  return { date: raw.date, seconds: clampInt(raw.seconds, 0, MAX_SECONDS, 0) }
}

export function sanitizeChild(raw: unknown): KidChild | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || raw.id === '') return null
  const date = typeof raw.earned_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw.earned_date) ? raw.earned_date.slice(0, 10) : null
  return {
    id: raw.id,
    nickname: cleanText(raw.nickname, 20),
    avatar: asAvatar(raw.avatar),
    settings: sanitizeSettings(raw.settings),
    videos: sanitizeVideos(raw.videos ?? []),
    balance_seconds: clampInt(raw.balance_seconds, 0, MAX_SECONDS, 0),
    earned_date: date,
    earned_seconds: clampInt(raw.earned_seconds, 0, MAX_SECONDS, 0),
    stars: clampInt(raw.stars, 0, 1_000_000, 0),
    quests_done: clampInt(raw.quests_done, 0, 1_000_000, 0),
    locked: raw.locked === true,
    locked_until: iso(raw.locked_until),
    schedule: sanitizeSchedule(raw.schedule),
    word_list: sanitizeWords(raw.word_list),
    play_cap_minutes: playCap(raw.play_cap_minutes ?? (isRecord(raw.settings) ? raw.settings.dailyPlayMaxMinutes : undefined)),
    holidays: sanitizeHolidays(raw.holidays ?? (isRecord(raw.schedule) ? raw.schedule.overrides : undefined)),
  }
}

/**
 * Accepts server JSON (`kid_state`) or a cached snapshot. `receivedAt` (device ms) turns
 * `server_now` into a clock offset; a cached snapshot already carries its offset.
 */
export function sanitizeSnapshot(raw: unknown, receivedAt?: number): KidSnapshot | null {
  if (!isRecord(raw)) return null
  const child = sanitizeChild(raw.child)
  if (!child) return null
  const family = isRecord(raw.family) ? raw.family : {}
  const serverNow = iso(raw.server_now)
  const offset =
    serverNow && receivedAt !== undefined ? Date.parse(serverNow) - receivedAt : clampInt(raw.server_offset_ms, -86_400_000, 86_400_000, 0)
  const tz = family.timezone ?? raw.time_zone
  const name = cleanText(family.parent_name ?? raw.parent_name, 60)
  const timeZone = isTimeZone(tz) ? tz : 'UTC'
  const judgedOn = serverNow ? familyDay(new Date(serverNow), timeZone) : null
  return {
    child,
    lessons: sanitizeLessons(raw.lessons),
    timeZone,
    parentName: name || 'your grown-up',
    streakDays: clampInt(raw.streak_days, 0, 400, 0),
    pendingRequest: sanitizeRequest(raw.pending_request),
    lastRequest: sanitizeRequest(raw.last_request),
    requestsToday: clampInt(raw.requests_today, 0, 50, 0),
    serverOffsetMs: offset,
    passDays: (Array.isArray(raw.pass_days) ? raw.pass_days : []).filter((d): d is string => typeof d === 'string' && DAY_RE.test(d)).slice(-MAX_PASS_DAYS),
    features: (Array.isArray(raw.features) ? raw.features : []).filter((f): f is string => typeof f === 'string' && /^[a-z_]{1,40}$/.test(f)).slice(0, MAX_FEATURES),
    serverPlay: sanitizeServerPlay(raw.play_state, judgedOn),
    serverBlock: blockName(isRecord(raw.play_state) ? raw.play_state.block : raw.server_block),
    played: sanitizePlayed(raw.played),
    jarEvents: sanitizeJarEvents(raw.jar_events),
  }
}

/** What goes into localStorage (round-trips through sanitizeSnapshot). */
export function snapshotJson(s: KidSnapshot): Record<string, unknown> {
  return {
    child: s.child,
    lessons: s.lessons,
    family: { timezone: s.timeZone, parent_name: s.parentName },
    streak_days: s.streakDays,
    pending_request: requestJson(s.pendingRequest),
    last_request: requestJson(s.lastRequest),
    requests_today: s.requestsToday,
    server_offset_ms: s.serverOffsetMs,
    pass_days: s.passDays,
    features: s.features,
    play_state: s.serverPlay,
    server_block: s.serverBlock,
    played: s.played,
    jar_events: jarEventsJson(s.jarEvents),
  }
}
