/**
 * The family's live picture for the signed-in parent: Today's overview (one round trip), realtime
 * status, online/offline, and change signals that screens listen to. One instance per session.
 */
import * as api from '../data/api'
import { subscribeFamily, type LiveHandle, type LiveTopic } from '../data/live'
import type { ChildToday, TimeRequest } from '../lib/model'

export type StoreEvent =
  | { readonly type: 'today' }
  | { readonly type: 'topics'; readonly topics: ReadonlySet<LiveTopic> }
  | { readonly type: 'connection' }
  | { readonly type: 'new-request'; readonly child: ChildToday; readonly request: TimeRequest }

const FALLBACK_REFRESH_MS = 60_000
const CACHE_PREFIX = 'mj.parent.today.'

interface Cached {
  readonly at: string
  readonly children: ChildToday[]
}

function readCache(uid: string): Cached | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + uid)
    const parsed = raw ? (JSON.parse(raw) as Cached) : null
    return parsed && Array.isArray(parsed.children) && typeof parsed.at === 'string' ? parsed : null
  } catch {
    return null
  }
}

function writeCache(uid: string, children: ChildToday[], at: Date): void {
  try {
    localStorage.setItem(CACHE_PREFIX + uid, JSON.stringify({ at: at.toISOString(), children }))
  } catch {
    /* storage full or blocked: the live data still works */
  }
}

export function clearFamilyCache(uid: string): void {
  try {
    localStorage.removeItem(CACHE_PREFIX + uid)
  } catch {
    /* nothing to clear */
  }
}

export class FamilyStore {
  today: ChildToday[] | null = null
  error: string | null = null
  updatedAt: Date | null = null
  live = false
  online = typeof navigator === 'undefined' ? true : navigator.onLine
  /** True when `today` came from this browser's cache, not the server. */
  stale = false

  private readonly listeners = new Set<(e: StoreEvent) => void>()
  private readonly seenRequests = new Set<string>()
  /** Requests answered locally but not yet sent (waiting behind an Undo toast). */
  private readonly held = new Set<string>()
  private inflight: Promise<void> | null = null
  private again = false
  private stopped = false
  private handle: LiveHandle | null = null
  private readonly cleanups: Array<() => void> = []

  private readonly uid: string

  constructor(uid: string) {
    this.uid = uid
    const cached = readCache(uid)
    if (cached) {
      this.today = cached.children
      this.updatedAt = new Date(cached.at)
      this.stale = true
      for (const c of cached.children) if (c.pendingRequest) this.seenRequests.add(c.pendingRequest.id)
    }
  }

  start(): void {
    this.stopped = false
    this.handle = subscribeFamily(
      (topics) => {
        void this.refresh()
        this.emit({ type: 'topics', topics })
      },
      (live) => {
        if (this.live === live) return
        this.live = live
        this.emit({ type: 'connection' })
        if (live) void this.refresh()
      },
    )
    const onFocus = () => {
      if (document.visibilityState === 'visible') void this.refresh()
    }
    const onOnline = () => {
      this.online = navigator.onLine
      this.emit({ type: 'connection' })
      if (this.online) void this.refresh()
    }
    document.addEventListener('visibilitychange', onFocus)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOnline)
    const timer = window.setInterval(() => void this.refresh(), FALLBACK_REFRESH_MS)
    this.cleanups.push(
      () => document.removeEventListener('visibilitychange', onFocus),
      () => window.removeEventListener('focus', onFocus),
      () => window.removeEventListener('online', onOnline),
      () => window.removeEventListener('offline', onOnline),
      () => window.clearInterval(timer),
    )
  }

  stop(): void {
    // Sign-out: a fetch still in flight (an Undo flushed on the way out) must not write the family back.
    this.stopped = true
    this.handle?.stop()
    this.handle = null
    while (this.cleanups.length) this.cleanups.pop()?.()
    this.listeners.clear()
  }

  on(fn: (e: StoreEvent) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(e: StoreEvent): void {
    for (const fn of [...this.listeners]) fn(e)
  }

  /** Refetch today_overview. Overlapping calls coalesce into one extra fetch. */
  refresh(): Promise<void> {
    if (this.inflight) {
      this.again = true
      return this.inflight
    }
    this.inflight = this.load().finally(() => {
      this.inflight = null
      if (this.again) {
        this.again = false
        void this.refresh()
      }
    })
    return this.inflight
  }

  private async load(): Promise<void> {
    if (this.stopped) return
    const r = await api.today()
    if (this.stopped) return
    if (!r.ok) {
      this.error = r.error
      this.emit({ type: 'today' })
      return
    }
    const now = new Date()
    const first = this.today === null || this.stale
    this.today = r.data
    this.error = null
    this.stale = false
    this.updatedAt = now
    writeCache(this.uid, r.data, now)
    this.announceNew(r.data, first)
    this.emit({ type: 'today' })
  }

  private announceNew(children: ChildToday[], first: boolean): void {
    for (const c of children) {
      const req = c.pendingRequest
      if (!req || this.seenRequests.has(req.id)) continue
      this.seenRequests.add(req.id)
      if (!first) this.emit({ type: 'new-request', child: c, request: req })
    }
  }

  /** Pending requests across children, oldest first (P3.1). */
  pending(now = new Date()): { child: ChildToday; request: TimeRequest }[] {
    return (this.today ?? [])
      .filter((c) => c.pendingRequest && !this.held.has(c.pendingRequest.id) && new Date(c.pendingRequest.expiresAt).getTime() > now.getTime())
      .map((c) => ({ child: c, request: c.pendingRequest as TimeRequest }))
      .sort((a, b) => a.request.createdAt.localeCompare(b.request.createdAt))
  }

  child(id: string): ChildToday | undefined {
    return this.today?.find((c) => c.id === id)
  }

  /** Hide a pending request while its answer waits behind Undo; release() shows it again. */
  hold(id: string): void {
    this.held.add(id)
    this.emit({ type: 'today' })
  }

  release(id: string): void {
    if (this.held.delete(id)) this.emit({ type: 'today' })
  }

  /** Locally drop a request the parent just answered (the refetch confirms it). */
  forgetRequest(id: string): void {
    if (!this.today) return
    this.today = this.today.map((c) => (c.pendingRequest?.id === id ? { ...c, pendingRequest: null } : c))
    this.emit({ type: 'today' })
  }
}
