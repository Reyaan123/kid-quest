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

/** `device_child()`: the child the calling device is paired to. */
export function deviceChild(ctx: Ctx): string {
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

/** `expire_requests(child)` */
export function expireRequests(ctx: Ctx, childId: string): void {
  for (const r of ctx.doc.tables.time_requests) {
    if (r.child_id === childId && r.status === 'pending' && Date.parse(r.expires_at) <= ctx.now) r.status = 'expired'
  }
}

/** `expire_my_requests(owner)` */
export function expireMyRequests(ctx: Ctx, ownerId: string): void {
  for (const c of ctx.doc.tables.children) if (c.owner_id === ownerId) expireRequests(ctx, c.id)
}

/** `finish_expired_pause(child)`: clean a pause that ran out and log `pause_ended`. */
export function finishExpiredPause(ctx: Ctx, childId: string): void {
  const c = ctx.doc.tables.children.find((x) => x.id === childId)
  if (!c || !c.locked || c.locked_until === null || Date.parse(c.locked_until) > ctx.now) return
  c.locked = false
  c.locked_until = null
  c.updated_at = nowIso(ctx)
  logActivity(ctx, childId, 'pause_ended', 'system', null, {})
}
