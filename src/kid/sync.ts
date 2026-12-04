/**
 * Paired mode: the server owns earned time. This store keeps a cached copy for offline use,
 * queues finished sets, batches spent seconds back to the server and relays time requests.
 */
import { questPassed } from '../logic/rewards'
import { clampInt } from '../logic/sanitize'
import { DEFAULT_SCHEDULE } from '../logic/schedule'
import { streakWeek } from '../logic/streak'
import { DEFAULT_SETTINGS, sanitizeSubjects } from '../logic/store'
import { MAX_QUEUE, unsentSpend, type Outbox, type QueuedQuest } from './cache'
import { asAvatar, type AskResult, type KidModel, type KidStore, type QuestResult, type QuestStart } from './model'
import { kidPlayState } from './playRules'
import { sanitizeChild, sanitizeRequest, type KidSnapshot, type RequestReason, type TimeRequest } from './state'
import {
  codeFrom,
  createCore,
  localOutcome,
  pull,
  queueSpend,
  reconcileBalance,
  replay,
  sendSpend,
  snapshotDay,
  type Core,
  type SyncDeps,
} from './syncCore'

export { MAX_SPEND_CHUNK, applyAward, isRetryable, reconcileBalance, type RpcFn, type SyncDeps } from './syncCore'

export interface SyncStatus {
  /** null until the first attempt. */
  readonly online: boolean | null
  readonly lastSyncAt: number | null
  readonly pendingQuests: number
  readonly pendingSpend: number
  /** The last call was refused for a lost session (and nothing has succeeded since). */
  readonly authLost: boolean
}

export interface PairedStore extends KidStore {
  /** False until something has been pulled or cached. */
  hasData(): boolean
  status(): SyncStatus
  /** Pull the server state only (no replay or spend). Joins a refresh already running. */
  pull(): Promise<void>
  /** Allow another session-recovery attempt after a retryable failure. */
  clearAuthLost(): void
  /** True when a realtime child row differs from what we hold (i.e. it was not just our own write). */
  isRemoteChange(row: unknown): boolean
}

/** How long finishing a set waits for the network queue before it settles for "saved, will sync". */
export const QUEUE_WAIT_MS = 4_000
const OFFLINE_NOTICE = 'You’re offline. This set is practice only.'
const NOT_COUNTED_NOTICE = 'This set is practice only. It won’t add minutes.'
const TOO_BUSY_NOTICE = 'You’ve done lots of sets just now. This one is practice only.'

/** A pending request whose expiry has passed (by the server clock) is expired, whatever the cache says. */
function liveRequest(r: TimeRequest | null, now: number): TimeRequest | null {
  if (!r) return null
  return r.status === 'pending' && Date.parse(r.expiresAt) <= now ? { ...r, status: 'expired' } : r
}

export function buildModel(state: KidSnapshot | null, outbox: Outbox, now: Date): KidModel {
  const child = state?.child
  const offset = state?.serverOffsetMs ?? 0
  const at = new Date(now.getTime() + offset)
  const today = state ? snapshotDay(state, now) : ''
  const earnedToday = child && child.earned_date === today ? child.earned_seconds : 0
  const balance = reconcileBalance(child?.balance_seconds ?? 0, unsentSpend(outbox))
  const schedule = child?.schedule ?? DEFAULT_SCHEDULE
  const timeZone = state?.timeZone ?? 'UTC'
  const settings = child?.settings ?? DEFAULT_SETTINGS
  const pending = liveRequest(state?.pendingRequest ?? null, at.getTime())
  const streak = todayStreak(state, outbox, today)
  return {
    childId: child?.id ?? '',
    name: child?.nickname ?? '',
    avatar: asAvatar(child?.avatar),
    stars: child?.stars ?? 0,
    questsDone: child?.quests_done ?? 0,
    balanceSeconds: balance,
    earnedTodaySeconds: earnedToday,
    settings,
    subjects: sanitizeSubjects(settings.subjects),
    videos: child?.videos ?? [],
    lessons: state?.lessons ?? [],
    locked: child?.locked ?? false,
    lockedUntil: child?.locked_until ?? null,
    schedule,
    holidays: child?.holidays ?? [],
    timeZone,
    parentName: state?.parentName ?? 'your grown-up',
    playState: kidPlayState({
      schedule,
      holidays: child?.holidays ?? [],
      locked: child?.locked ?? false,
      lockedUntil: child?.locked_until ?? null,
      balanceSeconds: balance,
      now: at,
      timeZone,
      playCapMinutes: child?.play_cap_minutes ?? null,
      serverPlay: state?.serverPlay ?? null,
      played: state?.played ?? null,
    }),
    streakDays: streak.days,
    streakWeek: today
      ? streakWeek({ today, streakDays: streak.days, schoolDays: schedule.schoolDays, passDays: state?.passDays ?? [], passedToday: streak.passedToday, holidays: child?.holidays ?? [] })
      : [],
    wordList: child?.word_list ?? [],
    pendingRequest: pending?.status === 'pending' ? pending : null,
    lastRequest: liveRequest(state?.lastRequest ?? null, at.getTime()),
    requestsToday: state?.requestsToday ?? 0,
    serverOffsetMs: offset,
    pendingQuests: outbox.quests.length,
    passedToday: streak.passedToday,
    jarEvents: state?.jarEvents ?? [],
    features: state?.features ?? [],
  }
}

