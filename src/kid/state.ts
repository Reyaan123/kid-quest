/**
 * The child device's copy of `kid_state` (API 4.1), kept in the server's snake_case shape so the same
 * sanitizer reads fresh server data and the localStorage cache. Pure: no DOM, no storage.
 */
import { sanitizeLessons } from '../logic/lessonSanitize'
import { clampInt, cleanText, isRecord } from '../logic/sanitize'
import { isTimeZone, sanitizeSchedule, type Schedule } from '../logic/schedule'
import { sanitizeSettings, sanitizeVideos } from '../logic/store'
import type { Lesson, Settings, Video } from '../logic/types'
import { asAvatar, type Avatar } from './model'

const MAX_SECONDS = 86_400
const MAX_PASS_DAYS = 30
const WORD_RE = /^[a-z][a-z'-]{1,19}$/

export const REQUEST_REASONS = ['finish_video', 'finish_game', 'weekend', 'with_friend', 'something_else'] as const
export type RequestReason = (typeof REQUEST_REASONS)[number]
export type RequestStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'cancelled'
const STATUSES: readonly RequestStatus[] = ['pending', 'approved', 'denied', 'expired', 'cancelled']

export interface TimeRequest {
  readonly id: string
  readonly minutes: 5 | 10 | 15
  readonly reason: RequestReason
  readonly status: RequestStatus
  readonly grantedMinutes: number | null
  readonly createdAt: string
  readonly expiresAt: string
  readonly decidedAt: string | null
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
  }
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
  }
}

function sanitizeWords(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((w): w is string => typeof w === 'string' && WORD_RE.test(w)))].slice(0, 30)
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
  return {
    child,
    lessons: sanitizeLessons(raw.lessons),
    timeZone: isTimeZone(tz) ? tz : 'UTC',
    parentName: name || 'your grown-up',
    streakDays: clampInt(raw.streak_days, 0, 400, 0),
    pendingRequest: sanitizeRequest(raw.pending_request),
    lastRequest: sanitizeRequest(raw.last_request),
    requestsToday: clampInt(raw.requests_today, 0, 50, 0),
    serverOffsetMs: offset,
    passDays: (Array.isArray(raw.pass_days) ? raw.pass_days : []).filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-MAX_PASS_DAYS),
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
  }
}
