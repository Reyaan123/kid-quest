/** Who is calling, and the row-level-security helper functions of the init migration. */
import { browserTimeZone, isoTs } from './time'
import { raise, type ActivityRow, type DemoDoc, type JsonObject } from './types'

/** One backend call: the document being changed, the caller and the clock. */
export interface Ctx {
  readonly doc: DemoDoc
  readonly uid: string | null
  readonly now: number
  readonly newId: () => string
}

export const isAnon = (ctx: Ctx): boolean => ctx.doc.users.find((u) => u.id === ctx.uid)?.is_anonymous ?? false
export const isDevice = (ctx: Ctx): boolean => ctx.uid !== null && ctx.doc.tables.devices.some((d) => d.user_id === ctx.uid)

export const ownsChild = (ctx: Ctx, childId: unknown): boolean =>
  ctx.uid !== null && ctx.doc.tables.children.some((c) => c.id === childId && c.owner_id === ctx.uid)

export type ChildRole = 'owner' | 'full' | 'requests'
export type AccessLevel = 'full' | 'requests'

/** `child_role(uid, child)`: owner of the child, or the role of an invited member of the owner's family. */
export function childRole(ctx: Ctx, uid: string | null, childId: unknown): ChildRole | null {
  if (uid === null) return null
  const c = ctx.doc.tables.children.find((x) => x.id === childId)
  if (!c) return null
  if (c.owner_id === uid) return 'owner'
  return ctx.doc.tables.family_members.find((m) => m.owner_id === c.owner_id && m.member_id === uid)?.role ?? null
}

/** `child_access_ok`: level 'full' = owner or full member; level 'requests' = also a requests-only member. */
export function childAccessOk(ctx: Ctx, uid: string | null, childId: unknown, level: AccessLevel): boolean {
  const role = childRole(ctx, uid, childId)
  return role === 'owner' || role === 'full' || (role === 'requests' && level === 'requests')
}

/** `assert_child_access`: raises not_owner. */
export function assertChildAccess(ctx: Ctx, uid: string, childId: unknown, level: AccessLevel): void {
  if (!childAccessOk(ctx, uid, childId, level)) raise('not_owner')
}

/** RLS helpers `can_see_child` / `can_manage_child` (the caller is ctx.uid). */
export const canSeeChild = (ctx: Ctx, childId: unknown): boolean => childRole(ctx, ctx.uid, childId) !== null
export const canManageChild = (ctx: Ctx, childId: unknown, level: AccessLevel = 'full'): boolean =>
  childAccessOk(ctx, ctx.uid, childId, level)

/** `visible_child_ids(uid)`: own children plus the children of families the grown-up was invited to. */
export const visibleChildIds = (ctx: Ctx, uid: string): string[] =>
  ctx.doc.tables.children.filter((c) => childRole(ctx, uid, c.id) !== null).map((c) => c.id)

export const isPairedChild = (ctx: Ctx, childId: unknown): boolean =>
  ctx.uid !== null && ctx.doc.tables.devices.some((d) => d.child_id === childId && d.user_id === ctx.uid)

export const isClassTeacher = (ctx: Ctx, classId: unknown): boolean =>
  ctx.uid !== null && ctx.doc.tables.classes.some((c) => c.id === classId && c.teacher_id === ctx.uid)

export const parentInClass = (ctx: Ctx, classId: unknown): boolean =>
  ctx.doc.tables.class_members.some((m) => m.class_id === classId && ownsChild(ctx, m.child_id))

export const lessonAssignedToMyChild = (ctx: Ctx, lessonId: unknown): boolean =>
  ctx.doc.tables.assignments.some((a) => a.lesson_id === lessonId
    && ((a.child_id !== null && ownsChild(ctx, a.child_id)) || (a.class_id !== null && parentInClass(ctx, a.class_id))))

/** A signed-in, non-anonymous, non-device user (the `not anon and not device` restrictive policies). */
export const isGrownupSession = (ctx: Ctx): boolean => ctx.uid !== null && !isAnon(ctx) && !isDevice(ctx)

/** `require_grownup()` */
export function requireGrownup(ctx: Ctx): string {
  if (!isGrownupSession(ctx)) raise('not_owner')
  return ctx.uid as string
}

/** `device_child()`: the child the calling device is paired to. No session at all is `auth`, not `not_paired`. */
export function deviceChild(ctx: Ctx): string {
  if (ctx.uid === null) raise('auth')
  const device = ctx.uid === null ? undefined : ctx.doc.tables.devices.find((d) => d.user_id === ctx.uid)
  if (!device) raise('not_paired')
  return (device as { child_id: string }).child_id
}

export function child(ctx: Ctx, childId: string) {
  const c = ctx.doc.tables.children.find((x) => x.id === childId)
  if (!c) raise('not_found')
  return c as NonNullable<typeof c>
}

/** `family_tz(child)`: the owner's profile time zone. */
export function familyTz(ctx: Ctx, childId: string): string {
  const owner = ctx.doc.tables.children.find((c) => c.id === childId)?.owner_id
  return ctx.doc.tables.profiles.find((p) => p.id === owner)?.timezone ?? browserTimeZone()
}

export function profileTz(ctx: Ctx, uid: string): string {
  return ctx.doc.tables.profiles.find((p) => p.id === uid)?.timezone ?? browserTimeZone()
}

/** A grown-up's display name (trimmed), or null when blank or the account is gone. */
export const grownupName = (ctx: Ctx, id: string | null): string | null =>
  ctx.doc.tables.profiles.find((p) => p.id === id)?.display_name.trim() || null

export const nowIso = (ctx: Ctx): string => isoTs(ctx.now) as string

/** `log_activity(...)` */
export function logActivity(
  ctx: Ctx, childId: string, kind: string, actor: ActivityRow['actor'], actorId: string | null, data: JsonObject,
  at: number = ctx.now, endedAt: number | null = null,
): ActivityRow {
  ctx.doc.seq.activity_events += 1
  const row: ActivityRow = {
    id: ctx.doc.seq.activity_events, child_id: childId, at: isoTs(at) as string, ended_at: isoTs(endedAt), kind, actor,
    actor_id: actorId, data,
  }
  ctx.doc.tables.activity_events.push(row)
  return row
}

/** `finish_expired_pause(child)`: clean a pause that ran out and log `pause_ended`. */
export function finishExpiredPause(ctx: Ctx, childId: string): void {
  const c = ctx.doc.tables.children.find((x) => x.id === childId)
  if (!c || !c.locked || c.locked_until === null || Date.parse(c.locked_until) > ctx.now) return
  c.locked = false
  c.locked_until = null
  c.locked_by = null
  c.locked_at = null
  c.updated_at = nowIso(ctx)
  logActivity(ctx, childId, 'pause_ended', 'system', null, {})
}
