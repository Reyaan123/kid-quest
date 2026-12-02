/**
 * Demo runtime for the browser: one store per page, one fake supabase client per app, and the helpers the demo
 * strip needs (who this device is, switch child, reset). `src/shared/backend.ts` is the only intended importer.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { asSupabase, createDemoClient, type DemoClient } from './client'
import { randomUuid } from './ids'
import { createDemoStore, type DemoStore } from './store'
import type { AppKey, DemoDoc } from './types'

export { createDemoClient, type DemoClient } from './client'
export { createDemoStore, memoryStorage, DEMO_DOC_KEY, DEMO_CHANNEL_NAME, type DemoStore, type StorageLike } from './store'
export { createSeed, demoIds, DEMO_SEED } from './seed'

let store: DemoStore | null = null
const clients = new Map<AppKey, DemoClient>()

function reload(): void {
  try {
    if (typeof location !== 'undefined') location.reload()
  } catch {
    /* not in a browser */
  }
}

export function demoStore(): DemoStore {
  if (!store) {
    store = createDemoStore()
    // "Reset" in any tab regenerates the document and reloads every tab of the demo.
    store.onReset(reload)
  }
  return store
}

export function demoClient(app: AppKey): SupabaseClient {
  let c = clients.get(app)
  if (!c) {
    c = createDemoClient({ store: demoStore(), app })
    clients.set(app, c)
  }
  return asSupabase(c)
}

export interface DemoChildInfo {
  readonly id: string
  readonly nickname: string
  readonly avatar: string
  /** The seeded device of this child (what "Use demo child" signs the kid app in as). */
  readonly deviceLabel: string | null
}

export interface DemoFamily {
  readonly parentName: string
  readonly children: readonly DemoChildInfo[]
  /** The child the kid app's session is paired to, if any. */
  readonly kidChildId: string | null
}

function familyOf(doc: DemoDoc): DemoFamily {
  const parent = doc.tables.profiles.find((p) => p.id === doc.sessions.grownup)
    ?? doc.tables.profiles.find((p) => doc.tables.children.some((c) => c.owner_id === p.id))
  const children = doc.tables.children
    .filter((c) => !parent || c.owner_id === parent.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((c) => ({
      id: c.id, nickname: c.nickname, avatar: c.avatar,
      deviceLabel: doc.tables.devices.filter((d) => d.child_id === c.id).sort((a, b) => a.paired_at.localeCompare(b.paired_at))[0]?.label ?? null,
    }))
  const kidChildId = doc.tables.devices.find((d) => d.user_id === doc.sessions.kid)?.child_id ?? null
  return { parentName: parent?.display_name ?? 'Alex', children, kidChildId }
}

export function demoFamily(s: DemoStore = demoStore()): DemoFamily {
  return familyOf(s.read())
}

/**
 * Sign the kid app in as `childId`'s device (the seeded one, or a new "Demo device" when the child has none).
 * Returns false for an unknown child.
 */
export async function useDemoChild(childId: string, s: DemoStore = demoStore()): Promise<boolean> {
  const uid = s.transact((doc) => {
    if (!doc.tables.children.some((c) => c.id === childId)) return null
    const existing = doc.tables.devices.filter((d) => d.child_id === childId).sort((a, b) => a.paired_at.localeCompare(b.paired_at))[0]
    if (existing) return existing.user_id
    const now = new Date(s.now()).toISOString()
    const id = randomUuid()
    doc.users.push({ id, email: null, is_anonymous: true, user_metadata: {}, created_at: now })
    doc.tables.devices.push({ user_id: id, child_id: childId, label: 'Demo device', paired_at: now, last_seen: now })
    doc.seq.activity_events += 1
    doc.tables.activity_events.push({
      id: doc.seq.activity_events, child_id: childId, at: now, ended_at: null, kind: 'device_linked', actor: 'system', actor_id: null,
      data: { label: 'Demo device' },
    })
    return id
  })
  if (uid === null) return false
  const kid = clients.get('kid')
  if (kid && s === store) kid.auth._signInAs(uid)
  else s.transact((doc) => { doc.sessions.kid = uid })
  return true
}

/** Regenerate the sample family and reload every open demo tab. */
export function resetDemo(s: DemoStore = demoStore()): void {
  s.reset()
}
