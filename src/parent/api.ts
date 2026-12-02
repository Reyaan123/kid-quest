/** Family data: children, devices, activity, pairing, classes joined. Everything returns Result<T>. */
import { attempt, rpc, supabase, type ChildRow, type Result } from '../shared/backend'
import { DEFAULT_SETTINGS } from '../logic/store'
import type { Settings, Video } from '../logic/types'
import type { AssignmentRow, ClassRow, DeviceRow, Profile, QuestLogRow } from './types'
import type { LessonStatus } from './draft'

export const getProfile = (id: string): Promise<Result<Profile | null>> =>
  attempt<Profile | null>((db) => db.from('profiles').select('id, display_name').eq('id', id).maybeSingle())

export const saveDisplayName = (id: string, name: string): Promise<Result<unknown>> =>
  attempt((db) => db.from('profiles').update({ display_name: name }).eq('id', id).select())

export const listChildren = (): Promise<Result<ChildRow[]>> =>
  attempt<ChildRow[]>((db) => db.from('children').select('*').order('nickname'))

export const getChild = (id: string): Promise<Result<ChildRow>> =>
  attempt<ChildRow>((db) => db.from('children').select('*').eq('id', id).single())

export const createChild = (ownerId: string, nickname: string, avatar: string): Promise<Result<ChildRow>> =>
  attempt<ChildRow>((db) =>
    db.from('children').insert({ owner_id: ownerId, nickname, avatar, settings: DEFAULT_SETTINGS }).select().single(),
  )

export interface ChildPatch {
  readonly settings?: Settings
  readonly videos?: readonly Video[]
  readonly locked?: boolean
}

export const updateChild = (id: string, patch: ChildPatch): Promise<Result<ChildRow>> =>
  attempt<ChildRow>((db) => db.from('children').update(patch).eq('id', id).select().single())

export const deleteChild = (id: string): Promise<Result<unknown>> =>
  attempt((db) => db.from('children').delete().eq('id', id))

export const addBonus = (child: string, minutes: number): Promise<Result<number>> =>
  rpc<number>('add_bonus', { p_child: child, p_minutes: minutes })

export async function createPairingCode(child: string): Promise<Result<string>> {
  const r = await rpc<{ code?: string } | string>('create_pairing_code', { p_child: child })
  if (!r.ok) return r
  const code = typeof r.data === 'string' ? r.data : r.data?.code
  return code ? { ok: true, data: code } : { ok: false, error: 'Could not make a code. Please try again.' }
}

export async function joinClass(code: string, child: string): Promise<Result<{ class_id: string; name: string }>> {
  const r = await rpc<{ class_id: string; name: string } | null>('join_class', { p_code: code, p_child: child })
  if (!r.ok) return r
  return r.data ? { ok: true, data: r.data } : { ok: false, error: 'That class code didn’t work. Check it and try again.' }
}

export const listDevices = (child: string): Promise<Result<DeviceRow[]>> =>
  attempt<DeviceRow[]>((db) =>
    db.from('devices').select('user_id, label, paired_at, last_seen').eq('child_id', child).order('paired_at', { ascending: false }),
  )

export const unlinkDevice = (userId: string): Promise<Result<unknown>> =>
  attempt((db) => db.from('devices').delete().eq('user_id', userId))

export const listQuestLog = (child: string, limit = 8): Promise<Result<QuestLogRow[]>> =>
  attempt<QuestLogRow[]>((db) =>
    db.from('quest_log').select('id, subject, correct, total, seconds_awarded, created_at').eq('child_id', child)
      .order('created_at', { ascending: false }).limit(limit),
  )

export async function listChildClasses(child: string): Promise<Result<ClassRow[]>> {
  const r = await attempt<{ classes: ClassRow | ClassRow[] | null }[]>((db) =>
    db.from('class_members').select('classes(id, name, join_code)').eq('child_id', child),
  )
  if (!r.ok) return r
  const rows = r.data.flatMap((m) => (Array.isArray(m.classes) ? m.classes : m.classes ? [m.classes] : []))
  return { ok: true, data: rows }
}

/** PostgREST may type an embedded row as one object or an array. */
type Rel<T> = T | T[] | null
const one = <T>(rel: Rel<T>): T | null => (Array.isArray(rel) ? (rel[0] ?? null) : rel)

interface RawAssignment {
  id: string
  lesson_id: string
  class_id: string | null
  child_id: string | null
  lessons: Rel<{ title: string; status: LessonStatus }>
  classes: Rel<{ name: string }>
  children: Rel<{ nickname: string }>
}

const ASSIGNMENT_COLUMNS = 'id, lesson_id, class_id, child_id, lessons(title, status), classes(name), children(nickname)'

function toAssignment(raw: RawAssignment): AssignmentRow {
  const lesson = one(raw.lessons)
  return {
    id: raw.id,
    lesson_id: raw.lesson_id,
    lesson_title: lesson?.title ?? 'Lesson',
    lesson_status: lesson?.status ?? 'draft',
    class_id: raw.class_id,
    child_id: raw.child_id,
    target_name: one(raw.classes)?.name ?? one(raw.children)?.nickname ?? (raw.class_id ? 'A class' : 'A student'),
  }
}

export type AssignmentFilter = { lesson: string } | { child: string } | { cls: string }

export async function listAssignments(filter: AssignmentFilter): Promise<Result<AssignmentRow[]>> {
  const r = await attempt<RawAssignment[]>((db) => {
    const q = db.from('assignments').select(ASSIGNMENT_COLUMNS).order('created_at', { ascending: false })
    if ('lesson' in filter) return q.eq('lesson_id', filter.lesson)
    if ('child' in filter) return q.eq('child_id', filter.child)
    return q.eq('class_id', filter.cls)
  })
  return r.ok ? { ok: true, data: r.data.map(toAssignment) } : r
}

export const removeAssignment = (id: string): Promise<Result<unknown>> =>
  attempt((db) => db.from('assignments').delete().eq('id', id))

export async function currentUser(): Promise<{ id: string; email: string; anonymous: boolean } | null> {
  const db = supabase()
  if (!db) return null
  const { data } = await db.auth.getSession()
  const user = data.session?.user
  return user ? { id: user.id, email: user.email ?? '', anonymous: user.is_anonymous === true } : null
}

let subscriptionCount = 0

/**
 * Live updates of one child row (time bank, locked flag). Returns an unsubscribe function.
 * Realtime is optional: if it can't start, the page still works from its own reads.
 */
export function subscribeChild(id: string, onRow: (row: Partial<ChildRow>) => void): () => void {
  try {
    const db = supabase()
    if (!db) return () => undefined
    const channel = db
      .channel(`child-${id}-${++subscriptionCount}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'children', filter: `id=eq.${id}` }, (payload) =>
        onRow(payload.new as Partial<ChildRow>),
      )
      .subscribe()
    return () => {
      try {
        void db.removeChannel(channel)
      } catch {
        /* already closed */
      }
    }
  } catch {
    return () => undefined
  }
}
