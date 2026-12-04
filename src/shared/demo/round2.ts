/** Round 2 rules (docs/overhaul/API.md section 15): the limits, member events, jar events and late-play arithmetic. */
import { playedOn } from './rules'
import { childRole, familyTz, grownupName, logActivity, nowIso, type Ctx } from './access'
import { addDays, dayStart, isoTs, localDate, MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from './time'
import { raise, type ActivityRow, type ChildRecord, type FamilyRole, type Json, type JsonObject } from './types'

// ---------------------------------------------------------------------------
// 15.3 requests_limits
// ---------------------------------------------------------------------------

export const REQUESTS_BONUS_DAILY_MAX = 30
const GROWNUP_WRITES_PER_MINUTE = 60
const GROWNUP_WRITE_BUCKET = 'grownup_write'

/** `add_bonus`, `decide_request`, `adjust_jar`, `set_pause` share 60 calls a minute per grown-up. */
export function assertGrownupWriteRate(ctx: Ctx, uid: string): void {
  const t = ctx.doc.tables
  t.rate_events = t.rate_events.filter((e) => Date.parse(e.at) >= ctx.now - MS_PER_DAY)
  const used = t.rate_events.filter((e) => e.user_id === uid && e.bucket === GROWNUP_WRITE_BUCKET && Date.parse(e.at) > ctx.now - MS_PER_MINUTE)
  if (used.length >= GROWNUP_WRITES_PER_MINUTE) raise('rate_limited')
  t.rate_events.push({ user_id: uid, bucket: GROWNUP_WRITE_BUCKET, at: nowIso(ctx) })
}

/** A requests-only member may give at most 30 minutes per child per family-local day (their own bonus events). */
export function assertBonusWithinLimit(ctx: Ctx, uid: string, c: ChildRecord, minutes: number): void {
  if (childRole(ctx, uid, c.id) !== 'requests') return
  const tz = familyTz(ctx, c.id)
  const today = localDate(ctx.now, tz)
  const [from, to] = [dayStart(tz, today), dayStart(tz, addDays(today, 1))]
  const given = ctx.doc.tables.activity_events
    .filter((e) => e.child_id === c.id && e.kind === 'bonus' && e.actor_id === uid && Date.parse(e.at) >= from && Date.parse(e.at) < to)
    .reduce((s, e) => s + Number(e.data.minutes ?? 0), 0)
  if (given + minutes > REQUESTS_BONUS_DAILY_MAX) raise('bonus_limit')
}

export interface PauseOwner {
  readonly by: string | null
  readonly at: string | null
}

function pauseInForceByOther(ctx: Ctx, uid: string, c: ChildRecord): boolean {
  const inForce = c.locked && (c.locked_until === null || Date.parse(c.locked_until) > ctx.now)
  return inForce && c.locked_by !== uid
}

/**
 * Who owns the pause after a `set_pause` call; raises not_allowed when a requests-only member tries to lift or shorten
 * a pause in force that someone else set. Extending keeps the original setter.
 */
export function pauseOwnerAfter(ctx: Ctx, uid: string, c: ChildRecord, mode: string, newUntil: number | null): PauseOwner {
  const restricted = childRole(ctx, uid, c.id) === 'requests' && pauseInForceByOther(ctx, uid, c)
  if (mode === 'off') {
    if (restricted) raise('not_allowed')
    return { by: null, at: null }
  }
  if (!restricted) return { by: uid, at: nowIso(ctx) }
  const currentEnd = c.locked_until === null ? Infinity : Date.parse(c.locked_until)
  if ((newUntil ?? Infinity) < currentEnd) raise('not_allowed')
  return { by: c.locked_by, at: c.locked_at }
}

// ---------------------------------------------------------------------------
// 15.4 member_roles
// ---------------------------------------------------------------------------

const MEMBER_FALLBACK_NAME = 'Grown-up'

export type MemberEventKind = 'member_joined' | 'member_left' | 'member_removed' | 'role_changed'

/** Log a member event on each of the owner's children. */
export function recordMemberEvent(
  ctx: Ctx, owner: string, kind: MemberEventKind, actor: string, member: string, role: FamilyRole, from?: FamilyRole,
): void {
  const name = grownupName(ctx, member) ?? MEMBER_FALLBACK_NAME
  const data: JsonObject = { member_id: member, name, role, ...(from !== undefined ? { from } : {}) }
  for (const c of ctx.doc.tables.children.filter((x) => x.owner_id === owner)) logActivity(ctx, c.id, kind, 'parent', actor, data)
}

/** Delete the member's live pairing codes for the owner's children. */
export function revokeMemberCodes(ctx: Ctx, owner: string, member: string): void {
  const t = ctx.doc.tables
  const ids = new Set(t.children.filter((c) => c.owner_id === owner).map((c) => c.id))
  t.pairing_codes = t.pairing_codes.filter((p) => !(p.created_by === member && ids.has(p.child_id)))
}

// ---------------------------------------------------------------------------
// 15.7 jar_events
// ---------------------------------------------------------------------------

const JAR_EVENT_WINDOW_MS = 7 * MS_PER_DAY
const JAR_EVENT_LIMIT = 20

function jarEventOf(ctx: Ctx, e: ActivityRow): JsonObject | null {
  const minutes = Number(e.data.minutes ?? 0)
  const base = (kind: string, signed: number): JsonObject => ({
    id: e.id, kind, minutes: signed, actor_name: e.actor === 'parent' ? grownupName(ctx, e.actor_id) : null,
    reason: e.kind === 'adjust' && typeof e.data.reason === 'string' ? e.data.reason : null,
    note: e.kind === 'decision' && typeof e.data.note === 'string' ? e.data.note : null, at: isoTs(Date.parse(e.at)),
  })
  if (e.kind === 'bonus') return base('gift', minutes)
  if (e.kind === 'adjust') return base(e.data.reason === 'undo' ? 'undo' : 'take_back', minutes)
  if (e.kind === 'decision' && e.data.approved === true) {
    // Same as SQL jar_events_json: an approval that added nothing (jar already full) is not a jar change.
    const granted = Number(e.data.minutes_granted ?? 0)
    if (granted < 1) return null
    return base(e.data.auto === true ? 'auto_answer' : 'answer', granted)
  }
  return null
}

/** The child's last 20 jar changes of the last 7 days, newest first. */
export function jarEvents(ctx: Ctx, childId: string): Json {
  return ctx.doc.tables.activity_events
    .filter((e) => e.child_id === childId && Date.parse(e.at) > ctx.now - JAR_EVENT_WINDOW_MS)
    .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id)
    .map((e) => jarEventOf(ctx, e))
    .filter((e): e is JsonObject => e !== null)
    .slice(0, JAR_EVENT_LIMIT)
}

