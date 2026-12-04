/** Grown-up RPCs that change things: requests, pause, bonus, pairing codes, classes, rate counters. */
import {
  assertChildAccess, childAccessOk, childRole, familyTz, logActivity, nowIso, requireGrownup, visibleChildIds, type AccessLevel, type Ctx,
} from './access'
import * as arg from './args'
import { genCode } from './ids'
import { expireMyRequests, resolveExpiredRequests, rollDay } from './lifecycle'
import { assertBonusWithinLimit, assertGrownupWriteRate, pauseOwnerAfter, storedGranted } from './round2'
import { MAX_BALANCE_SECONDS } from './rules'
import { assertNotRateLimited, recordPairFailure } from './rpcKid'
import { formatRow } from './schema'
import { addDays, hhmmToSec, instantOf, isoTs, localParts, MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from './time'
import { raise, type Json, type JsonObject } from './types'
import { requestJson } from './views'

const PAIRING_CODE_LIFETIME_MS = 15 * MS_PER_MINUTE

function ownedChild(ctx: Ctx, uid: string, childId: string | null) {
  const c = ctx.doc.tables.children.find((x) => x.id === childId && x.owner_id === uid)
  if (!c) raise('not_owner')
  return c as NonNullable<typeof c>
}

export const REQUEST_NOTES = ['do_a_set', 'dinner', 'homework', 'bedtime_soon'] as const

/** Owner and members of either role may answer; a request that auto-answered while away reads not_pending. */
export function decideRequest(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  assertGrownupWriteRate(ctx, uid)
  const id = arg.uuid(args, 'p_id')
  const approve = arg.bool(args, 'p_approve')
  const minutes = arg.int(args, 'p_minutes')
  const note = arg.text(args, 'p_note')
  if (approve === null || (note !== null && !(REQUEST_NOTES as readonly string[]).includes(note))) raise('invalid_input')
  const t = ctx.doc.tables
  const r = t.time_requests.find((x) => x.id === id)
  if (!r || !childAccessOk(ctx, uid, r.child_id, 'requests')) return raise('not_found')
  const c = t.children.find((x) => x.id === r.child_id)
  if (!c) return raise('not_found')
  resolveExpiredRequests(ctx, c.id)
  rollDay(ctx, c.id)
  const was = c.balance_seconds
  if (r.status !== 'pending') raise('not_pending', r.status)

  let granted: number | null = null
  let actual = 0
  if (approve) {
    granted = minutes ?? r.minutes
    if (granted < 1 || granted > 60) raise('invalid_input')
    // A requests-only member may say yes, but not grant more than was asked (that would bypass bonus_limit).
    if (granted > r.minutes && childRole(ctx, uid, r.child_id) === 'requests') raise('bonus_limit')
    c.balance_seconds = Math.min(MAX_BALANCE_SECONDS, c.balance_seconds + granted * 60)
    c.updated_at = nowIso(ctx)
    actual = Math.round((c.balance_seconds - was) / 60)
    Object.assign(r, { status: 'approved', granted_minutes: storedGranted(actual, granted), decided_at: nowIso(ctx), decided_by: uid, note })
  } else {
    Object.assign(r, { status: 'denied', granted_minutes: null, decided_at: nowIso(ctx), decided_by: uid, note })
  }
  logActivity(ctx, r.child_id, 'decision', 'parent', uid, {
    request_id: r.id, approved: approve as boolean, minutes_requested: r.minutes, minutes_granted: actual,
    ...(note !== null ? { note } : {}),
  })
  return { status: approve ? 'approved' : 'denied', granted_minutes: r.granted_minutes, balance_seconds: c.balance_seconds }
}

export function listRequests(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const days = Math.min(Math.max(arg.int(args, 'p_days') ?? 30, 1), 120)
  expireMyRequests(ctx, uid)
  const t = ctx.doc.tables
  const visible = new Set(visibleChildIds(ctx, uid))
  return t.time_requests
    .filter((r) => visible.has(r.child_id) && Date.parse(r.created_at) > ctx.now - days * MS_PER_DAY)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 500)
    .map((r) => ({ ...requestJson(ctx, r), nickname: t.children.find((c) => c.id === r.child_id)?.nickname ?? '' }))
}

