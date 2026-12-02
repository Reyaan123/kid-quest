/** localStorage cache + queues for paired mode. Pure: storage is injected. */
import { sanitizeLessons } from '../logic/lessons'
import { clampInt, cleanText, isRecord } from '../logic/sanitize'
import { sanitizeSettings, sanitizeVideos, type StorageLike } from '../logic/store'
import type { ChildRow, KidState } from '../shared/backend'
import { asAvatar } from './model'

export const CACHE_KEY = 'kidquest.kid.cache.v1'
export const QUEUE_KEY = 'kidquest.kid.queue.v1'
const MAX_QUEUE = 50
const MAX_SECONDS = 86_400

export interface QueuedQuest {
  /** The server's quest token; replaying `award_quest` with it is idempotent. */
  readonly id: string
  readonly subject: string
  readonly correct: number
  readonly total: number
  readonly lesson: string | null
}

/** Work that must survive a reload: finished quests and spent-but-unsent seconds. */
export interface Outbox {
  readonly quests: readonly QueuedQuest[]
  /** Seconds spent but not yet put into a batch. */
  readonly pendingSpend: number
  /** A chunk already sent (or being sent) under this batch id; retried with the same id so the server can dedupe. */
  readonly inflight: { readonly batch: string; readonly seconds: number } | null
  /** The child this outbox belongs to; a mismatch means it is stale and must be discarded. */
  readonly childId: string | null
}

export const EMPTY_OUTBOX: Outbox = { quests: [], pendingSpend: 0, inflight: null, childId: null }

/** Everything the child has spent that the server hasn't confirmed yet. */
export function unsentSpend(outbox: Outbox): number {
  return outbox.pendingSpend + (outbox.inflight?.seconds ?? 0)
}

export function sanitizeChild(raw: unknown): ChildRow | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || raw.id === '') return null
  const date = typeof raw.earned_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw.earned_date) ? raw.earned_date.slice(0, 10) : null
  return {
    id: raw.id,
    nickname: cleanText(raw.nickname, 20),
    avatar: asAvatar(raw.avatar),
    settings: sanitizeSettings(raw.settings),
    videos: sanitizeVideos(raw.videos),
    balance_seconds: clampInt(raw.balance_seconds, 0, MAX_SECONDS, 0),
    earned_date: date,
    earned_seconds: clampInt(raw.earned_seconds, 0, MAX_SECONDS, 0),
    stars: clampInt(raw.stars, 0, 1_000_000, 0),
    quests_done: clampInt(raw.quests_done, 0, 1_000_000, 0),
    locked: raw.locked === true,
  }
}

/** Accepts server or cached data; returns null if it is not usable. */
export function sanitizeKidState(raw: unknown): KidState | null {
  if (!isRecord(raw)) return null
  const child = sanitizeChild(raw.child)
  if (!child) return null
  return { child, lessons: sanitizeLessons(raw.lessons) }
}

/** The cached state, or null when missing, corrupt, or belonging to a different child. */
export function readCache(storage: StorageLike, childId?: string): KidState | null {
  try {
    const text = storage.getItem(CACHE_KEY)
    const state = text ? sanitizeKidState(JSON.parse(text)) : null
    return state && (childId === undefined || state.child.id === childId) ? state : null
  } catch {
    return null
  }
}

export function writeCache(storage: StorageLike, state: KidState): boolean {
  try {
    storage.setItem(CACHE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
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
  }
}

function sanitizeInflight(raw: unknown): Outbox['inflight'] {
  if (!isRecord(raw) || typeof raw.batch !== 'string' || raw.batch === '') return null
  const seconds = clampInt(raw.seconds, 0, MAX_SECONDS, 0)
  return seconds > 0 ? { batch: raw.batch.slice(0, 40), seconds } : null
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
    return {
      quests: quests.slice(-MAX_QUEUE),
      pendingSpend: clampInt(raw.pendingSpend, 0, MAX_SECONDS, 0),
      inflight: sanitizeInflight(raw.inflight),
      childId: owner,
    }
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

export function clearCache(storage: StorageLike & { removeItem?: (key: string) => void }): void {
  try {
    storage.removeItem?.(CACHE_KEY)
    storage.removeItem?.(QUEUE_KEY)
  } catch {
    /* nothing more to do */
  }
}

export { MAX_QUEUE }
