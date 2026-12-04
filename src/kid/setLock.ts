/**
 * One live practice set per child on this browser (child critique N1, the two-tab answer key).
 *
 * The tab running a set holds a lock in localStorage (`mj.setLock.<child>`, refreshed every few seconds)
 * and answers "is it yours?" on a BroadcastChannel. A second tab that wants to start a set asks first:
 * when the owner answers, the set is live, so this tab must not deal it (or carry its questions over).
 * The child can move the set here, which tells the owner to end it ("This set moved to another screen").
 *
 * A live owner answers on the channel. An owner that doesn't answer but whose lock is fresh may be frozen
 * in the background (iOS freezes hidden tabs), so that counts as open too: the child can still move the
 * set here. Two tabs starting at the same moment both write the lock; each reads it back a moment later
 * and only the last writer keeps going (`claimSetLock`). The server's `one_open_quest` (quest_replaced)
 * closes the same hole for the award itself.
 */
import { PAGE_TOKEN } from './stoppedSet'

export const lockKey = (childId: string): string => `mj.setLock.${childId}`
export const CHANNEL_NAME = 'mj.set'
/** The owner refreshes its lock this often. */
export const HEARTBEAT_MS = 2_000
/** Without BroadcastChannel, a lock younger than this counts as live. */
export const STALE_MS = 8_000
/** How long a probe waits for the owner to answer. */
export const PROBE_MS = 350

interface LockRecord {
  readonly owner: string
  readonly at: number
}

type Message =
  | { readonly type: 'ping'; readonly child: string; readonly from: string }
  | { readonly type: 'pong'; readonly child: string; readonly owner: string }
  | { readonly type: 'take'; readonly child: string; readonly from: string }
  | { readonly type: 'released'; readonly child: string; readonly owner: string }

/** The parts of the browser this module needs, so it can be tested without one. */
export interface LockEnv {
  readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  readonly now: () => number
  /** null when BroadcastChannel is not available. */
  readonly channel: () => ChannelLike | null
  readonly token: string
}

export interface ChannelLike {
  postMessage(message: unknown): void
  addEventListener(type: 'message', fn: (e: MessageEvent) => void): void
  removeEventListener(type: 'message', fn: (e: MessageEvent) => void): void
  close(): void
}

/** A BroadcastChannel, or null where there is none or it can't be opened (opaque origins, some webviews). */
function openChannel(): ChannelLike | null {
  if (typeof BroadcastChannel !== 'function') return null
  try {
    return new BroadcastChannel(CHANNEL_NAME) as ChannelLike
  } catch {
    return null
  }
}

export function browserLockEnv(): LockEnv {
  return {
    storage: window.localStorage,
    now: () => Date.now(),
    channel: openChannel,
    token: PAGE_TOKEN,
  }
}

/** Open and close a channel once, to learn whether messages can be used at all. */
function hasChannel(env: LockEnv): boolean {
  const c = env.channel()
  if (!c) return false
  c.close()
  return true
}

const isFresh = (env: LockEnv, lock: LockRecord | null, owner: string): boolean => lock?.owner === owner && env.now() - lock.at < STALE_MS

function isMessage(raw: unknown): raw is Message {
  if (typeof raw !== 'object' || raw === null) return false
  const m = raw as Record<string, unknown>
  return typeof m.type === 'string' && typeof m.child === 'string'
}

export function readLock(env: LockEnv, childId: string): LockRecord | null {
  try {
    const raw: unknown = JSON.parse(env.storage.getItem(lockKey(childId)) ?? 'null')
    if (typeof raw !== 'object' || raw === null) return null
    const r = raw as Record<string, unknown>
    return typeof r.owner === 'string' && typeof r.at === 'number' ? { owner: r.owner, at: r.at } : null
  } catch {
    return null
  }
}

function writeLock(env: LockEnv, childId: string): void {
  try {
    env.storage.setItem(lockKey(childId), JSON.stringify({ owner: env.token, at: env.now() }))
  } catch {
    /* blocked storage: the server's one_open_quest still guards the award */
  }
}

function clearLock(env: LockEnv, childId: string): void {
  try {
    if (readLock(env, childId)?.owner === env.token) env.storage.removeItem(lockKey(childId))
  } catch {
    /* nothing to clear */
  }
}

/** Wait up to `ms` for a message that `match` accepts. Resolves false on timeout or with no channel. */
function waitFor(env: LockEnv, send: Message, match: (m: Message) => boolean, ms: number): Promise<boolean> {
  const channel = env.channel()
  if (!channel) return Promise.resolve(false)
  return new Promise((resolve) => {
    const done = (value: boolean) => {
      clearTimeout(timer)
      channel.removeEventListener('message', onMessage)
      channel.close()
      resolve(value)
    }
    const onMessage = (e: MessageEvent) => {
      if (isMessage(e.data) && match(e.data)) done(true)
    }
    const timer = setTimeout(() => done(false), ms)
    channel.addEventListener('message', onMessage)
    try {
      channel.postMessage(send)
    } catch {
      done(false)
    }
  })
}

