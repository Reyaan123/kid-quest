/** Grown-up read models: today_overview, activity_feed, weekly_summary, child_insights (same arithmetic as SQL). */
import { assertChildAccess, childRole, familyTz, finishExpiredPause, profileTz, requireGrownup, visibleChildIds, type Ctx } from './access'
import * as arg from './args'
import { expireMyRequests, rollDay } from './lifecycle'
import { SERVER_FEATURES, SUBJECTS } from './rules'
import { addDays, dayStart, isoDow, isoTs, localDate, mondayOf, MS_PER_MINUTE, MS_PER_SECOND, type DateStr } from './time'
import { raise, type ActivityRow, type ChildRecord, type Json, type JsonObject, type QuestLogRow } from './types'
import { activityJson, familyToday, newestFirst, playState, requestJson, streakDays, within } from './views'

const num = (v: Json | undefined) => (typeof v === 'number' ? v : Number(v ?? 0) || 0)

/** Seconds a grown-up gave: bonus minutes plus approved-request minutes. */
const givenSeconds = (events: readonly ActivityRow[]) =>
  (events.filter((e) => e.kind === 'bonus').reduce((s, e) => s + num(e.data.minutes), 0)
    + events.filter((e) => e.kind === 'decision').reduce((s, e) => s + num(e.data.minutes_granted), 0)) * 60

const playedSeconds = (events: readonly ActivityRow[]) =>
  events.filter((e) => e.kind === 'play').reduce((s, e) => s + num(e.data.seconds), 0)

function childStatus(ctx: Ctx, c: ChildRecord, block: string): { status: string; detail: JsonObject; lastSeen: string | null } {
  const t = ctx.doc.tables
  const lastSeen = t.devices.filter((d) => d.child_id === c.id).map((d) => d.last_seen).sort().pop() ?? null
  const playing = t.activity_events
    .filter((e) => e.child_id === c.id && e.kind === 'play' && e.ended_at !== null && Date.parse(e.ended_at) > ctx.now - 90 * MS_PER_SECOND
      && e.data.late !== true)
    .sort((a, b) => (b.ended_at as string).localeCompare(a.ended_at as string))[0]
  const practising = t.quest_tokens
    .filter((q) => q.child_id === c.id && q.result === null && Date.parse(q.started_at) > ctx.now - 15 * MS_PER_MINUTE && Date.parse(q.expires_at) > ctx.now)
    .sort((a, b) => b.started_at.localeCompare(a.started_at))[0]
  // "Playing" needs play right now: a late batch or a blocked play state never counts.
  if (playing && block === 'ok') return { status: 'playing', detail: { title: playing.data.title ?? null }, lastSeen }
  if (practising) return { status: 'practising', detail: { subject: practising.subject }, lastSeen }
  if (lastSeen !== null && Date.parse(lastSeen) > ctx.now - 10 * MS_PER_MINUTE) return { status: 'online', detail: {}, lastSeen }
  return { status: lastSeen !== null ? 'offline' : 'no_device', detail: {}, lastSeen }
}

function childToday(ctx: Ctx, c: ChildRecord): JsonObject {
  const tz = familyTz(ctx, c.id)
  const today = localDate(ctx.now, tz)
  const [a, b] = [dayStart(tz, today), dayStart(tz, addDays(today, 1))]
  const t = ctx.doc.tables
  const logs = within(t.quest_log.filter((q) => q.child_id === c.id), (q) => q.created_at, a, b)
  const events = within(t.activity_events.filter((e) => e.child_id === c.id), (e) => e.at, a, b)
  const state = playState(ctx, c.id)
  const { status, detail, lastSeen } = childStatus(ctx, c, state.block)
  const pending = t.time_requests.find((r) => r.child_id === c.id && r.status === 'pending')
  const recent = t.activity_events.filter((e) => e.child_id === c.id).sort(newestFirst).slice(0, 3)
  return {
    child: {
      id: c.id, nickname: c.nickname, avatar: c.avatar, settings: c.settings, schedule: c.schedule,
      balance_seconds: c.balance_seconds, locked: c.locked, locked_until: c.locked_until === null ? null : isoTs(Date.parse(c.locked_until)),
    },
    earned_today_seconds: c.earned_date === today ? c.earned_seconds : 0,
    sets_today: logs.length,
    passed_today: logs.filter((q) => q.passed === true).length,
    correct_today: logs.reduce((s, q) => s + q.correct, 0),
    total_today: logs.reduce((s, q) => s + q.total, 0),
    played_today_seconds: playedSeconds(events),
    bonus_today_seconds: givenSeconds(events),
    status, status_detail: detail, last_seen: lastSeen === null ? null : isoTs(Date.parse(lastSeen)),
    play_state: state as unknown as Json,
    pending_request: pending ? requestJson(pending) : null,
    streak_days: streakDays(ctx, c.id, today),
    recent: recent.map((e) => activityJson(ctx, e, c.nickname)),
  }
}

