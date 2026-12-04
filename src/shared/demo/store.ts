/**
 * The demo document in localStorage plus the cross-tab bus. Every backend operation runs as a transaction:
 * read the document, change it, write it back. A thrown DbError discards the change (a rollback), exactly
 * like a failed Postgres statement. After a commit, row changes on the realtime tables are announced to this
 * tab and to every other tab of the same origin (BroadcastChannel, with a `storage`-event fallback).
 */
import { createSeed } from './seed'
import { browserTimeZone } from './time'
import { DEMO_DOC_VERSION, type DemoDoc, type TableName } from './types'

export const DEMO_DOC_KEY = 'minutejar.demo.v1'
export const DEMO_CHANNEL_NAME = 'minutejar-demo'
/** Fallback bus for browsers without BroadcastChannel: the last message, read through `storage` events. */
export const DEMO_BUS_KEY = 'minutejar.demo.bus'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface BusLike {
  postMessage(message: unknown): void
  onmessage: ((event: { data: unknown }) => void) | null
  close?(): void
}

/** Tables that are in the `supabase_realtime` publication, with their primary key. */
export const REALTIME_TABLES: Readonly<Partial<Record<TableName, string>>> = {
  children: 'id',
  time_requests: 'id',
  activity_events: 'id',
  devices: 'user_id',
}

export type ChangeEvent = 'INSERT' | 'UPDATE' | 'DELETE'

export interface RowChange {
  readonly table: TableName
  readonly eventType: ChangeEvent
  readonly new: Record<string, unknown>
  readonly old: Record<string, unknown>
  readonly commit_timestamp: string
}

type BusMessage =
  | { readonly kind: 'changes'; readonly from: string; readonly changes: readonly RowChange[] }
  | { readonly kind: 'reset'; readonly from: string }

export interface DemoStoreOptions {
  readonly storage?: StorageLike
  readonly now?: () => number
  readonly timeZone?: () => string
  /** null disables cross-tab delivery (tests); undefined picks BroadcastChannel or the storage fallback. */
  readonly bus?: BusLike | null
}

export interface DemoStore {
  readonly now: () => number
  /** A read-only snapshot (a fresh copy each call). */
  read(): DemoDoc
  /** Run `fn` on a private copy; commit unless it throws. */
  transact<T>(fn: (doc: DemoDoc) => T): T
  /** Row changes committed by this tab or another tab. */
  onChanges(listener: (changes: readonly RowChange[]) => void): () => void
  /** Another tab (or this one) reset the demo. */
  onReset(listener: () => void): () => void
  /** Regenerate the seed, save it and tell every tab (this one too unless `notifySelf` is false). */
  reset(options?: { readonly notifySelf?: boolean }): void
  close(): void
}

export function memoryStorage(): StorageLike {
  const map = new Map<string, string>()
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  }
}

/** localStorage when it works (it can throw in private modes or when blocked), else memory. */
export function browserStorage(): StorageLike {
  try {
    const ls = globalThis.localStorage
    const probe = `${DEMO_DOC_KEY}.probe`
    ls.setItem(probe, '1')
    ls.removeItem(probe)
    return ls
  } catch {
    return memoryStorage()
  }
}

function storageBus(storage: StorageLike): BusLike | null {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return null
  const bus: BusLike = {
    onmessage: null,
    postMessage(message) {
      try {
        storage.setItem(DEMO_BUS_KEY, JSON.stringify({ message, nonce: Math.random() }))
      } catch {
        /* storage full: other tabs refresh on focus instead */
      }
    },
  }
  window.addEventListener('storage', (event) => {
    if (event.key !== DEMO_BUS_KEY || !event.newValue) return
    try {
      bus.onmessage?.({ data: (JSON.parse(event.newValue) as { message: unknown }).message })
    } catch {
      /* not ours */
    }
  })
  return bus
}

function defaultBus(storage: StorageLike): BusLike | null {
  try {
    if (typeof BroadcastChannel === 'function') {
      const channel = new BroadcastChannel(DEMO_CHANNEL_NAME)
      // Node (tests, tools) keeps a process alive while a channel is open; browsers have no unref.
      ;(channel as unknown as { unref?: () => void }).unref?.()
      return channel as unknown as BusLike
    }
  } catch {
    /* fall through */
  }
  return storageBus(storage)
}

type Snapshot = Map<TableName, Map<string, string>>

function snapshot(doc: DemoDoc): Snapshot {
  const snap: Snapshot = new Map()
  for (const [table, pk] of Object.entries(REALTIME_TABLES) as [TableName, string][]) {
    const rows = new Map<string, string>()
    for (const row of doc.tables[table] as unknown as Record<string, unknown>[]) rows.set(String(row[pk]), JSON.stringify(row))
    snap.set(table, rows)
  }
  return snap
}

