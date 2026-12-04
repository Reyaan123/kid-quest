/** Wires the paired store to the real world: Supabase, realtime, timers, focus. */
import { rpc, supabase } from '../shared/backend'
import { newId } from './ids'
import { report } from './errors'
import { createPairedStore, type PairedStore } from './sync'

const REFRESH_EVERY_MS = 60_000
/** Spend batches go out about every 30 s while playing (API 4.4). */
const FLUSH_EVERY_MS = 30_000
/** Focus, visibility, "online" and the timer can all fire together; run at most one refresh per window. */
const MIN_AUTO_REFRESH_MS = 5_000
/** Realtime payloads are only a signal: debounce, then pull kid_state (API 6). */
const PULL_DEBOUNCE_MS = 250

let storeCounter = 0

type Db = NonNullable<ReturnType<typeof supabase>>

/** Listen for this child's row and its time requests. Realtime is a nicety: any failure here must not stop the app. */
function listenForChanges(store: PairedStore, childId: string): () => void {
  let db: Db | null = null
  let timer = 0
  const pullSoon = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void store.pull(), PULL_DEBOUNCE_MS)
  }
  try {
    db = supabase()
    if (!db) return () => undefined
    const channel = db
      .channel(`kid-${childId}-${++storeCounter}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'children', filter: `id=eq.${childId}` }, (payload) => {
        if (store.isRemoteChange(payload.new)) pullSoon()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'time_requests', filter: `child_id=eq.${childId}` }, pullSoon)
      .subscribe()
    const client = db
    return () => {
      window.clearTimeout(timer)
      try {
        void client.removeChannel(channel)
      } catch {
        /* already gone */
      }
    }
  } catch {
    return () => window.clearTimeout(timer)
  }
}

/**
 * The session is gone or refused (engineering critique 2). Try one refresh; if there is no session to
 * refresh, or the refresh fails, the device has to be linked again.
 */
type Recovery = 'ok' | 'lost' | 'retry'

/** A definite "this session is gone" from GoTrue, as opposed to a network hiccup while refreshing. */
const DEFINITE = /refresh.?token|not found|invalid|revoked|session.*missing|expired/i

async function recoverSession(): Promise<Recovery> {
  const db = supabase()
  if (!db) return 'lost'
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'retry'
  try {
    const { data } = await db.auth.getSession()
    if (!data.session) return 'lost'
    const refreshed = await db.auth.refreshSession()
    if (!refreshed.error && refreshed.data.session) return 'ok'
    const err = refreshed.error as { status?: number; message?: string } | null
    const status = err?.status ?? 0
    return status === 400 || status === 401 || status === 403 || DEFINITE.test(err?.message ?? '') ? 'lost' : 'retry'
  } catch (err) {
    report('auth', err)
    return 'retry'
  }
}

export interface PairedHooks {
  /** The anonymous user that paired this device, when known. */
  readonly userId?: string | null
  /** The server no longer knows this device (two `not_paired` answers in a row with the paired session). */
  readonly onUnpaired: () => void
  /** The session can't be recovered, or belongs to another user: show the link screen with a "link again" notice. */
  readonly onRelink: () => void
  /** A `kid_state` pull succeeded. */
  readonly onSynced?: () => void
}

/** The current session's user id (null: no session). Throws when it can't be read, which counts as unknown. */
async function sessionUserId(): Promise<string | null> {
  const db = supabase()
  if (!db) return null
  const { data } = await db.auth.getSession()
  return data.session?.user.id ?? null
}

export function startPairedStore(childId: string, hooks: PairedHooks): PairedStore {
  let recovering = false
  const store: PairedStore = createPairedStore({
    rpc,
    storage: window.localStorage,
    now: () => new Date(),
    newId,
    childId,
    onUnpaired: hooks.onUnpaired,
    sessionUserId,
    pairedUserId: hooks.userId ?? null,
    onSessionMismatch: hooks.onRelink,
    onSynced: hooks.onSynced,
    onAuthLost() {
      if (recovering) return
      recovering = true
      void recoverSession().then((result) => {
        recovering = false
        if (result === 'lost') return hooks.onRelink()
        // A network hiccup: keep everything (the outbox too) and try again on the next sync.
        store.clearAuthLost()
        if (result === 'retry') return
        store
          .refresh()
          .then(() => {
            const s = store.status()
            if (s.authLost && s.online !== false) hooks.onRelink()
          })
          .catch((err: unknown) => report('auth-refresh', err))
      })
    },
  })
  let lastAuto = 0
  const refresh = () => {
    const at = Date.now()
    if (at - lastAuto < MIN_AUTO_REFRESH_MS) return
    lastAuto = at
    store.refresh().catch(() => undefined)
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') refresh()
    else void store.flush()
  }
  // A page restored from the back-forward cache corrects its clock and jar at once (child critique N23).
  const onPageShow = (e: PageTransitionEvent) => {
    if (!e.persisted) return
    lastAuto = 0
    refresh()
  }

  const refreshTimer = window.setInterval(refresh, REFRESH_EVERY_MS)
  const flushTimer = window.setInterval(() => void store.flush(), FLUSH_EVERY_MS)
  window.addEventListener('focus', refresh)
  window.addEventListener('online', refresh)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('pageshow', onPageShow)
  const stopListening = listenForChanges(store, childId)

  const stop = store.stop
  return {
    ...store,
    stop() {
      window.clearInterval(refreshTimer)
      window.clearInterval(flushTimer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onPageShow)
      stopListening()
      stop()
    },
  }
}
