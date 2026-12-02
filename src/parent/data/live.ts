/**
 * Realtime signals for the parent app (API.md 6): children UPDATE, time_requests INSERT/UPDATE,
 * activity_events INSERT, devices INSERT and DELETE (never UPDATE: last_seen would flood).
 * Payloads are only signals; callers refetch the read models. A failure never blocks the UI.
 */
import { supabase } from '../../shared/backend'

export type LiveTopic = 'children' | 'requests' | 'activity' | 'devices'

export interface LiveHandle {
  stop(): void
}

const DEBOUNCE_MS = 250
let channelSeq = 0

type ChangeEvent = 'INSERT' | 'UPDATE' | 'DELETE'

const BINDINGS: ReadonlyArray<[string, ChangeEvent, LiveTopic]> = [
  ['children', 'UPDATE', 'children'],
  ['time_requests', 'INSERT', 'requests'],
  ['time_requests', 'UPDATE', 'requests'],
  ['activity_events', 'INSERT', 'activity'],
  ['devices', 'INSERT', 'devices'],
  ['devices', 'DELETE', 'devices'],
]

/**
 * Subscribe once per signed-in session. `onChange` gets the set of topics that changed in the last
 * 250 ms; `onStatus` reports whether the socket is live.
 */
export function subscribeFamily(onChange: (topics: ReadonlySet<LiveTopic>) => void, onStatus: (live: boolean) => void): LiveHandle {
  const db = supabase()
  if (!db || typeof db.channel !== 'function') {
    onStatus(false)
    return { stop: () => undefined }
  }
  let pending = new Set<LiveTopic>()
  let timer = 0
  let stopped = false
  const flush = () => {
    timer = 0
    const topics = pending
    pending = new Set()
    if (!stopped && topics.size) onChange(topics)
  }
  const signal = (topic: LiveTopic) => {
    pending.add(topic)
    if (!timer) timer = window.setTimeout(flush, DEBOUNCE_MS)
  }
  try {
    let channel = db.channel(`family-${++channelSeq}`)
    for (const [table, event, topic] of BINDINGS) {
      channel = channel.on('postgres_changes' as never, { event, schema: 'public', table } as never, () => signal(topic))
    }
    channel.subscribe((status: string) => {
      if (!stopped) onStatus(status === 'SUBSCRIBED')
    })
    return {
      stop() {
        stopped = true
        window.clearTimeout(timer)
        try {
          void db.removeChannel(channel)
        } catch {
          /* already closed */
        }
      },
    }
  } catch {
    onStatus(false)
    return { stop: () => undefined }
  }
}
