/**
 * Paired device engine, inner parts: cached state, outbox, award replay, spend batches and pulls.
 * Everything with side effects (rpc, storage, clock) is injected so it can be tested.
 */
import { questPassed, starsFor } from '../logic/rewards'
import { clampInt } from '../logic/sanitize'
import { familyDay } from '../logic/schedule'
import { prunePassDays } from '../logic/streak'
import { DEFAULT_SETTINGS, type StorageLike } from '../logic/store'
import { codeOf, type Result } from '../shared/backend'
import { addSpend, readCache, readOutbox, readOutboxOrNull, takeSpend, writeCache, writeOutbox, type Outbox, type QueuedQuest, type SpendKind } from './cache'
import type { QuestOutcome } from './model'
import { sanitizeSnapshot, type KidSnapshot } from './state'

export type RpcFn = <T>(name: string, args?: Record<string, unknown>) => Promise<Result<T>>
export type Failed = Extract<Result<unknown>, { ok: false }>

export interface SyncDeps {
  readonly rpc: RpcFn
  readonly storage: StorageLike
  readonly now: () => Date
  readonly newId: () => string
  /** The child this device is paired to; cache and outbox for any other child are ignored. */
  readonly childId?: string
  /** The server said this device is no longer paired. Called at most once. */
  readonly onUnpaired?: () => void
  /**
   * The server refused the device's session (401, 42501, an expired or revoked token). Called once per
   * loss; the runtime tries a session refresh and otherwise asks for a new link. Never treated as offline.
   */
  readonly onAuthLost?: () => void
  readonly queueWaitMs?: number
}

/** The server caps one spend call at this many seconds. */
export const MAX_SPEND_CHUNK = 120

/** Server codes the child app reacts to (API 9). Anything else is a transport problem and is retried. */
const KID_CODES = ['bedtime', 'subject_off', 'not_now', 'daily_limit', 'not_found', 'not_pending'] as const

export function codeFrom(res: Failed): string | null {
  if (res.code && res.code !== 'auth') return res.code
  if (isAuthFailure(res)) return 'auth'
  return res.code ?? codeOf(res.error) ?? KID_CODES.find((c) => res.error.includes(c)) ?? null
}

/**
 * A lost or rejected session (engineering critique 2): PostgREST 401 / PGRST301-302, Postgres 42501 for an
 * `anon` caller, or GoTrue's refresh errors. backend.ts may pass `code: 'auth'`; older builds only keep the
 * message text, so both are checked. A kid RPC can only answer 42501 when the caller has no device session.
 */
const AUTH_TEXT = /\b(42501|PGRST30[12])\b|permission denied|jwt (expired|malformed)|invalid jwt|not authenticated|refresh_token_not_found|session_not_found|invalid refresh token|auth session missing/i

export function isAuthFailure(res: Failed): boolean {
  return res.code === 'auth' || AUTH_TEXT.test(res.error) || (res.details !== undefined && AUTH_TEXT.test(res.details))
}

/** Only coded business errors are permanent. Offline, Safari "Load failed", 5xx and timeouts are retried. */
export function isRetryable(error: string, code?: string | null): boolean {
  return (code ?? codeOf(error) ?? KID_CODES.find((c) => error.includes(c)) ?? null) === null
}

/** What the child may spend: the server's balance minus seconds not yet reported. Never above the server. */
export function reconcileBalance(serverBalance: number, pendingSpend: number): number {
  return Math.max(0, serverBalance - Math.max(0, pendingSpend))
}

export interface AwardJson {
  readonly passed: boolean
  readonly stars: number
  readonly seconds_awarded: number
  readonly capped: boolean
  readonly balance_seconds: number
  readonly streak_days?: number
  readonly earned_today_seconds?: number
}

/** The family-local day, using the server-corrected clock. */
export const snapshotDay = (state: KidSnapshot, now: Date): string => familyDay(new Date(now.getTime() + state.serverOffsetMs), state.timeZone)

