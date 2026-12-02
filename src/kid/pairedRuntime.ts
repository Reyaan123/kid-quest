/** Wires the paired store to the real world: Supabase, realtime, timers, focus. */
import { rpc, supabase } from '../shared/backend'
import { newId } from './ids'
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

export function startPairedStore(childId: string, onUnpaired: () => void): PairedStore {
  const store = createPairedStore({
    rpc,
    storage: window.localStorage,
    now: () => new Date(),
    newId,
    childId,
    onUnpaired,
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

  const refreshTimer = window.setInterval(refresh, REFRESH_EVERY_MS)
  const flushTimer = window.setInterval(() => void store.flush(), FLUSH_EVERY_MS)
  window.addEventListener('focus', refresh)
  window.addEventListener('online', refresh)
  document.addEventListener('visibilitychange', onVisible)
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
      stopListening()
      stop()
    },
  }
}