const PAUSE_MODES = ['hour', 'tomorrow', 'indefinite', 'off'] as const

/** The child row for a grown-up with at least `level` access (not_owner otherwise, like assert_child_access). */
function accessChild(ctx: Ctx, uid: string, childId: string | null, level: AccessLevel) {
  assertChildAccess(ctx, uid, childId, level)
  return ctx.doc.tables.children.find((x) => x.id === childId) as NonNullable<ReturnType<typeof ownedChild>>
}

export function setPause(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  assertGrownupWriteRate(ctx, uid)
  const c = accessChild(ctx, uid, arg.uuid(args, 'p_child'), 'requests')
  const mode = arg.text(args, 'p_mode')
  if (mode === null || !(PAUSE_MODES as readonly string[]).includes(mode)) raise('invalid_input')

  let until: number | null = null
  if (mode === 'hour') {
    until = ctx.now + MS_PER_HOUR
  } else if (mode === 'tomorrow') {
    const tz = familyTz(ctx, c.id)
    const local = localParts(ctx.now, tz)
    const wake = typeof c.schedule.wake === 'string' ? hhmmToSec(c.schedule.wake) : hhmmToSec('07:00')
    until = instantOf(wake <= local.sec ? addDays(local.date, 1) : local.date, wake, tz)
  }
  const lock = mode !== 'off'
  const owner = pauseOwnerAfter(ctx, uid, c, mode as string, until)
  c.locked = lock
  c.locked_until = isoTs(until)
  c.locked_by = owner.by
  c.locked_at = owner.at
  c.updated_at = nowIso(ctx)
  if (lock) logActivity(ctx, c.id, 'pause', 'parent', uid, { until: isoTs(until), mode: mode as string })
  else logActivity(ctx, c.id, 'resume', 'parent', uid, {})
  return formatRow('children', c as unknown as Record<string, unknown>) as JsonObject
}

export function addBonus(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  assertGrownupWriteRate(ctx, uid)
  const c = accessChild(ctx, uid, arg.uuid(args, 'p_child'), 'requests')
  const minutes = arg.int(args, 'p_minutes')
  if (minutes === null || minutes < 1 || minutes > 120) raise('invalid_input')
  assertBonusWithinLimit(ctx, uid, c, minutes as number)
  rollDay(ctx, c.id)
  const was = c.balance_seconds
  c.balance_seconds = Math.min(MAX_BALANCE_SECONDS, was + (minutes as number) * 60)
  c.updated_at = nowIso(ctx)
  logActivity(ctx, c.id, 'bonus', 'parent', uid, { minutes: Math.round((c.balance_seconds - was) / 60) })
  return c.balance_seconds
}

export const JAR_ADJUST_REASONS = ['undo', 'consequence', 'mistake'] as const

/** Take minutes back (-120..-1), floor the jar at 0, log the minutes really taken; earned_seconds is untouched. */
export function adjustJar(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  assertGrownupWriteRate(ctx, uid)
  const childId = arg.uuid(args, 'p_child')
  const minutes = arg.int(args, 'p_minutes')
  const reason = arg.text(args, 'p_reason')
  assertChildAccess(ctx, uid, childId, 'full')
  if (minutes === null || minutes < -120 || minutes > -1 || (reason !== null && !(JAR_ADJUST_REASONS as readonly string[]).includes(reason))) {
    raise('invalid_input')
  }
  const c = ctx.doc.tables.children.find((x) => x.id === childId) as NonNullable<ReturnType<typeof ownedChild>>
  rollDay(ctx, c.id)
  const was = c.balance_seconds
  c.balance_seconds = Math.max(0, was + (minutes as number) * 60)
  c.updated_at = nowIso(ctx)
  if (Math.round((was - c.balance_seconds) / 60) >= 1) {
    logActivity(ctx, c.id, 'adjust', 'parent', uid, {
      minutes: -Math.round((was - c.balance_seconds) / 60), ...(reason !== null ? { reason } : {}),
    })
  }
  return c.balance_seconds
}

