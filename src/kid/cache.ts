/** localStorage cache + outbox for the paired device. Pure: storage is injected. */
import { clampInt, cleanText, isRecord } from '../logic/sanitize'
import type { StorageLike } from '../logic/store'
import { sanitizeSnapshot, snapshotJson, type KidSnapshot } from './state'

export { sanitizeChild } from './state'

export const CACHE_KEY = 'kidquest.kid.cache.v1'
export const QUEUE_KEY = 'kidquest.kid.queue.v1'
const MAX_QUEUE = 50
const MAX_SECONDS = 86_400
const MAX_DETAIL = 20

/** One answered question, as sent with award_quest (API 8.5). */
export interface QuestDetail {
  readonly s: string
  readonly ok: boolean
  readonly q: string
  readonly a: string
  readonly c: string
}

export interface QueuedQuest {
  /** The server's quest token; replaying `award_quest` with it is idempotent. */
  readonly id: string
  readonly subject: string
  readonly correct: number
  readonly total: number
  readonly lesson: string | null
  readonly detail: readonly QuestDetail[] | null
  /** Family-local day the set was finished (for today's streak dot before it syncs). Older saves: absent. */
  readonly day?: string
}

export type SpendKind = 'video' | 'game'

/** Spent seconds that belong to one video or game (kind/ref sent with spend_time). */
export interface SpendSegment {
  readonly kind: SpendKind | null
  readonly ref: string | null
  readonly seconds: number
  /**
   * Server-clock instant (ISO) the last of these seconds was played, sent as `p_at` so the server judges
   * the batch at the moment it was really played (API 14.3). Null for segments saved by older builds.
   */
  readonly endedAt: string | null
}

/** Seconds played more than this apart start a new segment, so a batch never spans a pause or a block. */
export const SEGMENT_GAP_MS = 5_000

/** Work that must survive a reload: finished quests and spent-but-unsent seconds. */
export interface Outbox {
  readonly quests: readonly QueuedQuest[]
  /** Seconds spent but not yet put into a batch, oldest first. */
  readonly pending: readonly SpendSegment[]
  /** A chunk already sent (or being sent) under this batch id; retried with the same id so the server can dedupe. */
  readonly inflight: {
    readonly batch: string
    readonly seconds: number
    readonly kind: SpendKind | null
    readonly ref: string | null
    readonly endedAt: string | null
  } | null
  /** The child this outbox belongs to; a mismatch means it is stale and must be discarded. */
  readonly childId: string | null
}

export const EMPTY_OUTBOX: Outbox = { quests: [], pending: [], inflight: null, childId: null }

export const pendingSeconds = (outbox: Outbox): number => outbox.pending.reduce((sum, s) => sum + s.seconds, 0)

/** Everything the child has spent that the server hasn't confirmed yet. */
export function unsentSpend(outbox: Outbox): number {
  return pendingSeconds(outbox) + (outbox.inflight?.seconds ?? 0)
}

/** The cached state, or null when missing, corrupt, or belonging to a different child. */
export function readCache(storage: StorageLike, childId?: string): KidSnapshot | null {
  try {
    const text = storage.getItem(CACHE_KEY)
    const state = text ? sanitizeSnapshot(JSON.parse(text)) : null
    return state && (childId === undefined || state.child.id === childId) ? state : null
  } catch {
    return null
  }
}

export function writeCache(storage: StorageLike, state: KidSnapshot): boolean {
  try {
    storage.setItem(CACHE_KEY, JSON.stringify(snapshotJson(state)))
    return true
  } catch {
    return false
  }
}

const NO_ANGLES = /[<>]/g

/** Make a detail list fit the server's check (API 8.5): five keys, lengths, no angle brackets. */
export function cleanDetail(raw: readonly QuestDetail[]): QuestDetail[] {
  const fit = (v: unknown, max: number): string => {
    const text = cleanText(v, 400).replace(NO_ANGLES, '')
    return text.length > max ? `${text.slice(0, max - 1)}…` : text
  }
  return raw.slice(0, MAX_DETAIL).map((d) => ({
    s: typeof d.s === 'string' && /^[a-z0-9_.]{1,40}$/.test(d.s) ? d.s : 'lesson',
    ok: d.ok === true,
    q: fit(d.q, 140) || 'Question',
    a: fit(d.a, 80) || '—',
    c: fit(d.c, 80) || '—',
  }))
}

function sanitizeDetail(raw: unknown): QuestDetail[] | null {
  if (!Array.isArray(raw)) return null
  return cleanDetail(raw.filter(isRecord) as unknown as QuestDetail[])
}

function sanitizeQueued(raw: unknown): QueuedQuest | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || raw.id === '' || typeof raw.subject !== 'string') return null
  const total = clampInt(raw.total, 1, 20, 0)
  if (total === 0) return null
  return {
    id: raw.id.slice(0, 40),
    subject: cleanText(raw.subject, 20),
    correct: clampInt(raw.correct, 0, total, 0),
    total,
    lesson: typeof raw.lesson === 'string' && raw.lesson ? raw.lesson.slice(0, 40) : null,
    detail: sanitizeDetail(raw.detail),
    ...(typeof raw.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.day) ? { day: raw.day } : {}),
  }
}