const byCreated = (a: ChildRecord, b: ChildRecord) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)

/** Every child the grown-up may see; each row says the caller's `role` and the server's `features`. */
export function todayOverview(ctx: Ctx): Json {
  const uid = requireGrownup(ctx)
  expireMyRequests(ctx, uid)
  const visible = new Set(visibleChildIds(ctx, uid))
  const mine = ctx.doc.tables.children.filter((c) => visible.has(c.id))
  for (const c of mine) {
    finishExpiredPause(ctx, c.id)
    rollDay(ctx, c.id)
  }
  return mine.sort(byCreated).map((c) => ({ ...childToday(ctx, c), role: childRole(ctx, uid, c.id), features: [...SERVER_FEATURES] }))
}

export function activityFeed(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const childId = arg.uuid(args, 'p_child')
  const dayArg = arg.date(args, 'p_day')
  const t = ctx.doc.tables
  if (childId !== null) assertChildAccess(ctx, uid, childId, 'requests')
  // With a child the day is that child's family's; across all children it is the caller's own time zone.
  const tz = childId !== null ? familyTz(ctx, childId) : profileTz(ctx, uid)
  const day = dayArg ?? localDate(ctx.now, tz)
  expireMyRequests(ctx, uid)
  if (day < '2000-01-01' || day > '2100-12-31') return []
  const visible = new Set(visibleChildIds(ctx, uid))
  const names = new Map(t.children.filter((c) => visible.has(c.id) && (childId === null || c.id === childId)).map((c) => [c.id, c.nickname]))
  return within(t.activity_events.filter((e) => names.has(e.child_id)), (e) => e.at, dayStart(tz, day), dayStart(tz, addDays(day, 1)))
    .sort(newestFirst)
    .slice(0, 300)
    .map((e) => activityJson(ctx, e, names.get(e.child_id) ?? ''))
}

interface Range {
  readonly logs: QuestLogRow[]
  readonly events: ActivityRow[]
}

function range(ctx: Ctx, childId: string, tz: string, from: DateStr, to: DateStr): Range {
  const [a, b] = [dayStart(tz, from), dayStart(tz, to)]
  const t = ctx.doc.tables
  return {
    logs: within(t.quest_log.filter((q) => q.child_id === childId), (q) => q.created_at, a, b),
    events: within(t.activity_events.filter((e) => e.child_id === childId), (e) => e.at, a, b),
  }
}

function totals(r: Range): JsonObject {
  return {
    sets: r.logs.length, passed: r.logs.filter((q) => q.passed === true).length,
    correct: r.logs.reduce((s, q) => s + q.correct, 0), total: r.logs.reduce((s, q) => s + q.total, 0),
    earned_s: r.logs.reduce((s, q) => s + q.seconds_awarded, 0), played_s: playedSeconds(r.events), given_s: givenSeconds(r.events),
  }
}

/** Skills with at least 4 answers, weakest first (then most answers, then id). */
export function skillRows(logs: readonly QuestLogRow[]): JsonObject[] {
  const stats = new Map<string, { correct: number; total: number }>()
  for (const q of logs) {
    for (const d of q.detail ?? []) {
      const s = stats.get(d.s) ?? { correct: 0, total: 0 }
      stats.set(d.s, { correct: s.correct + (d.ok ? 1 : 0), total: s.total + 1 })
    }
  }
  return [...stats.entries()]
    .filter(([, s]) => s.total >= 4)
    .sort(([ka, a], [kb, b]) => a.correct / a.total - b.correct / b.total || b.total - a.total || (ka < kb ? -1 : ka > kb ? 1 : 0))
    .map(([skill, s]) => ({ skill, correct: s.correct, total: s.total }))
}

