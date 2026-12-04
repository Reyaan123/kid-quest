/** JSON views shared by several RPCs: request_json, activity_json, play_state, streak_days_at. */
import { childRole, familyTz, grownupName, type Ctx } from './access'
import { playStateAt, scheduleOverridden, streakDaysAt, type PlayStateJson } from './rules'
import { addDays, dayStart, isoTs, localDate, type DateStr } from './time'
import type { ActivityRow, Json, JsonObject, TimeRequestRow } from './types'

/** Normalise any stored ISO string to the RPC `iso_ts` format. */
export const tsJson = (iso: string | null): string | null => (iso === null ? null : isoTs(Date.parse(iso)))

/** `request_json`: `answered_by_name` is the deciding grown-up (null while pending, for auto answers, expired and cancelled). */
export function requestJson(ctx: Ctx, r: TimeRequestRow): JsonObject {
  const answered = r.status === 'approved' || r.status === 'denied'
  return {
    id: r.id, child_id: r.child_id, minutes: r.minutes, reason: r.reason, status: r.status,
    granted_minutes: r.granted_minutes, note: r.note ?? null, created_at: tsJson(r.created_at), expires_at: tsJson(r.expires_at),
    decided_at: tsJson(r.decided_at), answered_by_name: answered ? grownupName(ctx, r.decided_by) : null,
  }
}

export function activityJson(ctx: Ctx, e: ActivityRow, nickname: string): JsonObject {
  let data: JsonObject = e.data
  if (e.kind === 'practice') {
    const log = ctx.doc.tables.quest_log.find((q) => q.id === Number(e.data.quest_log_id))
    // detail_by_role: a requests-only member never sees what was answered.
    data = childRole(ctx, ctx.uid, e.child_id) === 'requests' ? e.data : { ...e.data, detail: (log?.detail ?? null) as unknown as Json }
  } else if (e.kind === 'request') {
    const r = ctx.doc.tables.time_requests.find((x) => x.id === e.data.request_id)
    if (r) data = { ...e.data, status: r.status, granted_minutes: r.granted_minutes }
  }
  return {
    id: e.id, child_id: e.child_id, nickname, at: tsJson(e.at), ended_at: tsJson(e.ended_at),
    kind: e.kind, actor: e.actor, actor_id: e.actor_id,
    actor_name: e.actor === 'parent' ? grownupName(ctx, e.actor_id) : null,
    data,
  }
}

/** Newest first, ties broken by id (the SQL `order by at desc, id desc`). */
export const newestFirst = (a: ActivityRow, b: ActivityRow): number => b.at.localeCompare(a.at) || b.id - a.id

export function playState(ctx: Ctx, childId: string, at: number = ctx.now): PlayStateJson {
  const c = ctx.doc.tables.children.find((x) => x.id === childId)
  if (!c) throw new Error('child missing')
  return playStateAt(c, familyTz(ctx, childId), at)
}

export function familyToday(ctx: Ctx, childId: string): DateStr {
  return localDate(ctx.now, familyTz(ctx, childId))
}

/** `streak_days_at(child, day)` */
export function streakDays(ctx: Ctx, childId: string, day: DateStr): number {
  const tz = familyTz(ctx, childId)
  const c = ctx.doc.tables.children.find((x) => x.id === childId)
  const schoolDays = Array.isArray(c?.schedule.schoolDays) ? (c.schedule.schoolDays as number[]) : []
  const from = dayStart(tz, addDays(day, -400))
  const to = dayStart(tz, addDays(day, 1))
  const passed = new Set<DateStr>()
  for (const q of ctx.doc.tables.quest_log) {
    if (q.child_id !== childId || q.passed !== true) continue
    const t = Date.parse(q.created_at)
    if (t >= from && t < to) passed.add(localDate(t, tz))
  }
  const schedule = c?.schedule ?? {}
  return streakDaysAt(passed, schoolDays, day, (d) => scheduleOverridden(schedule, d))
}

/** Rows whose timestamp falls in [from, to). */
export function within<T>(rows: readonly T[], time: (row: T) => string, from: number, to: number): T[] {
  return rows.filter((r) => {
    const t = Date.parse(time(r))
    return t >= from && t < to
  })
}
