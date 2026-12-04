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
import { addSpend, readCache, readOutbox, readOutboxOrNull, takeSpend, unsentSpend, writeCache, writeOutbox, type Outbox, type QueuedQuest, type SpendKind } from './cache'
import type { QuestOutcome } from './model'
import { playedOn } from './playRules'
import { sanitizeSnapshot, type KidSnapshot, type PlayedToday } from './state'

export type RpcFn = <T>(name: string, args?: Record<string, unknown>) => Promise<Result<T>>
export type Failed = Extract<Result<unknown>, { ok: false }>

export interface SyncDeps {
  readonly rpc: RpcFn
  readonly storage: StorageLike
  readonly now: () => Date
  readonly newId: () => string
  /** The child this device is paired to; cache and outbox for any other child are ignored. */
  readonly childId?: string
  /**
   * The server said this device is no longer paired, twice in a row with the paired session (BACKEND-TODO
   * item 9). Called at most once.
   */
  readonly onUnpaired?: () => void
  /** The current session's user id (null: no session). Used to tell a replaced session from an unlink. */
  readonly sessionUserId?: () => Promise<string | null>
  /** The anonymous user that paired this device, when known (devices paired by older builds: null). */
  readonly pairedUserId?: string | null
  /** The session belongs to a different user than the one that paired: link again (never "unlinked"). */
  readonly onSessionMismatch?: () => void
  /** How long to wait before re-asking `kid_state` to confirm a `not_paired`. */
  readonly confirmUnpairedMs?: number
  /** A `kid_state` pull succeeded (the session is the paired one). */
  readonly onSynced?: () => void
  /**
   * The server refused the device's session (401, 42501, an expired or revoked token). Called once per
   * loss; the runtime tries a session refresh and otherwise asks for a new link. Never treated as offline.
   */
  readonly onAuthLost?: () => void
  readonly queueWaitMs?: number
}

/** The server caps one spend call at this many seconds. */
export const MAX_SPEND_CHUNK = 120
/** A first `not_paired` is re-checked after this long before the device counts as unlinked. */
export const CONFIRM_UNPAIRED_MS = 1_500
/**
 * When the server still allows play although this device counted the daily play cap as reached (its
 * count ran ahead, e.g. after a take-back), the count is set this far below the cap: play goes on and
 * the next pull settles it.
 */
export const PLAY_CAP_SLACK_SECONDS = 60

/** Server codes the child app reacts to (API 9). Anything else is a transport problem and is retried. */
const KID_CODES = ['bedtime', 'subject_off', 'not_now', 'daily_limit', 'not_found', 'not_pending', 'quest_replaced'] as const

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
  // An older server sends no streak: a first pass today adds a day to the count it gave before.
  const firstPassToday = award.passed && !state.passDays.includes(day)
  const streak = typeof award.streak_days === 'number' ? clampInt(award.streak_days, 0, 400, state.streakDays) : state.streakDays + (firstPassToday ? 1 : 0)
  const earned =
    typeof award.earned_today_seconds === 'number'
      ? clampInt(award.earned_today_seconds, 0, 86_400, 0)
      : (sameDay ? state.child.earned_seconds : 0) + Math.max(0, award.seconds_awarded)
  return {
    ...state,
    streakDays: streak,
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
  readonly replaced?: boolean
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
    ...(flags.replaced ? { replaced: true } : {}),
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

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

export function createCore(deps: SyncDeps): Core {
  const { storage, childId } = deps
  let state: KidSnapshot | null = readCache(storage, childId)
  let outbox: Outbox = readOutbox(storage, childId)
  let stopped = false
  let unpairedReported = false
  let checking: Promise<void> | null = null
  const net: Core['net'] = { online: null, lastSyncAt: null, authLost: false }

  const lostSession = () => {
    // The server answered, so the network is fine: never show "Offline" for a lost session.
    net.online = true
    if (!net.authLost) {
      net.authLost = true
      deps.onAuthLost?.()
    }
  }

  /** undefined: unknown (no way to ask, or asking failed). */
  const currentUser = async (): Promise<string | null | undefined> => {
    if (!deps.sessionUserId) return undefined
    try {
      return await deps.sessionUserId()
    } catch {
      return undefined
    }
  }

  /**
   * BACKEND-TODO item 9: one `not_paired` is not enough to tell the child "This device was unlinked".
   * No session is a lost session; a session of another user (a second anonymous sign-in replaced the
   * paired one) needs a new link; with the paired session, `kid_state` is asked once more after a short
   * wait and only a second `not_paired` in a row counts as unlinked.
   */
  const confirmUnpaired = async (): Promise<void> => {
    const user = await currentUser()
    if (stopped || unpairedReported) return
    if (user === null) return lostSession()
    if (user !== undefined && deps.pairedUserId && user !== deps.pairedUserId) {
      unpairedReported = true
      net.online = true
      return (deps.onSessionMismatch ?? deps.onAuthLost)?.()
    }
    await wait(deps.confirmUnpairedMs ?? CONFIRM_UNPAIRED_MS)
    if (stopped || unpairedReported) return
    const again = await deps.rpc<unknown>('kid_state')
    if (stopped || unpairedReported || again.ok) return
    const code = codeFrom(again)
    if (code === 'not_paired') {
      unpairedReported = true
      deps.onUnpaired?.()
    } else if (code === 'auth') lostSession()
  }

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
      if (code === 'auth') return lostSession()
      if (code === null) net.online = false
      if (code === 'not_paired' && !unpairedReported && !checking) {
        net.online = true
        checking = confirmUnpaired().finally(() => {
          checking = null
        })
      }
    },
  }
}