/**
 * Is a set for this child running in another tab right now? `owner` narrows the question to one tab
 * (the saved owner of an open set). True when that tab answers, or when its lock is still fresh (no
 * channel, or a frozen background tab that can't answer yet).
 */
export async function setOpenElsewhere(env: LockEnv, childId: string, owner?: string): Promise<boolean> {
  const lock = readLock(env, childId)
  const target = owner ?? lock?.owner
  if (!target || target === env.token) return false
  if (!hasChannel(env)) return isFresh(env, lock, target)
  const answered = await waitFor(env, { type: 'ping', child: childId, from: env.token }, (m) => m.type === 'pong' && m.child === childId && m.owner === target, PROBE_MS)
  return answered || isFresh(env, readLock(env, childId), target)
}

/** Ask the tab holding the set to end it, and wait (briefly) until it has saved and let go. */
export async function takeSetOver(env: LockEnv, childId: string): Promise<void> {
  const owner = readLock(env, childId)?.owner
  if (!owner || owner === env.token) return
  await waitFor(env, { type: 'take', child: childId, from: env.token }, (m) => m.type === 'released' && m.child === childId && m.owner === owner, PROBE_MS * 2)
}

export interface HeldLock {
  release(): void
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Take the lock for a new set. Two tabs that start at the same moment both write it; each reads it back
 * a moment later (before any heartbeat) and only the last writer keeps it. Null: another tab won.
 */
export async function claimSetLock(env: LockEnv, childId: string, onTaken: () => void): Promise<HeldLock | null> {
  const held = holdSetLock(env, childId, onTaken)
  await pause(PROBE_MS)
  if (readLock(env, childId)?.owner === env.token) return held
  held.release()
  return null
}

/**
 * Hold the lock while a set runs: refresh it, answer probes, and call `onTaken` when another tab moves
 * the set there (after which the lock is let go and `released` is announced once the caller saved).
 */
export function holdSetLock(env: LockEnv, childId: string, onTaken: () => void): HeldLock {
  writeLock(env, childId)
  const channel = env.channel()
  let held = true
  /** Another tab owns the lock now (it took the set while this one was frozen, or won a claim). */
  const lostTo = (): boolean => {
    const cur = readLock(env, childId)
    return cur !== null && cur.owner !== env.token && env.now() - cur.at < STALE_MS
  }
  const timer = setInterval(() => {
    if (!held) return
    if (lostTo()) lose(false)
    else writeLock(env, childId)
  }, HEARTBEAT_MS)
  // Closing or reloading the tab lets go at once, so the next page never waits for the lock to go stale.
  // A page kept in the back-forward cache takes it back when it returns, unless another tab has it now.
  const page = typeof window === 'undefined' ? null : window
  const onPageHide = () => {
    if (held) clearLock(env, childId)
  }
  const onPageShow = (e: PageTransitionEvent) => {
    if (!held || !e.persisted) return
    if (lostTo()) lose(false)
    else writeLock(env, childId)
  }
  page?.addEventListener('pagehide', onPageHide)
  page?.addEventListener('pageshow', onPageShow)
  const stop = () => {
    held = false
    clearInterval(timer)
    page?.removeEventListener('pagehide', onPageHide)
    page?.removeEventListener('pageshow', onPageShow)
  }
  const closeChannel = () => {
    channel?.removeEventListener('message', onMessage)
    channel?.close()
  }
  const post = (m: Message) => {
    try {
      channel?.postMessage(m)
    } catch {
      /* a closed channel: the other tab falls back to its timeout */
    }
  }
  const release = () => {
    if (!held) return
    stop()
    clearLock(env, childId)
    closeChannel()
  }
  /**
   * Let go first (a release() from inside onTaken is then a no-op), let the caller save the set as left,
   * and only then (when asked) tell the other tab it may deal its own set.
   */
  function lose(announce: boolean): void {
    stop()
    clearLock(env, childId)
    try {
      onTaken()
    } finally {
      if (announce) post({ type: 'released', child: childId, owner: env.token })
      closeChannel()
    }
  }
  function onMessage(e: MessageEvent): void {
    if (!held || !isMessage(e.data) || e.data.child !== childId) return
    if (e.data.type === 'ping') post({ type: 'pong', child: childId, owner: env.token })
    else if (e.data.type === 'take' && e.data.from !== env.token) lose(true)
  }
  channel?.addEventListener('message', onMessage)
  return { release }
}