const KINDS: readonly SpendKind[] = ['video', 'game']
const asKind = (raw: unknown): SpendKind | null => KINDS.find((k) => k === raw) ?? null
const asRef = (raw: unknown): string | null => (typeof raw === 'string' && /^[A-Za-z0-9_-]{1,20}$/.test(raw) ? raw : null)
const asInstant = (raw: unknown): string | null => (typeof raw === 'string' && raw.length <= 40 && !Number.isNaN(Date.parse(raw)) ? new Date(raw).toISOString() : null)

function sanitizeInflight(raw: unknown): Outbox['inflight'] {
  if (!isRecord(raw) || typeof raw.batch !== 'string' || raw.batch === '') return null
  const seconds = clampInt(raw.seconds, 0, MAX_SECONDS, 0)
  return seconds > 0 ? { batch: raw.batch.slice(0, 40), seconds, kind: asKind(raw.kind), ref: asRef(raw.ref), endedAt: asInstant(raw.endedAt) } : null
}

function sanitizePending(raw: Record<string, unknown>): SpendSegment[] {
  // Older outboxes stored one untagged number.
  const legacy = clampInt(raw.pendingSpend, 0, MAX_SECONDS, 0)
  const list = (Array.isArray(raw.pending) ? raw.pending : [])
    .filter(isRecord)
    .map((s) => ({ kind: asKind(s.kind), ref: asRef(s.ref), seconds: clampInt(s.seconds, 0, MAX_SECONDS, 0), endedAt: asInstant(s.endedAt) }))
    .filter((s) => s.seconds > 0)
  return legacy > 0 ? [{ kind: null, ref: null, seconds: legacy, endedAt: null }, ...list] : list
}

/** The stored outbox, or null if nothing usable is stored (distinct from an empty one). */
export function readOutboxOrNull(storage: StorageLike, childId?: string): Outbox | null {
  try {
    const text = storage.getItem(QUEUE_KEY)
    const raw: unknown = text ? JSON.parse(text) : null
    if (!isRecord(raw)) return null
    const owner = typeof raw.childId === 'string' && raw.childId ? raw.childId : null
    if (childId !== undefined && owner !== null && owner !== childId) return null
    const quests = (Array.isArray(raw.quests) ? raw.quests : []).map(sanitizeQueued).filter((q): q is QueuedQuest => q !== null)
    return { quests: quests.slice(-MAX_QUEUE), pending: sanitizePending(raw), inflight: sanitizeInflight(raw.inflight), childId: owner }
  } catch {
    return null
  }
}

export function readOutbox(storage: StorageLike, childId?: string): Outbox {
  return readOutboxOrNull(storage, childId) ?? EMPTY_OUTBOX
}

export function writeOutbox(storage: StorageLike, outbox: Outbox): boolean {
  try {
    storage.setItem(QUEUE_KEY, JSON.stringify(outbox))
    return true
  } catch {
    return false
  }
}

/**
 * True when a segment that ended at `endedAt` and `seconds` played up to `at` are one stretch of play
 * (the new seconds began at most SEGMENT_GAP_MS after the segment ended, so a throttled timer that
 * reports several seconds at once still merges).
 */
function continuous(endedAt: string | null, at: string | null, seconds: number): boolean {
  if (endedAt === null || at === null) return endedAt === at
  const sinceEnd = Date.parse(at) - Date.parse(endedAt)
  return sinceEnd >= -SEGMENT_GAP_MS && sinceEnd - seconds * 1000 <= SEGMENT_GAP_MS
}

/**
 * Add spent seconds played up to `at` (server clock, ISO), merging into the newest segment only when it
 * is the same video or game AND the play was continuous. A gap (a pause, a block, an idle stop) starts
 * a new segment, so seconds from before and after a block never share one `p_at`.
 */
export function addSpend(pending: readonly SpendSegment[], seconds: number, kind: SpendKind | null, ref: string | null, at: string | null = null): SpendSegment[] {
  if (seconds <= 0) return [...pending]
  const last = pending[pending.length - 1]
  if (last && last.kind === kind && last.ref === ref && continuous(last.endedAt, at, seconds)) {
    return [...pending.slice(0, -1), { ...last, seconds: last.seconds + seconds, endedAt: at ?? last.endedAt }]
  }
  return [...pending, { kind, ref, seconds, endedAt: at }]
}

/**
 * Remove up to `max` seconds from the front of the queue (used when a chunk is taken for sending). A chunk
 * cut from the front of a longer segment ended before the segment did, by the seconds left behind.
 */
export function takeSpend(pending: readonly SpendSegment[], max: number): { taken: SpendSegment | null; rest: SpendSegment[] } {
  const first = pending[0]
  if (!first || max <= 0) return { taken: null, rest: [...pending] }
  const seconds = Math.min(first.seconds, max)
  if (seconds === first.seconds) return { taken: first, rest: pending.slice(1) }
  const left = first.seconds - seconds
  const endedAt = first.endedAt === null ? null : new Date(Date.parse(first.endedAt) - left * 1000).toISOString()
  return { taken: { ...first, seconds, endedAt }, rest: [{ ...first, seconds: left }, ...pending.slice(1)] }
}

export function clearCache(storage: StorageLike & { removeItem?: (key: string) => void }): void {
  try {
    storage.removeItem?.(CACHE_KEY)
    storage.removeItem?.(QUEUE_KEY)
  } catch {
    /* nothing more to do */
  }
}

export { MAX_QUEUE }