/** weekly_summary and child_insights are for the owner and full members (a requests-only member reads Today and Activity). */
function ownedOrRaise(ctx: Ctx, uid: string, childId: string | null): string {
  assertChildAccess(ctx, uid, childId, 'full')
  return childId as string
}

export function weeklySummary(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const childId = ownedOrRaise(ctx, uid, arg.uuid(args, 'p_child'))
  const weekStart = arg.date(args, 'p_week_start')
  if (weekStart === null || isoDow(weekStart) !== 1) raise('invalid_input')
  const ws = weekStart as DateStr
  const tz = familyTz(ctx, childId)
  const cur = range(ctx, childId, tz, ws, addDays(ws, 7))
  const prev = range(ctx, childId, tz, addDays(ws, -7), ws)
  const dayOf = (iso: string) => localDate(Date.parse(iso), tz)

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(ws, i)
    const logs = cur.logs.filter((q) => dayOf(q.created_at) === d)
    return {
      date: d, sets: logs.length, passed: logs.filter((q) => q.passed === true).length,
      earned_s: logs.reduce((s, q) => s + q.seconds_awarded, 0),
      played_s: playedSeconds(cur.events.filter((e) => dayOf(e.at) === d)),
    }
  })
  const subjects = [...new Set(cur.logs.map((q) => q.subject))].sort().map((subject) => {
    const logs = cur.logs.filter((q) => q.subject === subject)
    return { subject, sets: logs.length, correct: logs.reduce((s, q) => s + q.correct, 0), total: logs.reduce((s, q) => s + q.total, 0) }
  })
  const videoSeconds = new Map<string, { title: string; seconds: number }>()
  for (const e of cur.events.filter((x) => x.kind === 'play' && x.data.type === 'video')) {
    const ref = String(e.data.ref)
    const v = videoSeconds.get(ref) ?? { title: String(e.data.title ?? ''), seconds: 0 }
    videoSeconds.set(ref, { title: String(e.data.title ?? '') > v.title ? String(e.data.title) : v.title, seconds: v.seconds + num(e.data.seconds) })
  }
  const videos = [...videoSeconds.entries()]
    .sort(([ra, a], [rb, b]) => b.seconds - a.seconds || (ra < rb ? -1 : ra > rb ? 1 : 0))
    .slice(0, 3)
    .map(([id, v]) => ({ id, title: v.title, seconds: v.seconds }))
  const requests = within(ctx.doc.tables.time_requests.filter((r) => r.child_id === childId), (r) => r.created_at, dayStart(tz, ws), dayStart(tz, addDays(ws, 7)))
  const today = familyToday(ctx, childId)
  const last = addDays(ws, 6) < today ? addDays(ws, 6) : today

  return {
    week_start: ws,
    has_prev_data: prev.logs.length > 0,
    totals: totals(cur), prev_totals: totals(prev),
    days, subjects, skills: skillRows(cur.logs), videos,
    requests: {
      asked: requests.length,
      approved: requests.filter((r) => r.status === 'approved').length,
      denied: requests.filter((r) => r.status === 'denied').length,
    },
    streak_days: streakDays(ctx, childId, last),
  }
}

export function childInsights(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const childId = ownedOrRaise(ctx, uid, arg.uuid(args, 'p_child'))
  const tz = familyTz(ctx, childId)
  const today = familyToday(ctx, childId)
  const currentWeek = mondayOf(today)
  const weeks = [3, 2, 1, 0].map((i) => addDays(currentWeek, -7 * i))
  const subjects = SUBJECTS.map((subject) => ({
    subject,
    weeks: weeks.map((ws) => {
      const logs = range(ctx, childId, tz, ws, addDays(ws, 7)).logs.filter((q) => q.subject === subject)
      return { week_start: ws, correct: logs.reduce((s, q) => s + q.correct, 0), total: logs.reduce((s, q) => s + q.total, 0) }
    }),
  }))
  const recent = range(ctx, childId, tz, addDays(today, -27), addDays(today, 1)).logs.filter((q) => q.detail !== null)
  return { subjects, skills: skillRows(recent) }
}
