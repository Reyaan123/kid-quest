/**
 * Paired mode: the server owns earned time. This engine keeps a cached copy for
 * offline use, queues finished quests, and batches spent seconds back to the server.
 * Everything with side effects (rpc, storage, clock) is injected so it can be tested.
 */
import { questPassed, starsFor } from '../logic/rewards'
import { clampInt } from '../logic/sanitize'
import { DEFAULT_SETTINGS, type StorageLike } from '../logic/store'
import { codeOf, type KidState, type QuestAward, type QuestStartInfo, type Result } from '../shared/backend'
import {
  MAX_QUEUE,
  readCache,
  readOutbox,
  readOutboxOrNull,
  sanitizeChild,
  sanitizeKidState,
  unsentSpend,
  writeCache,
  writeOutbox,
  type Outbox,
  type QueuedQuest,
} from './cache'
import { asAvatar, type KidModel, type KidStore, type QuestOutcome, type QuestResult, type QuestStart } from './model'

export type RpcFn = <T>(name: string, args?: Record<string, unknown>) => Promise<Result<T>>

export interface SyncDeps {
  readonly rpc: RpcFn
  readonly storage: StorageLike
  readonly now: () => Date
  readonly newId: () => string
  /** The child this device is paired to; cache and outbox for any other child are ignored. */
  readonly childId?: string
  /** The server said this device is no longer paired. Called at most once. */
  readonly onUnpaired?: () => void
  readonly queueWaitMs?: number
}

export interface SyncStatus {
  /** null until the first attempt. */
  readonly online: boolean | null
  readonly lastSyncAt: number | null
  readonly pendingQuests: number
  readonly pendingSpend: number
}

export interface PairedStore extends KidStore {
  /** False until something has been pulled or cached. */
  hasData(): boolean
  status(): SyncStatus
  /** Pull the server state only (no replay or spend). Joins a refresh already running. */
  pull(): Promise<void>
  /** True when a realtime child row differs from what we hold (i.e. it was not just our own write). */
  isRemoteChange(row: unknown): boolean
}

/** The server caps one spend call at this many seconds. */
export const MAX_SPEND_CHUNK = 120
/** How long finishing a quest waits for the network queue before it settles for "saved, will sync". */
export const QUEUE_WAIT_MS = 4_000
const OFFLINE_NOTICE = 'Connect to the internet to earn screen time.'
const NOT_COUNTED_NOTICE = 'This practice can’t earn screen time right now. You can still practise for stars.'
const TOO_BUSY_NOTICE = 'You’ve practised a lot just now. Try again in a little while to earn screen time.'

/**
 * Only coded business errors from the server are permanent. Everything else
 * (offline, Safari "Load failed", 5xx, timeouts) is retried and stays queued.
 */
export function isRetryable(error: string, code?: string | null): boolean {
  return (code ?? codeOf(error)) === null
}

/** What the child may spend: the server's balance minus seconds not yet reported. Never above the server. */
export function reconcileBalance(serverBalance: number, pendingSpend: number): number {
  return Math.max(0, serverBalance - Math.max(0, pendingSpend))
}

export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10)
}

/** Fold a server award into the cached state (stars, quests, daily total, balance). */
export function applyAward(state: KidState, award: QuestAward, now: Date): KidState {
  const day = utcDay(now)
  const sameDay = state.child.earned_date === day
  return {
    ...state,
    child: {
      ...state.child,
      stars: state.child.stars + Math.max(0, award.stars),
      quests_done: state.child.quests_done + (award.passed ? 1 : 0),
      balance_seconds: clampInt(award.balance_seconds, 0, 86_400, state.child.balance_seconds),
      earned_date: day,
      earned_seconds: (sameDay ? state.child.earned_seconds : 0) + Math.max(0, award.seconds_awarded),
    },
  }
}

export function buildModel(state: KidState | null, outbox: Outbox, now: Date): KidModel {
  const child = state?.child
  const today = child?.earned_date === utcDay(now)
  return {
    name: child?.nickname ?? '',
    avatar: asAvatar(child?.avatar),
    stars: child?.stars ?? 0,
    questsDone: child?.quests_done ?? 0,
    balanceSeconds: reconcileBalance(child?.balance_seconds ?? 0, unsentSpend(outbox)),
    earnedTodaySeconds: today ? (child?.earned_seconds ?? 0) : 0,
    settings: child?.settings ?? DEFAULT_SETTINGS,
    videos: child?.videos ?? [],
    lessons: state?.lessons ?? [],
    locked: child?.locked ?? false,
    pendingQuests: outbox.quests.length,
  }
}


interface OutcomeFlags {
  readonly queued?: boolean
  readonly rejected?: boolean
  readonly unrewarded?: boolean
  readonly tooFast?: boolean
}