/** Fold a server award into the cached state (balance, daily total, streak, pass days). */
export function applyAward(state: KidSnapshot, award: AwardJson, now: Date): KidSnapshot {
  const day = snapshotDay(state, now)
  const sameDay = state.child.earned_date === day
  const earned =
    typeof award.earned_today_seconds === 'number'
      ? clampInt(award.earned_today_seconds, 0, 86_400, 0)
      : (sameDay ? state.child.earned_seconds : 0) + Math.max(0, award.seconds_awarded)
  return {
    ...state,
    streakDays: typeof award.streak_days === 'number' ? clampInt(award.streak_days, 0, 400, state.streakDays) : state.streakDays,
    passDays: award.passed ? prunePassDays([...state.passDays, day], day) : state.passDays,
    child: {
      ...state.child,
      stars: state.child.stars + Math.max(0, award.stars),
      quests_done: state.child.quests_done + (award.passed ? 1 : 0),
      balance_seconds: clampInt(award.balance_seconds, 0, 86_400, state.child.balance_seconds),
      earned_date: day,
      earned_seconds: earned,
    },
  }
}

interface OutcomeFlags {
  readonly queued?: boolean
  readonly rejected?: boolean
  readonly unrewarded?: boolean
  readonly tooFast?: boolean
}

export function localOutcome(item: Pick<QueuedQuest, 'correct' | 'total'>, state: KidSnapshot | null, flags: OutcomeFlags): QuestOutcome {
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
    streakDays: null,
  }
}

function awardedOutcome(a: AwardJson): QuestOutcome {
  return {
    passed: a.passed,
    stars: a.stars,
    secondsAwarded: a.seconds_awarded,
    capped: a.capped,
    queued: false,
    rejected: false,
    unrewarded: false,
    tooFast: false,
    streakDays: typeof a.streak_days === 'number' ? a.streak_days : null,
  }
}

/** Shared mutable pieces of the paired store: cached state, outbox, connectivity. */
export interface Core {
  readonly deps: SyncDeps
  readonly net: { online: boolean | null; lastSyncAt: number | null; authLost: boolean }
  state(): KidSnapshot | null
  outbox(): Outbox
  isStopped(): boolean
  stop(): void
  setState(next: KidSnapshot): void
  /** Re-reads the stored outbox first, so a second tab's changes are not overwritten. */
  updateOutbox(change: (current: Outbox) => Outbox): void
  fail(res: Failed): void
  /** A call went through with a valid session again. */
  authOk(): void
}

export function createCore(deps: SyncDeps): Core {
  const { storage, childId } = deps
  let state: KidSnapshot | null = readCache(storage, childId)
  let outbox: Outbox = readOutbox(storage, childId)
  let stopped = false
  let unpairedReported = false
  const net: Core['net'] = { online: null, lastSyncAt: null, authLost: false }
  return {
    deps,
    net,
    authOk() {
      net.authLost = false
    },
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
      const code = codeFrom(res)
      if (code === 'auth') {
        // The server answered, so the network is fine: never show "Offline" for a lost session.
        net.online = true
        if (!net.authLost) {
          net.authLost = true
          deps.onAuthLost?.()
        }
        return
      }
      if (code === null) net.online = false
      if (code === 'not_paired' && !unpairedReported) {
        unpairedReported = true
        deps.onUnpaired?.()
      }
    },
  }
}

/** Add seconds to the outbox, never more than the server balance allows. */
export function queueSpend(core: Core, seconds: number, kind: SpendKind | null, ref: string | null): void {
  const state = core.state()
  if (seconds <= 0 || !state) return
  core.updateOutbox((o) => {
    const queued = o.pending.reduce((sum, s) => sum + s.seconds, 0)
    const room = Math.max(0, state.child.balance_seconds - (o.inflight?.seconds ?? 0) - queued)
    return { ...o, pending: addSpend(o.pending, Math.min(room, Math.floor(seconds)), kind, ref) }
  })
}