/** Devices are not directly updatable: owner and full members rename here. */
export function renameDevice(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const userId = arg.uuid(args, 'p_user')
  const label = (arg.text(args, 'p_label') ?? '').trim().slice(0, 40)
  if (label === '') raise('invalid_input')
  const device = ctx.doc.tables.devices.find((d) => d.user_id === userId)
  if (!device || !childAccessOk(ctx, uid, device.child_id, 'full')) raise('not_owner')
  ;(device as NonNullable<typeof device>).label = label
  return null
}

export function createPairingCode(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const c = accessChild(ctx, uid, arg.uuid(args, 'p_child'), 'full')
  const t = ctx.doc.tables
  t.pairing_codes = t.pairing_codes.filter((p) => Date.parse(p.expires_at) >= ctx.now && p.child_id !== c.id)
  for (let i = 0; i < 5; i++) {
    const code = genCode()
    if (t.pairing_codes.some((p) => p.code === code)) continue
    const expires = isoTs(ctx.now + PAIRING_CODE_LIFETIME_MS) as string
    t.pairing_codes.push({ code, child_id: c.id, created_by: uid, expires_at: expires })
    return { code, expires_at: expires.replace(/Z$/, '+00:00') }
  }
  return raise('try_again')
}

export function joinClass(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const c = ownedChild(ctx, uid, arg.uuid(args, 'p_child'))
  assertNotRateLimited(ctx, uid)
  const code = (arg.text(args, 'p_code') ?? '').trim().toUpperCase()
  const t = ctx.doc.tables
  const cls = t.classes.find((x) => x.join_code === code)
  if (!cls) return recordPairFailure(ctx, uid)
  if (!t.class_members.some((m) => m.class_id === cls.id && m.child_id === c.id)) {
    t.class_members.push({ class_id: cls.id, child_id: c.id, added_by: uid })
  }
  return { class_id: cls.id, name: cls.name }
}

export function classRoster(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const classId = arg.uuid(args, 'p_class')
  const t = ctx.doc.tables
  if (!t.classes.some((c) => c.id === classId && c.teacher_id === uid)) raise('not_owner')
  return t.class_members
    .filter((m) => m.class_id === classId)
    .map((m) => t.children.find((c) => c.id === m.child_id))
    .filter((c): c is NonNullable<typeof c> => c !== undefined)
    .sort((a, b) => a.nickname.localeCompare(b.nickname))
    .map((c) => ({ child_id: c.id, nickname: c.nickname, avatar: c.avatar }))
}

export function consumeRate(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const bucket = arg.text(args, 'p_bucket')
  const limit = arg.int(args, 'p_limit')
  const windowMs = arg.interval(args, 'p_window')
  if (bucket === null || bucket.length < 1 || bucket.length > 40 || limit === null || limit < 1 || limit > 10000
    || windowMs === null || windowMs <= 0 || windowMs > MS_PER_DAY) raise('invalid_input')
  const t = ctx.doc.tables
  t.rate_events = t.rate_events.filter((e) => Date.parse(e.at) >= ctx.now - MS_PER_DAY)
  const used = t.rate_events.filter((e) => e.user_id === uid && e.bucket === bucket && Date.parse(e.at) > ctx.now - (windowMs as number)).length
  if (used >= (limit as number)) return false
  t.rate_events.push({ user_id: uid, bucket: bucket as string, at: nowIso(ctx) })
  return true
}

const GLOBAL_AI = '00000000-0000-0000-0000-000000000000'

export function consumeAiCall(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const limit = Math.max(arg.int(args, 'p_limit') ?? 20, 0)
  const globalLimit = arg.int(args, 'p_global_limit')
  const day = new Date(ctx.now).toISOString().slice(0, 10)
  const t = ctx.doc.tables
  const row = (author: string) => {
    let r = t.ai_usage.find((u) => u.author_id === author && u.day === day)
    if (!r) {
      r = { author_id: author, day, calls: 0 }
      t.ai_usage.push(r)
    }
    return r
  }
  const mine = row(uid)
  if (mine.calls >= limit) return false
  if (globalLimit !== null) {
    const all = row(GLOBAL_AI)
    if (all.calls >= Math.max(globalLimit, 0)) return false
    all.calls += 1
  }
  mine.calls += 1
  return true
}
