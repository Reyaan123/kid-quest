/** Kid-device RPCs, ported line by line from supabase/migrations (family migration wins over older ones). */
import { child, deviceChild, familyTz, finishExpiredPause, logActivity, nowIso, type Ctx } from './access'
import * as arg from './args'
import { expireRequests, rollDay } from './lifecycle'
import {
  absorbedByTrim, batchEnd, countPlay, jarEvents, PLAY_MERGE_GAP_MS, SPEND_BATCH_RETENTION_MS,
} from './round2'
import { MAX_BALANCE_SECONDS, QUEST_SUBJECTS, REQUEST_REASONS, SERVER_FEATURES, validQuestDetail } from './rules'
import { addDays, dayStart, isoTs, localDate, MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from './time'
import { raise, type DetailEntry, type Json, type JsonObject, type QuestTokenRow } from './types'
import { familyToday, playState, requestJson, streakDays, within } from './views'

const QUEST_TOKEN_LIFETIME_MS = 3 * MS_PER_HOUR
const SECONDS_PER_QUESTION = 3
const REQUEST_LIFETIME_MS = 10 * MS_PER_MINUTE
const RETENTION_MS = 120 * MS_PER_DAY

/** Lessons published and assigned to the child directly or through one of its classes, newest assignment first. */
export function assignedLessons(ctx: Ctx, childId: string) {
  const classes = new Set(ctx.doc.tables.class_members.filter((m) => m.child_id === childId).map((m) => m.class_id))
  const sortKey = (lessonId: string) => ctx.doc.tables.assignments
    .filter((a) => a.lesson_id === lessonId && (a.child_id === childId || (a.class_id !== null && classes.has(a.class_id))))
    .reduce<string | null>((max, a) => (max === null || a.created_at > max ? a.created_at : max), null)
  return ctx.doc.tables.lessons
    .filter((l) => l.status === 'published')
    .map((l) => ({ lesson: l, sort: sortKey(l.id) }))
    .filter((x) => x.sort !== null)
    .sort((a, b) => (b.sort as string).localeCompare(a.sort as string))
    .slice(0, 30)
}

export function kidState(ctx: Ctx): Json {
  const cid = deviceChild(ctx)
  for (const d of ctx.doc.tables.devices) if (d.user_id === ctx.uid) d.last_seen = nowIso(ctx)
  finishExpiredPause(ctx, cid)
  expireRequests(ctx, cid)
  rollDay(ctx, cid)

  const tz = familyTz(ctx, cid)
  const today = localDate(ctx.now, tz)
  const c = child(ctx, cid)
  const lessons = assignedLessons(ctx, cid).map(({ lesson }) => ({
    id: lesson.id, title: lesson.title, text: lesson.text, questions: lesson.questions,
    teacher: ctx.doc.tables.profiles.find((p) => p.id === lesson.author_id)?.display_name ?? '',
  }))
  const parentName = ctx.doc.tables.profiles.find((p) => p.id === c.owner_id)?.display_name.trim() || 'your grown-up'
  const mine = ctx.doc.tables.time_requests.filter((r) => r.child_id === cid)
  const pending = mine.find((r) => r.status === 'pending')
  const last = mine.filter((r) => Date.parse(r.created_at) > ctx.now - MS_PER_DAY)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  const requestsToday = within(mine, (r) => r.created_at, dayStart(tz, today), dayStart(tz, addDays(today, 1))).length

  return {
    child: {
      id: c.id, nickname: c.nickname, avatar: c.avatar, settings: c.settings, videos: c.videos as unknown as Json,
      balance_seconds: c.balance_seconds, earned_date: c.earned_date, earned_seconds: c.earned_seconds, stars: c.stars,
      quests_done: c.quests_done, locked: c.locked, locked_until: c.locked_until === null ? null : isoTs(Date.parse(c.locked_until)),
      schedule: c.schedule, word_list: c.word_list,
    },
    lessons: lessons as unknown as Json,
    family: { timezone: tz, parent_name: parentName },
    play_state: playState(ctx, cid) as unknown as Json,
    streak_days: streakDays(ctx, cid, today),
    earned_today_seconds: c.earned_date === today ? c.earned_seconds : 0,
    pending_request: pending ? requestJson(ctx, pending) : null,
    last_request: last ? requestJson(ctx, last) : null,
    requests_today: requestsToday,
    features: [...SERVER_FEATURES],
    jar_events: jarEvents(ctx, cid),
    server_now: isoTs(ctx.now),
  }
}

export function startQuest(ctx: Ctx, args: arg.Args): Json {
  const cid = deviceChild(ctx)
  const subject = arg.text(args, 'p_subject')
  const lessonArg = arg.uuid(args, 'p_lesson')
  if (subject === null || !(QUEST_SUBJECTS as readonly string[]).includes(subject)) raise('invalid_input')
  if (playState(ctx, cid).block === 'bedtime') raise('bedtime')
  const settings = child(ctx, cid).settings
  if (subject !== 'lesson' && Array.isArray(settings.subjects) && !settings.subjects.includes(subject)) raise('subject_off')
  const t = ctx.doc.tables
  t.quest_tokens = t.quest_tokens.filter((q) => Date.parse(q.expires_at) >= ctx.now - MS_PER_DAY)
  if (t.quest_tokens.filter((q) => q.child_id === cid && Date.parse(q.started_at) > ctx.now - MS_PER_HOUR).length >= 60) raise('rate_limited')
  const perQuest = Number(settings.questionsPerQuest)

  let total = perQuest
  let lessonRef: string | null = null
  if (subject === 'lesson') {
    if (lessonArg === null) raise('invalid_input')
    const found = assignedLessons(ctx, cid).find((x) => x.lesson.id === lessonArg)
    if (!found) raise('not_assigned')
    lessonRef = lessonArg
    total = Math.min(perQuest, found?.lesson.questions.length ?? 0)
    if (total < 1) raise('invalid_input')
  }
  const token: QuestTokenRow = {
    id: ctx.newId(), child_id: cid, subject: subject as string, lesson_id: lessonRef, expected_total: total,
    started_at: nowIso(ctx), expires_at: isoTs(ctx.now + QUEST_TOKEN_LIFETIME_MS) as string, result: null, voided_at: null,
  }
  // one_open_quest: every other unfinished, unexpired set of this child is replaced.
  for (const q of t.quest_tokens) {
    if (q.child_id === cid && q.result === null && q.voided_at === null && Date.parse(q.expires_at) >= ctx.now) q.voided_at = nowIso(ctx)
  }
  t.quest_tokens.push(token)
  return { quest_id: token.id, total }
}

const starsFor = (correct: number, total: number) => {
  const ratio = correct / total
  return ratio >= 1 ? 3 : ratio >= 0.8 ? 2 : ratio >= 0.5 ? 1 : 0
}

function checkDetail(detail: Json | undefined, total: number, correct: number): DetailEntry[] | null {
  if (detail === undefined || detail === null) return null
  if (!validQuestDetail(detail) || !Array.isArray(detail) || detail.length !== total
    || detail.filter((e) => (e as JsonObject).ok === true).length !== correct) raise('invalid_input')
  return detail as unknown as DetailEntry[]
}

export function awardQuest(ctx: Ctx, args: arg.Args): Json {
  const cid = deviceChild(ctx)
  const questId = arg.uuid(args, 'p_quest')
  const correctArg = arg.int(args, 'p_correct')
  const detailArg = arg.jsonb(args, 'p_detail')
  const t = ctx.doc.tables
  const token = t.quest_tokens.find((q) => q.id === questId && q.child_id === cid)
  if (!token) return raise('invalid_quest')
  if (token.result !== null) return token.result
  if (token.voided_at !== null) raise('quest_replaced')
  if (Date.parse(token.expires_at) < ctx.now) raise('quest_expired')
  if (t.quest_log.filter((q) => q.child_id === cid && Date.parse(q.created_at) > ctx.now - MS_PER_HOUR).length >= 30) raise('rate_limited')
  if (ctx.now - Date.parse(token.started_at) < token.expected_total * SECONDS_PER_QUESTION * MS_PER_SECOND) raise('too_fast')
  if (correctArg === null || correctArg < 0 || correctArg > token.expected_total) raise('invalid_input')
  const correct = correctArg as number
  const detail = checkDetail(detailArg, token.expected_total, correct)

  rollDay(ctx, cid)
  const today = familyToday(ctx, cid)
  const c = child(ctx, cid)
  const duration = Math.min(86_400, Math.max(0, Math.round((ctx.now - Date.parse(token.started_at)) / MS_PER_SECOND)))
  const s = c.settings
  const earned = c.earned_date === today ? c.earned_seconds : 0
  const remaining = Math.max(0, Number(s.dailyMaxMinutes) * 60 - earned)
  const passed = correct >= Math.min(Number(s.passMark), token.expected_total)
  const stars = starsFor(correct, token.expected_total)
  const full = passed ? Number(s.minutesPerQuest) * 60 : 0
  const award = Math.min(full, remaining)
  const balance = Math.min(MAX_BALANCE_SECONDS, c.balance_seconds + award)

  c.stars += stars
  c.quests_done += passed ? 1 : 0
  c.balance_seconds = balance
  c.earned_date = today
  c.earned_seconds = earned + award
  c.updated_at = nowIso(ctx)

  ctx.doc.seq.quest_log += 1
  const logId = ctx.doc.seq.quest_log
  t.quest_log.push({
    id: logId, child_id: cid, lesson_id: token.lesson_id, subject: token.subject, correct, total: token.expected_total,
    seconds_awarded: award, created_at: nowIso(ctx), passed, detail, duration_s: duration,
  })
  const lessonTitle = t.lessons.find((l) => l.id === token.lesson_id)?.title.slice(0, 60)
  const data: JsonObject = { subject: token.subject }
  if (token.lesson_id !== null) data.lesson_id = token.lesson_id
  if (lessonTitle !== undefined) data.lesson_title = lessonTitle
  Object.assign(data, { correct, total: token.expected_total, passed, seconds_awarded: award, capped: passed && award < full, quest_log_id: logId, duration_s: duration })
  logActivity(ctx, cid, 'practice', 'child', null, data)

  // Bounded retention (120 days).
  const cutoff = ctx.now - RETENTION_MS
  const old = t.activity_events.filter((e) => e.child_id === cid && Date.parse(e.at) < cutoff).slice(0, 200)
  if (old.length > 0) t.activity_events = t.activity_events.filter((e) => !old.includes(e))
  t.quest_log.filter((q) => q.child_id === cid && q.detail !== null && Date.parse(q.created_at) < cutoff).slice(0, 200)
    .forEach((q) => { q.detail = null })

  const result: JsonObject = {
    passed, stars, seconds_awarded: award, capped: passed && award < full, balance_seconds: balance,
    streak_days: streakDays(ctx, cid, today), earned_today_seconds: earned + award,
  }
  token.result = result
  return result
}

function playTitle(ctx: Ctx, cid: string, kind: string | null, ref: string | null): string | null {
  if (kind === 'video' && ref !== null && /^[A-Za-z0-9_-]{11}$/.test(ref)) {
    return child(ctx, cid).videos.find((v) => v.id === ref)?.title.slice(0, 100) ?? null
  }
  if (kind === 'game' && (ref === 'pairs' || ref === 'toggle')) return ref === 'pairs' ? 'Pairs' : 'Toggle'
  return null
}

export function spendTime(ctx: Ctx, args: arg.Args): Json {
  const cid = deviceChild(ctx)
  const spent = Math.min(Math.max(arg.int(args, 'p_seconds') ?? 0, 0), 120)
  const batch = arg.uuid(args, 'p_batch')
  const kind = arg.text(args, 'p_kind')
  const ref = arg.text(args, 'p_ref')
  const at = arg.timestamp(args, 'p_at')
  if (batch === null) raise('invalid_input')
  const t = ctx.doc.tables
  t.spend_batches = t.spend_batches.filter((b) => Date.parse(b.created_at) >= ctx.now - SPEND_BATCH_RETENTION_MS)
  const c = child(ctx, cid)
  if (t.spend_batches.some((b) => b.batch_id === batch)) return c.balance_seconds
  t.spend_batches.push({ batch_id: batch as string, child_id: cid, created_at: nowIso(ctx) })
  rollDay(ctx, cid)
  // The batch's real end (up to 72 h back); the rules are judged at that moment in the family zone.
  const { end, movedBack } = batchEnd(ctx, at, t.devices.find((d) => d.user_id === ctx.uid)?.paired_at ?? null)
  // Judged before this batch is counted, so the batch that reaches the play cap is not itself "late".
  const late = !movedBack && !['ok', 'empty'].includes(playState(ctx, cid, end).block)
  const absorbed = absorbedByTrim(ctx, c, end, spent)
  c.rolled_trim_seconds -= absorbed
  c.balance_seconds = Math.max(0, c.balance_seconds - (spent - absorbed))
  countPlay(ctx, c, end, spent)
  c.updated_at = nowIso(ctx)
  for (const d of t.devices) if (d.user_id === ctx.uid) d.last_seen = nowIso(ctx)

  const title = spent > 0 && kind !== null && ref !== null ? playTitle(ctx, cid, kind, ref) : null
  if (title !== null) {
    // A batch whose moment was already blocked is kept apart (data.late) and never extends an ordinary session.
    const open = t.activity_events
      .filter((e) => e.child_id === cid && e.kind === 'play' && e.data.ref === ref && e.ended_at !== null
        && (e.data.late === true) === late && Date.parse(e.at) <= end
        && Date.parse(e.ended_at) >= end - PLAY_MERGE_GAP_MS && Date.parse(e.ended_at) <= end)
      .sort((a, b) => (b.ended_at as string).localeCompare(a.ended_at as string))[0]
    if (open) {
      open.ended_at = isoTs(Math.max(Date.parse(open.ended_at as string), end))
      open.data = { ...open.data, seconds: Number(open.data.seconds) + spent }
    } else {
      logActivity(ctx, cid, 'play', 'child', null, { type: kind, ref, title, seconds: spent, ...(late ? { late: true } : {}) },
        end - spent * MS_PER_SECOND, end)
    }
  }
  return c.balance_seconds
}

export function requestTime(ctx: Ctx, args: arg.Args): Json {
  const cid = deviceChild(ctx)
  const minutes = arg.int(args, 'p_minutes')
  const reason = arg.text(args, 'p_reason')
  if (minutes === null || ![5, 10, 15].includes(minutes) || reason === null || !(REQUEST_REASONS as readonly string[]).includes(reason)) {
    raise('invalid_input')
  }
  expireRequests(ctx, cid)
  const t = ctx.doc.tables
  const pending = t.time_requests.find((r) => r.child_id === cid && r.status === 'pending')
  if (pending) return requestJson(ctx, pending)

  const state = playState(ctx, cid)
  if (!['ok', 'empty'].includes(state.block) || child(ctx, cid).balance_seconds >= 300) raise('not_now')
  const tz = familyTz(ctx, cid)
  const today = localDate(ctx.now, tz)
  const todays = within(t.time_requests.filter((r) => r.child_id === cid), (r) => r.created_at, dayStart(tz, today), dayStart(tz, addDays(today, 1)))
  if (todays.length >= 5) raise('daily_limit')

  const row = {
    id: ctx.newId(), child_id: cid, minutes: minutes as number, reason: reason as string, status: 'pending' as const,
    granted_minutes: null, created_at: nowIso(ctx), expires_at: isoTs(ctx.now + REQUEST_LIFETIME_MS) as string,
    decided_at: null, decided_by: null, note: null,
  }
  t.time_requests.push(row)
  logActivity(ctx, cid, 'request', 'child', null, { request_id: row.id, minutes: row.minutes, reason: row.reason })
  return requestJson(ctx, row)
}

export function cancelRequest(ctx: Ctx, args: arg.Args): Json {
  const cid = deviceChild(ctx)
  const id = arg.uuid(args, 'p_id')
  const r = ctx.doc.tables.time_requests.find((x) => x.id === id && x.child_id === cid && x.status === 'pending')
  if (!r) raise('not_found')
  ;(r as NonNullable<typeof r>).status = 'cancelled'
  return null
}

const PAIR_FAILURE_LIMIT = 10

export function assertNotRateLimited(ctx: Ctx, uid: string): void {
  const t = ctx.doc.tables
  t.pair_attempts = t.pair_attempts.filter((a) => Date.parse(a.at) >= ctx.now - MS_PER_DAY)
  if (t.pair_attempts.filter((a) => a.user_id === uid && Date.parse(a.at) > ctx.now - MS_PER_HOUR).length >= PAIR_FAILURE_LIMIT) {
    raise('rate_limited')
  }
}

export function recordPairFailure(ctx: Ctx, uid: string): null {
  ctx.doc.tables.pair_attempts.push({ user_id: uid, at: nowIso(ctx) })
  return null
}


export function pairDevice(ctx: Ctx, args: arg.Args): Json {
  const uid = ctx.uid
  if (uid === null) return null
  const code = (arg.text(args, 'p_code') ?? '').trim().toUpperCase()
  const labelRaw = (arg.text(args, 'p_label') ?? 'Tablet').trim()
  const label = (labelRaw === '' ? 'Tablet' : labelRaw).slice(0, 40)
  assertNotRateLimited(ctx, uid)
  const t = ctx.doc.tables
  if (t.profiles.some((p) => p.id === uid)) return recordPairFailure(ctx, uid)
  const found = t.pairing_codes.find((p) => p.code === code && Date.parse(p.expires_at) > ctx.now)
  if (!found) return recordPairFailure(ctx, uid)
  t.pairing_codes = t.pairing_codes.filter((p) => p.code !== code)
  const existing = t.devices.find((d) => d.user_id === uid)
  if (existing) {
    Object.assign(existing, { child_id: found.child_id, label, paired_at: nowIso(ctx), last_seen: nowIso(ctx) })
  } else {
    t.devices.push({ user_id: uid, child_id: found.child_id, label, paired_at: nowIso(ctx), last_seen: nowIso(ctx) })
  }
  logActivity(ctx, found.child_id, 'device_linked', 'system', null, { label })
  return found.child_id
}

/** Delete device rows and run the `devices_after_delete` trigger for each. */
export function deleteDevices(ctx: Ctx, match: (d: { user_id: string; child_id: string }) => boolean): number {
  const t = ctx.doc.tables
  const gone = t.devices.filter(match)
  t.devices = t.devices.filter((d) => !gone.includes(d))
  for (const d of gone) {
    if (t.children.some((c) => c.id === d.child_id)) logActivity(ctx, d.child_id, 'device_unlinked', 'system', null, { label: d.label })
  }
  return gone.length
}

export function unpairSelf(ctx: Ctx): Json {
  if (ctx.uid === null) raise('auth')
  deleteDevices(ctx, (d) => d.user_id === ctx.uid)
  return null
}