/** Move up to one chunk of unsent seconds into a batch with its own id. */
function takeChunk(newId: () => string): (outbox: Outbox) => Outbox {
  return (o) => {
    if (o.inflight) return o
    const { taken, rest } = takeSpend(o.pending, MAX_SPEND_CHUNK)
    if (!taken) return o
    return { ...o, pending: rest, inflight: { batch: newId(), seconds: taken.seconds, kind: taken.kind, ref: taken.ref } }
  }
}

const clearBatch =
  (batch: string) =>
  (o: Outbox): Outbox =>
    o.inflight?.batch === batch ? { ...o, inflight: null } : o

/** Send spent seconds one chunk at a time; a chunk keeps its batch id until the server confirms it. */
export async function sendSpend(core: Core): Promise<void> {
  const { rpc, newId } = core.deps
  while (core.state() && !core.isStopped()) {
    core.updateOutbox(takeChunk(newId))
    const sent = core.outbox().inflight
    if (!sent) return
    const args: Record<string, unknown> = { p_seconds: sent.seconds, p_batch: sent.batch }
    if (sent.kind && sent.ref) Object.assign(args, { p_kind: sent.kind, p_ref: sent.ref })
    const res = await rpc<number>('spend_time', args)
    if (!res.ok) {
      if (codeFrom(res) === 'invalid_input') {
        core.updateOutbox(clearBatch(sent.batch))
        continue
      }
      // Anything else (offline, rate_limited, auth) keeps the batch in flight with the SAME id, so the
      // next flush retries it and the server counts it once.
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

/** award_quest with detail; a refused detail (invalid_input) is retried once without it (API 4.3). */
async function award(core: Core, item: QueuedQuest): Promise<Result<AwardJson>> {
  const base = { p_quest: item.id, p_correct: item.correct }
  if (!item.detail || item.detail.length === 0) return core.deps.rpc<AwardJson>('award_quest', base)
  const res = await core.deps.rpc<AwardJson>('award_quest', { ...base, p_detail: item.detail })
  if (res.ok || codeFrom(res) !== 'invalid_input') return res
  return core.deps.rpc<AwardJson>('award_quest', base)
}

/** Replay queued sets oldest first. Retryable failures stay queued; coded refusals are dropped. */
export async function replay(core: Core): Promise<Map<string, QuestOutcome>> {
  const done = new Map<string, QuestOutcome>()
  for (const item of [...core.outbox().quests]) {
    if (core.isStopped()) break
    const res = await award(core, item)
    // Throttled (rate_limited) is a "not now", like a dropped connection: keep the set queued.
    const code = res.ok ? null : codeFrom(res)
    if (!res.ok && (code === null || code === 'rate_limited' || code === 'auth')) {
      core.fail(res)
      return done
    }
    core.net.online = true
    core.updateOutbox((o) => ({ ...o, quests: o.quests.filter((q) => q.id !== item.id) }))
    if (!res.ok) {
      core.fail(res)
      done.set(item.id, localOutcome(item, core.state(), { rejected: true, tooFast: codeFrom(res) === 'too_fast' }))
      continue
    }
    const state = core.state()
    if (state) core.setState(applyAward(state, res.data, core.deps.now()))
    done.set(item.id, awardedOutcome(res.data))
  }
  return done
}

export async function pull(core: Core): Promise<void> {
  const res = await core.deps.rpc<unknown>('kid_state')
  if (!res.ok) return core.fail(res)
  const fresh = sanitizeSnapshot(res.data, core.deps.now().getTime())
  if (!fresh) return
  if (core.deps.childId !== undefined && fresh.child.id !== core.deps.childId) return
  core.net.online = true
  core.authOk()
  core.net.lastSyncAt = core.deps.now().getTime()
  const old = core.state()
  const day = snapshotDay(fresh, core.deps.now())
  // Pass days are this device's own memory; the server does not send them.
  core.setState({ ...fresh, passDays: prunePassDays([...(old?.passDays ?? []), ...fresh.passDays], day) })
}