function localOutcome(item: Pick<QueuedQuest, 'correct' | 'total'>, state: KidState | null, flags: OutcomeFlags): QuestOutcome {
  const settings = state?.child.settings ?? DEFAULT_SETTINGS
  return {
    passed: questPassed(item.correct, item.total, settings),
    stars: starsFor(item.correct, item.total),
    secondsAwarded: 0,
    capped: false,
    queued: flags.queued ?? false,
    rejected: flags.rejected ?? false,
    unrewarded: flags.unrewarded ?? false,
    tooFast: flags.tooFast ?? false,
  }
}

type Failed = Extract<Result<unknown>, { ok: false }>

/** Shared mutable pieces of the paired store: cached state, outbox, connectivity. */
interface Core {
  readonly deps: SyncDeps
  readonly net: { online: boolean | null; lastSyncAt: number | null }
  state(): KidState | null
  outbox(): Outbox
  isStopped(): boolean
  stop(): void
  setState(next: KidState): void
  /** Re-reads the stored outbox first, so a second tab's changes are not overwritten. */
  updateOutbox(change: (current: Outbox) => Outbox): void
  fail(res: Failed): void
}

function createCore(deps: SyncDeps): Core {
  const { storage, childId } = deps
  let state: KidState | null = readCache(storage, childId)
  let outbox: Outbox = readOutbox(storage, childId)
  let stopped = false
  let unpairedReported = false
  const net: Core['net'] = { online: null, lastSyncAt: null }
  return {
    deps,
    net,
    state: () => state,
    outbox: () => outbox,
    isStopped: () => stopped,
    stop() {
      stopped = true
    },
    setState(next) {
      if (stopped) return
      state = next
      writeCache(storage, next)
    },
    updateOutbox(change) {
      if (stopped) return
      outbox = { ...change(readOutboxOrNull(storage, childId) ?? outbox), childId: childId ?? null }
      writeOutbox(storage, outbox)
    },
    fail(res) {
      if (isRetryable(res.error, res.code)) net.online = false
      if ((res.code ?? codeOf(res.error)) === 'not_paired' && !unpairedReported) {
        unpairedReported = true
        deps.onUnpaired?.()
      }
    },
  }
}

/** Move up to one chunk of unsent seconds into a batch with its own id. */
function takeChunk(newId: () => string): (outbox: Outbox) => Outbox {
  return (o) => {
    if (o.inflight || o.pendingSpend <= 0) return o
    const seconds = Math.min(o.pendingSpend, MAX_SPEND_CHUNK)
    return { ...o, pendingSpend: o.pendingSpend - seconds, inflight: { batch: newId(), seconds } }
  }
}

const clearBatch =
  (batch: string) =>
  (o: Outbox): Outbox =>
    o.inflight?.batch === batch ? { ...o, inflight: null } : o

/** Send spent seconds one chunk at a time; a chunk keeps its batch id until the server confirms it. */
async function sendSpend(core: Core): Promise<void> {
  const { rpc, newId } = core.deps
  while (core.state() && !core.isStopped()) {
    core.updateOutbox(takeChunk(newId))
    const sent = core.outbox().inflight
    if (!sent) return
    const res = await rpc<number>('spend_time', { p_seconds: sent.seconds, p_batch: sent.batch })
    if (!res.ok) {
      if (res.code === 'invalid_input') {
        core.updateOutbox(clearBatch(sent.batch))
        continue
      }
      return core.fail(res)
    }
    core.net.online = true
    core.updateOutbox(clearBatch(sent.batch))
    const state = core.state()
    if (!state) return
    const balance = typeof res.data === 'number' ? res.data : state.child.balance_seconds - sent.seconds
    core.setState({ ...state, child: { ...state.child, balance_seconds: clampInt(balance, 0, 86_400, 0) } })
  }
}

function awardedOutcome(a: QuestAward): QuestOutcome {
  return { passed: a.passed, stars: a.stars, secondsAwarded: a.seconds_awarded, capped: a.capped, queued: false, rejected: false, unrewarded: false, tooFast: false }
}

/** Replay queued quests oldest first. Retryable failures stay queued; coded refusals are dropped. */
async function replay(core: Core): Promise<Map<string, QuestOutcome>> {
  const done = new Map<string, QuestOutcome>()
  for (const item of [...core.outbox().quests]) {
    if (core.isStopped()) break
    const res = await core.deps.rpc<QuestAward>('award_quest', { p_quest: item.id, p_correct: item.correct })
    if (!res.ok && isRetryable(res.error, res.code)) {
      core.fail(res)
      return done
    }
    core.net.online = true
    core.updateOutbox((o) => ({ ...o, quests: o.quests.filter((q) => q.id !== item.id) }))
    if (!res.ok) {
      core.fail(res)
      done.set(item.id, localOutcome(item, core.state(), { rejected: true, tooFast: (res.code ?? codeOf(res.error)) === 'too_fast' }))
      continue
    }
    const state = core.state()
    if (state) core.setState(applyAward(state, res.data, core.deps.now()))
    done.set(item.id, awardedOutcome(res.data))
  }
  return done
}

