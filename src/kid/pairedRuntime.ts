/** Wires the paired store to the real world: Supabase, realtime, timers, focus. */
import { rpc, supabase } from '../shared/backend'
import { newId } from './ids'
import { createPairedStore, type PairedStore } from './sync'

const REFRESH_EVERY_MS = 60_000
const FLUSH_EVERY_MS = 15_000
/** Focus, visibility, "online" and the timer can all fire together; run at most one refresh per window. */
const MIN_AUTO_REFRESH_MS = 5_000

let storeCounter = 0

/** Listen for changes to this child's row. Realtime is a nicety: any failure here must not stop the app. */
function listenForChanges(store: PairedStore, childId: string): () => void {
  try {
    const db = supabase()
    if (!db) return () => undefined
    const channel = db
      .channel(`kid-${childId}-${++storeCounter}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'children', filter: `id=eq.${childId}` }, (payload) => {
        if (store.isRemoteChange(payload.new)) void store.pull()
      })
      .subscribe()
    return () => {
      try {
        void db.removeChannel(channel)
      } catch {
        /* already gone */
      }
    }
  } catch {
    return () => undefined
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
