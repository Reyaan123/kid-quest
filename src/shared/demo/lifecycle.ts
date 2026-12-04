/**
 * Lazy state changes that the SQL runs inside the hot RPCs: the day rollover (`roll_day`) and the expiry of
 * pending time requests with the grown-up's standing answer (`resolve_expired_requests`, `expire_requests`,
 * `expire_my_requests`).
 */
import { familyTz, logActivity, nowIso, visibleChildIds, type Ctx } from './access'
import { storedGranted } from './round2'
import { MAX_BALANCE_SECONDS, validAutoAnswer } from './rules'
import { dayStart, isoTs, localDate } from './time'
import { type JsonObject } from './types'
import { familyToday } from './views'

/**
 * `roll_day(child)`: when the family-local day differs from `rolled_date`, trim the jar to
 * `settings.carryOverMaxMinutes` (when set) and log the minutes that fell away.
 */
export function rollDay(ctx: Ctx, childId: string): void {
  const c = ctx.doc.tables.children.find((x) => x.id === childId)
  if (!c) return
  const today = familyToday(ctx, childId)
  if (c.rolled_date === today) return
  const carry = c.settings.carryOverMaxMinutes
  const keep = typeof carry === 'number' ? carry * 60 : null
  const was = c.balance_seconds
  c.rolled_date = today
  c.rolled_trim_seconds = 0
  c.updated_at = nowIso(ctx)
  if (keep !== null && was > keep) {
    c.balance_seconds = keep
    c.rolled_trim_seconds = was - keep
    const minutes = Math.round((was - keep) / 60)
    if (minutes >= 1) logActivity(ctx, childId, 'adjust', 'system', null, { minutes: -minutes, reason: 'carry_over' })
  }
}

/** `resolve_expired_requests(child)`: apply `settings.autoAnswer` to every lapsed pending request (else just expire). */
export function resolveExpiredRequests(ctx: Ctx, childId: string): void {
  const t = ctx.doc.tables
  const lapsed = t.time_requests
    .filter((r) => r.child_id === childId && r.status === 'pending' && Date.parse(r.expires_at) <= ctx.now)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  if (lapsed.length === 0) return
  const c = t.children.find((x) => x.id === childId)
  if (!c) return
  const auto = c.settings.autoAnswer
  const tz = familyTz(ctx, childId)
  for (const r of lapsed) {
    if (auto === undefined || !validAutoAnswer(auto)) {
      r.status = 'expired'
      continue
    }
    const rule = auto as JsonObject
    const expiredAt = Date.parse(r.expires_at)
    let give = false
    if (rule.mode === 'give') {
      give = rule.ifPassedToday === false
        || t.quest_log.some((q) => q.child_id === childId && q.passed === true
          && Date.parse(q.created_at) >= dayStart(tz, localDate(expiredAt, tz)) && Date.parse(q.created_at) <= expiredAt)
    }
    if (give) {
      const grant = Math.min(r.minutes, Number(rule.upTo))
      const was = c.balance_seconds
      c.balance_seconds = Math.min(MAX_BALANCE_SECONDS, was + grant * 60)
      c.updated_at = nowIso(ctx)
      const fitted = Math.round((c.balance_seconds - was) / 60)
      Object.assign(r, { status: 'approved', granted_minutes: storedGranted(fitted, grant), decided_at: isoTs(expiredAt), decided_by: null })
      logActivity(ctx, childId, 'decision', 'system', null, {
        request_id: r.id, approved: true, minutes_requested: r.minutes, minutes_granted: fitted, auto: true,
      }, expiredAt)
    } else {
      Object.assign(r, { status: 'denied', granted_minutes: null, decided_at: isoTs(expiredAt), decided_by: null })
      logActivity(ctx, childId, 'decision', 'system', null, {
        request_id: r.id, approved: false, minutes_requested: r.minutes, minutes_granted: 0, auto: true,
      }, expiredAt)
    }
  }
  // After the grants: a request that lapsed yesterday and is settled today is trimmed with the day change.
  rollDay(ctx, childId)
}

/** `expire_requests(child)` */
export const expireRequests = resolveExpiredRequests

/** `expire_my_requests(uid)`: every child the grown-up can see. */
export function expireMyRequests(ctx: Ctx, uid: string): void {
  for (const id of visibleChildIds(ctx, uid)) resolveExpiredRequests(ctx, id)
}