async function pull(core: Core): Promise<void> {
  const res = await core.deps.rpc<unknown>('kid_state')
  if (!res.ok) return core.fail(res)
  const fresh = sanitizeKidState(res.data)
  if (!fresh) return
  if (core.deps.childId !== undefined && fresh.child.id !== core.deps.childId) return
  core.net.online = true
  core.net.lastSyncAt = core.deps.now().getTime()
  core.setState(fresh)
}

const REMOTE_FIELDS = ['nickname', 'avatar', 'settings', 'videos', 'balance_seconds', 'stars', 'quests_done', 'locked'] as const

function differsFromCache(state: KidState | null, row: unknown): boolean {
  const incoming = sanitizeChild(row)
  if (!incoming) return false
  if (!state) return true
  return REMOTE_FIELDS.some((key) => JSON.stringify(incoming[key]) !== JSON.stringify(state.child[key]))
}

/** Settle with `fallback` if `work` takes longer than `ms`; the work itself keeps running. */
function raceTimeout<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms)
    void work.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      () => {
        clearTimeout(timer)
        resolve(fallback)
      },
    )
  })
}

async function startQuest(core: Core, subject: string, lessonId: string | null): Promise<QuestStart> {
  const fallback = core.state()?.child.settings.questionsPerQuest ?? DEFAULT_SETTINGS.questionsPerQuest
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { questId: null, total: fallback, notice: OFFLINE_NOTICE }
  const res = await core.deps.rpc<QuestStartInfo>('start_quest', { p_subject: subject, p_lesson: lessonId })
  if (res.ok && typeof res.data?.quest_id === 'string' && res.data.quest_id) {
    core.net.online = true
    return { questId: res.data.quest_id, total: clampInt(res.data.total, 1, 20, fallback), notice: null }
  }
  if (!res.ok) core.fail(res)
  const code = res.ok ? null : (res.code ?? codeOf(res.error))
  const notice = code === 'rate_limited' ? TOO_BUSY_NOTICE : code === null ? OFFLINE_NOTICE : NOT_COUNTED_NOTICE
  return { questId: null, total: fallback, notice }
}

export function createPairedStore(deps: SyncDeps): PairedStore {
  const core = createCore(deps)
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((fn) => fn())
  let chain: Promise<unknown> = Promise.resolve()
  /** Network actions run one at a time so a pull can't race a spend or an award. */
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = chain.then(task, task)
    chain = run.catch(() => undefined)
    return run
  }
  let refreshing: Promise<void> | null = null
  /** At most one refresh/pull at a time: callers arriving meanwhile share the running one. */
  const shared = (task: () => Promise<void>): Promise<void> => {
    refreshing ??= serial(task)
      .catch(() => undefined)
      .finally(() => {
        refreshing = null
      })
    return refreshing
  }

  return {
    model: () => buildModel(core.state(), core.outbox(), deps.now()),
    hasData: () => core.state() !== null,
    status: () => ({
      online: core.net.online,
      lastSyncAt: core.net.lastSyncAt,
      pendingQuests: core.outbox().quests.length,
      pendingSpend: unsentSpend(core.outbox()),
    }),

    startQuest: (subject, lessonId) => startQuest(core, subject, lessonId),

    spend(seconds) {
      const state = core.state()
      if (seconds <= 0 || !state) return
      core.updateOutbox((o) => {
        const room = Math.max(0, state.child.balance_seconds - (o.inflight?.seconds ?? 0))
        return { ...o, pendingSpend: Math.min(room, o.pendingSpend + Math.floor(seconds)) }
      })
    },

    completeQuest(result: QuestResult) {
      const token = result.questId
      if (!token) return Promise.resolve(localOutcome(result, core.state(), { unrewarded: true }))
      const item: QueuedQuest = { id: token, subject: result.subject, correct: result.correct, total: result.total, lesson: result.lessonId }
      // Saved synchronously, before any waiting, so a reload right now cannot lose the result.
      core.updateOutbox((o) => (o.quests.some((q) => q.id === token) ? o : { ...o, quests: [...o.quests, item].slice(-MAX_QUEUE) }))
      const queued = localOutcome(item, core.state(), { queued: true })
      const work = serial(async () => {
        const done = await replay(core)
        notify()
        return done.get(item.id) ?? queued
      })
      return raceTimeout(work, deps.queueWaitMs ?? QUEUE_WAIT_MS, queued)
    },

    flush: () => serial(() => sendSpend(core)),

    refresh: () =>
      shared(async () => {
        await replay(core)
        await sendSpend(core)
        await pull(core)
        notify()
      }),

    pull: () =>
      shared(async () => {
        await pull(core)
        notify()
      }),

    isRemoteChange: (row) => differsFromCache(core.state(), row),

    onChange(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    stop() {
      core.stop()
      listeners.clear()
    },
  }
}