/**
 * Add seconds to the outbox, never more than the server balance allows. Each segment remembers when its
 * last second was played (server clock) for `p_at`. With a daily play cap set, this device also counts
 * what it played today (a floor for the cap between pulls).
 */
export function queueSpend(core: Core, seconds: number, kind: SpendKind | null, ref: string | null): void {
  const state = core.state()
  if (seconds <= 0 || !state) return
  const now = core.deps.now()
  const at = new Date(now.getTime() + state.serverOffsetMs).toISOString()
  let added = 0
  core.updateOutbox((o) => {
    const queued = o.pending.reduce((sum, s) => sum + s.seconds, 0)
    const room = Math.max(0, state.child.balance_seconds - (o.inflight?.seconds ?? 0) - queued)
    added = Math.min(room, Math.floor(seconds))
    return { ...o, pending: addSpend(o.pending, added, kind, ref, at) }
  })
  if (added <= 0 || state.child.play_cap_minutes === null) return
  const day = snapshotDay(state, now)
  core.setState({ ...state, played: { date: day, seconds: Math.min(86_400, playedOn(state.played, day) + added) } })
}

/** `late_play` (10 minutes back) or `late_play_v2` (72 hours back): the server takes `p_at`. */
const lateQuery = (features: readonly string[]): boolean => features.includes('late_play') || features.includes('late_play_v2')

/** Move up to one chunk of unsent seconds into a batch with its own id. */
function takeChunk(newId: () => string): (outbox: Outbox) => Outbox {
  return (o) => {
    if (o.inflight) return o
    const { taken, rest } = takeSpend(o.pending, MAX_SPEND_CHUNK)
    if (!taken) return o
    return { ...o, pending: rest, inflight: { batch: newId(), seconds: taken.seconds, kind: taken.kind, ref: taken.ref, endedAt: taken.endedAt } }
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
    // The real end of the batch (API 14.3), so time played into a block is judged at that moment. Only a
    // server that lists `late_play` has the parameter (an older one would refuse the call every time).
    if (sent.endedAt && lateQuery(core.state()?.features ?? [])) args.p_at = sent.endedAt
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
      // quest_replaced (round 2 `one_open_quest`): a newer set was started on another screen.
      done.set(item.id, localOutcome(item, core.state(), { rejected: true, tooFast: code === 'too_fast', replaced: code === 'quest_replaced' }))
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
  // Pass days and the played count are this device's own memory; the server does not send them.
  const played = reconcilePlayed(fresh, old?.played ?? null, day, unsentSpend(core.outbox()))
  core.setState({ ...fresh, passDays: prunePassDays([...(old?.passDays ?? []), ...fresh.passDays], day), played })
  core.deps.onSynced?.()
}

/**
 * Keep this device's played count for today, unless it says the cap is reached while the server, with
 * every spent second already reported, says play is open (`ok` or `empty`): then the server is right and
 * the count is set just below the cap. During a pause, bedtime or outside play hours the server ranks
 * those blocks above `play_cap` and can't tell us about the cap, so the count is kept.
 */
export function reconcilePlayed(fresh: KidSnapshot, played: PlayedToday | null, day: string, unsent: number): PlayedToday | null {
  const seconds = playedOn(played, day)
  if (seconds === 0) return null
  const cap = fresh.child.play_cap_minutes
  const open = fresh.serverBlock === 'ok' || fresh.serverBlock === 'empty'
  if (cap !== null && seconds >= cap * 60 && unsent === 0 && open) {
    return { date: day, seconds: Math.max(0, cap * 60 - PLAY_CAP_SLACK_SECONDS) }
  }
  return { date: day, seconds }
}