function diff(before: Snapshot, after: Snapshot, at: string): RowChange[] {
  const changes: RowChange[] = []
  for (const [table, pk] of Object.entries(REALTIME_TABLES) as [TableName, string][]) {
    const was = before.get(table) ?? new Map<string, string>()
    const now = after.get(table) ?? new Map<string, string>()
    for (const [key, json] of now) {
      const prev = was.get(key)
      if (prev === json) continue
      const row = JSON.parse(json) as Record<string, unknown>
      changes.push({ table, eventType: prev === undefined ? 'INSERT' : 'UPDATE', new: row, old: { [pk]: row[pk] }, commit_timestamp: at })
    }
    for (const [key, json] of was) {
      if (now.has(key)) continue
      const row = JSON.parse(json) as Record<string, unknown>
      changes.push({ table, eventType: 'DELETE', new: {}, old: { [pk]: row[pk] }, commit_timestamp: at })
    }
  }
  return changes
}

/**
 * A document saved by an older build gets the columns and tables added since (family layer 2), so a returning visitor's
 * demo keeps working without a reset. Idempotent.
 */
export function upgradeDoc(doc: DemoDoc): DemoDoc {
  const t = doc.tables as unknown as Record<string, unknown[]>
  t.family_members ??= []
  t.invite_codes ??= []
  for (const c of doc.tables.children) {
    c.played_date ??= null
    c.played_seconds ??= 0
    c.rolled_date ??= null
    c.rolled_trim_seconds ??= 0
    c.played_by_day ??= {}
    c.locked_by ??= null
    c.locked_at ??= null
  }
  for (const r of doc.tables.time_requests) r.note ??= null
  for (const q of doc.tables.quest_tokens) q.voided_at ??= null
  for (const q of doc.tables.quest_log) q.duration_s ??= null
  return doc
}

function isDoc(v: unknown): v is DemoDoc {
  const d = v as DemoDoc | null
  return typeof d === 'object' && d !== null && d.v === DEMO_DOC_VERSION && typeof d.tables === 'object' && Array.isArray(d.users)
}

export function createDemoStore(options: DemoStoreOptions = {}): DemoStore {
  const storage = options.storage ?? browserStorage()
  const now = options.now ?? (() => Date.now())
  const timeZone = options.timeZone ?? browserTimeZone
  const bus = options.bus === undefined ? defaultBus(storage) : options.bus
  const tabId = Math.random().toString(36).slice(2)
  const changeListeners = new Set<(changes: readonly RowChange[]) => void>()
  const resetListeners = new Set<() => void>()

  const save = (doc: DemoDoc) => {
    try {
      storage.setItem(DEMO_DOC_KEY, JSON.stringify(doc))
    } catch {
      /* quota: keep working from memory for this call; the next read reseeds if nothing was stored */
    }
  }

  const load = (): DemoDoc => {
    let raw: string | null = null
    try {
      raw = storage.getItem(DEMO_DOC_KEY)
    } catch {
      raw = null
    }
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw)
        if (isDoc(parsed)) return upgradeDoc(parsed)
      } catch {
        /* corrupt: reseed below */
      }
    }
    const fresh = createSeed(now(), timeZone())
    save(fresh)
    return fresh
  }

  const emit = (changes: readonly RowChange[]) => {
    if (changes.length === 0) return
    // Realtime is asynchronous: never call listeners inside the writer's own call stack.
    setTimeout(() => changeListeners.forEach((l) => l(changes)), 0)
  }

  const emitReset = () => setTimeout(() => resetListeners.forEach((l) => l()), 0)

  if (bus) {
    bus.onmessage = (event) => {
      const msg = event.data as BusMessage | null
      if (!msg || msg.from === tabId) return
      if (msg.kind === 'changes' && Array.isArray(msg.changes)) emit(msg.changes)
      else if (msg.kind === 'reset') emitReset()
    }
  }

  const post = (message: BusMessage) => {
    try {
      bus?.postMessage(message)
    } catch {
      /* closed channel */
    }
  }

  return {
    now,
    read: load,
    transact<T>(fn: (doc: DemoDoc) => T): T {
      const doc = load()
      const before = snapshot(doc)
      const result = fn(doc)
      save(doc)
      const changes = diff(before, snapshot(doc), new Date(now()).toISOString())
      if (changes.length > 0) {
        emit(changes)
        post({ kind: 'changes', from: tabId, changes })
      }
      return result
    },
    onChanges(listener) {
      changeListeners.add(listener)
      return () => void changeListeners.delete(listener)
    },
    onReset(listener) {
      resetListeners.add(listener)
      return () => void resetListeners.delete(listener)
    },
    reset(options = {}) {
      save(createSeed(now(), timeZone()))
      post({ kind: 'reset', from: tabId })
      if (options.notifySelf !== false) emitReset()
    },
    close() {
      changeListeners.clear()
      resetListeners.clear()
      try {
        bus?.close?.()
      } catch {
        /* already closed */
      }
    },
  }
}