/** Minutes a grown-up gave: bonus plus approved requests, less undone gifts (never below 0). */
export function givenMinutes(events: readonly ActivityRow[]): number {
  const sum = (kind: string, key: string, keep: (e: ActivityRow) => boolean = () => true) =>
    events.filter((e) => e.kind === kind && keep(e)).reduce((s, e) => s + Number(e.data[key] ?? 0), 0)
  const undone = -sum('adjust', 'minutes', (e) => e.data.reason === 'undo')
  return Math.max(0, sum('bonus', 'minutes') + sum('decision', 'minutes_granted') - undone)
}

/** `granted_minutes` keeps what really fitted the jar; when nothing fitted, the minutes granted. */
export const storedGranted = (fitted: number, granted: number): number => (fitted >= 1 ? fitted : granted)

// ---------------------------------------------------------------------------
// 15.6 late_play_v2
// ---------------------------------------------------------------------------

const LATE_WINDOW_MS = 72 * MS_PER_HOUR
const COUNTER_KEEP_DAYS = 14
export const SPEND_BATCH_RETENTION_MS = COUNTER_KEEP_DAYS * MS_PER_DAY
export const PLAY_MERGE_GAP_MS = 120 * MS_PER_SECOND

export interface BatchEnd {
  readonly end: number
  /** True when the end was moved back to the lower bound: such a batch is never marked late. */
  readonly movedBack: boolean
}

/** The real end of a batch: up to 72 h back, never later than now, never before the device was paired. */
export function batchEnd(ctx: Ctx, at: number | null, pairedAt: string | null): BatchEnd {
  if (at === null) return { end: ctx.now, movedBack: false }
  const lower = Math.max(ctx.now - LATE_WINDOW_MS, pairedAt === null ? -Infinity : Date.parse(pairedAt))
  if (at < lower) return { end: lower, movedBack: true }
  return { end: Math.min(at, ctx.now), movedBack: false }
}

/** Seconds of the last carry-over trim that pay for play which ended before the day the jar was last rolled. */
export function absorbedByTrim(ctx: Ctx, c: ChildRecord, end: number, spent: number): number {
  if (c.rolled_date === null || c.rolled_trim_seconds <= 0) return 0
  if (end >= dayStart(familyTz(ctx, c.id), c.rolled_date)) return 0
  return Math.min(spent, c.rolled_trim_seconds)
}

/** Count `spent` seconds on the family-local day of `end`, keeping the last 14 days of counters. */
export function countPlay(ctx: Ctx, c: ChildRecord, end: number, spent: number): void {
  const tz = familyTz(ctx, c.id)
  const day = localDate(end, tz)
  const keep = localDate(ctx.now - COUNTER_KEEP_DAYS * MS_PER_DAY, tz)
  const days = Object.fromEntries(Object.entries(c.played_by_day).filter(([d]) => d >= keep))
  days[day] = playedOn(c, day) + spent
  c.played_by_day = days
  const today = localDate(ctx.now, tz)
  c.played_date = today
  c.played_seconds = days[today] ?? 0
}
