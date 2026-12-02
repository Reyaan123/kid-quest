/** Test helpers for the demo backend (imported only by *.test.ts). */
import { createDemoClient, type DemoClient } from './client'
import { demoIds, type DemoIds } from './seed'
import { createDemoStore, memoryStorage, type BusLike, type StorageLike } from './store'
import type { DemoDoc } from './types'

/** Wed 2 Dec 2026 15:30 in Los Angeles (Maya's schedule off, Theo's on and inside his play window). */
export const T0 = Date.parse('2026-12-02T23:30:00.000Z')
export const LA = 'America/Los_Angeles'

export interface Harness {
  readonly ids: DemoIds
  readonly parent: DemoClient
  readonly kid: DemoClient
  readonly storage: StorageLike
  now(): number
  setNow(t: number): void
  advance(ms: number): void
  doc(): DemoDoc
  mutate(fn: (doc: DemoDoc) => void): void
}

export function harness(options: { now?: number; tz?: string; storage?: StorageLike; bus?: BusLike | null } = {}): Harness {
  let now = options.now ?? T0
  const storage = options.storage ?? memoryStorage()
  const store = createDemoStore({ storage, now: () => now, timeZone: () => options.tz ?? LA, bus: options.bus ?? null })
  let n = 0
  const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
  return {
    ids: demoIds(),
    parent: createDemoClient({ store, app: 'grownup', newId }),
    kid: createDemoClient({ store, app: 'kid', newId: () => `10000000-0000-4000-8000-${String(++n).padStart(12, '0')}` }),
    storage,
    now: () => now,
    setNow: (t) => {
      now = t
    },
    advance: (ms) => {
      now += ms
    },
    doc: () => store.read(),
    mutate: (fn) => store.transact(fn),
  }
}

/** The last element (Array.prototype.at is past the ES2020 lib). */
export const last = <T>(list: readonly T[]): T | undefined => list[list.length - 1]

/** Settle queued timers: realtime hops (bus, then listeners) and auth notifications each use a 0 ms timeout. */
export async function flush(rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 1))
}

/** A test-local BroadcastChannel: every bus in the same network hears the others (never itself). */
export function busNetwork() {
  const members = new Set<BusLike>()
  return () => {
    const bus: BusLike = {
      onmessage: null,
      postMessage(message) {
        const copy = JSON.parse(JSON.stringify(message)) as unknown
        for (const m of members) if (m !== bus) setTimeout(() => m.onmessage?.({ data: copy }), 0)
      },
      close() {
        members.delete(bus)
      },
    }
    members.add(bus)
    return bus
  }
}