/**
 * Today's streak as the child should see it (child critique N8). A pass the server already counted is in
 * `passDays` (and in its `streak_days`). A pass still waiting in the outbox lights today's dot and adds
 * one to the server's count, which can't include it yet.
 */
export function todayStreak(state: KidSnapshot | null, outbox: Outbox, today: string): { days: number; passedToday: boolean } {
  const days = state?.streakDays ?? 0
  if (!state || !today) return { days, passedToday: false }
  const synced = state.passDays.includes(today)
  const settings = state.child.settings
  const queued = outbox.quests.some((q) => q.day === today && questPassed(q.correct, q.total, settings))
  return { days: queued && !synced ? days + 1 : days, passedToday: synced || queued }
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

interface StartJson {
  readonly quest_id: string
  readonly total: number
}

async function startQuest(core: Core, subject: string, lessonId: string | null): Promise<QuestStart> {
  const fallback = core.state()?.child.settings.questionsPerQuest ?? DEFAULT_SETTINGS.questionsPerQuest
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { questId: null, total: fallback, notice: OFFLINE_NOTICE }
  const res = await core.deps.rpc<StartJson>('start_quest', { p_subject: subject, p_lesson: lessonId })
  if (res.ok && typeof res.data?.quest_id === 'string' && res.data.quest_id) {
    core.net.online = true
    return { questId: res.data.quest_id, total: clampInt(res.data.total, 1, 20, fallback), notice: null }
  }
  if (res.ok) return { questId: null, total: fallback, notice: NOT_COUNTED_NOTICE }
  core.fail(res)
  const code = codeFrom(res)
  if (code === 'bedtime' || code === 'subject_off') return { questId: null, total: fallback, notice: null, blocked: code }
  const notice = code === 'rate_limited' ? TOO_BUSY_NOTICE : code === null ? OFFLINE_NOTICE : NOT_COUNTED_NOTICE
  return { questId: null, total: fallback, notice }
}

async function requestTime(core: Core, minutes: 5 | 10 | 15, reason: RequestReason): Promise<AskResult> {
  const res = await core.deps.rpc<unknown>('request_time', { p_minutes: minutes, p_reason: reason })
  if (!res.ok) {
    core.fail(res)
    const code = codeFrom(res)
    if (code === 'not_now' || code === 'daily_limit') return { ok: false, code, error: res.error }
    return { ok: false, code: code === null ? 'offline' : 'error', error: res.error }
  }
  const request = sanitizeRequest(res.data)
  if (!request) return { ok: false, code: 'error', error: 'Couldn’t send. Try again.' }
  core.net.online = true
  const state = core.state()
  if (state) {
    const isNew = state.pendingRequest?.id !== request.id && state.lastRequest?.id !== request.id
    core.setState({ ...state, pendingRequest: request, lastRequest: request, requestsToday: state.requestsToday + (isNew ? 1 : 0) })
  }
  return { ok: true, request }
}

async function cancelRequest(core: Core, id: string): Promise<boolean> {
  const res = await core.deps.rpc<unknown>('cancel_request', { p_id: id })
  if (!res.ok) {
    core.fail(res)
    const code = codeFrom(res)
    if (code === null || code === 'auth' || code === 'rate_limited') return false
  }
  const state = core.state()
  if (state && state.pendingRequest?.id === id) {
    const cancelled: TimeRequest = { ...state.pendingRequest, status: 'cancelled' }
    core.setState({ ...state, pendingRequest: null, lastRequest: cancelled })
  }
  return true
}

const REMOTE_FIELDS = [
  'nickname',
  'avatar',
  'settings',
  'videos',
  'balance_seconds',
  'stars',
  'quests_done',
  'locked',
  'locked_until',
  'schedule',
  'word_list',
  'play_cap_minutes',
  'holidays',
] as const

function differsFromCache(state: KidSnapshot | null, row: unknown): boolean {
  const incoming = sanitizeChild(row)
  if (!incoming) return false
  if (!state) return true
  return REMOTE_FIELDS.some((key) => JSON.stringify(incoming[key]) !== JSON.stringify(state.child[key]))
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
  const thenNotify = <T>(work: Promise<T>): Promise<T> =>
    work.then((v) => {
      notify()
      return v
    })

  return {
    model: () => buildModel(core.state(), core.outbox(), deps.now()),
    hasData: () => core.state() !== null,
    status: () => ({ online: core.net.online, lastSyncAt: core.net.lastSyncAt, pendingQuests: core.outbox().quests.length, pendingSpend: unsentSpend(core.outbox()), authLost: core.net.authLost }),
    startQuest: (subject, lessonId) => startQuest(core, subject, lessonId),
    spend: (seconds, kind, ref) => queueSpend(core, seconds, kind ?? null, ref ?? null),

    completeQuest(result: QuestResult) {
      const token = result.questId
      if (!token) return Promise.resolve(localOutcome(result, core.state(), { unrewarded: true }))
      const state = core.state()
      const day = state ? snapshotDay(state, deps.now()) : undefined
      const item: QueuedQuest = { id: token, subject: result.subject, correct: result.correct, total: result.total, lesson: result.lessonId, detail: result.detail ?? null, ...(day ? { day } : {}) }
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
    requestTime: (minutes, reason) => thenNotify(serial(() => requestTime(core, minutes, reason))),
    cancelRequest: (id) => thenNotify(serial(() => cancelRequest(core, id))),
    isRemoteChange: (row) => differsFromCache(core.state(), row),
    clearAuthLost: () => core.authOk(),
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
