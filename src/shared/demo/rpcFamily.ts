/** Second grown-up (invites and members), data export and the feature list: ports of the family2 migration. */
import { grownupName, nowIso, requireGrownup, type Ctx } from './access'
import * as arg from './args'
import { genCode } from './ids'
import { recordMemberEvent, revokeMemberCodes } from './round2'
import { SERVER_FEATURES } from './rules'
import { assertNotRateLimited, recordPairFailure } from './rpcKid'
import { isoTs, MS_PER_HOUR, MS_PER_MINUTE } from './time'
import { raise, type FamilyRole, type Json, type JsonObject } from './types'
import { requestJson } from './views'

const INVITE_LIFETIME_MS = 24 * MS_PER_HOUR
const MAX_LIVE_INVITES = 5
const MAX_MEMBERS = 5
const MAX_FAMILIES = 3
const ROLES: readonly string[] = ['full', 'requests']
const EXPORT_LIMIT = 3

/** `server_features()` */
export const serverFeatures = (): Json => ({ features: [...SERVER_FEATURES], vapid_public_key: null })

const profileName = (ctx: Ctx, id: string): string => grownupName(ctx, id) ?? 'Grown-up'

export function createInvite(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const role = arg.text(args, 'p_role')
  if (role === null || !ROLES.includes(role)) raise('invalid_input')
  const t = ctx.doc.tables
  t.invite_codes = t.invite_codes.filter((i) => !(i.owner_id === uid && Date.parse(i.expires_at) < ctx.now))
  if (t.invite_codes.filter((i) => i.owner_id === uid).length >= MAX_LIVE_INVITES) raise('too_many_invites')
  for (let i = 0; i < 5; i++) {
    const code = genCode()
    if (t.invite_codes.some((x) => x.code === code)) continue
    const expires = isoTs(ctx.now + INVITE_LIFETIME_MS) as string
    t.invite_codes.push({ code, owner_id: uid, role: role as FamilyRole, created_at: nowIso(ctx), expires_at: expires })
    return { code, role: role as string, expires_at: expires }
  }
  return raise('try_again')
}

export function acceptInvite(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const code = (arg.text(args, 'p_code') ?? '').trim().toUpperCase()
  assertNotRateLimited(ctx, uid)
  const t = ctx.doc.tables
  const inv = t.invite_codes.find((i) => i.code === code && Date.parse(i.expires_at) > ctx.now)
  if (!inv) return recordPairFailure(ctx, uid)
  if (inv.owner_id === uid) raise('invalid_input')
  const existing = t.family_members.find((m) => m.owner_id === inv.owner_id && m.member_id === uid)
  if (!existing) {
    if (t.family_members.filter((m) => m.owner_id === inv.owner_id).length >= MAX_MEMBERS) raise('too_many_members')
    if (t.family_members.filter((m) => m.member_id === uid).length >= MAX_FAMILIES) raise('too_many_families')
  }
  // Already in this family: the role stays and the code is not used up (the raise rolls the call back).
  if (existing) raise('already_member')
  t.invite_codes = t.invite_codes.filter((i) => i.code !== code)
  t.family_members.push({ owner_id: inv.owner_id, member_id: uid, role: inv.role, created_at: nowIso(ctx) })
  recordMemberEvent(ctx, inv.owner_id, 'member_joined', uid, uid, inv.role)
  return { owner_id: inv.owner_id, owner_name: profileName(ctx, inv.owner_id), role: inv.role }
}

export function listFamily(ctx: Ctx): Json {
  const uid = requireGrownup(ctx)
  const t = ctx.doc.tables
  const byCreated = <T extends { created_at: string }>(a: T, b: T) => a.created_at.localeCompare(b.created_at)
  return {
    members: t.family_members.filter((m) => m.owner_id === uid).sort(byCreated)
      .map((m) => ({ member_id: m.member_id, display_name: profileName(ctx, m.member_id), role: m.role, created_at: isoTs(Date.parse(m.created_at)) })),
    invites: t.invite_codes.filter((i) => i.owner_id === uid && Date.parse(i.expires_at) > ctx.now).sort(byCreated)
      .map((i) => ({ code: i.code, role: i.role, expires_at: isoTs(Date.parse(i.expires_at)) })),
    member_of: t.family_members.filter((m) => m.member_id === uid).sort(byCreated)
      .map((m) => ({ owner_id: m.owner_id, owner_name: profileName(ctx, m.owner_id), role: m.role, created_at: isoTs(Date.parse(m.created_at)) })),
  }
}

function removeMembership(ctx: Ctx, owner: string | null, member: string | null, kind: 'member_removed' | 'member_left'): Json {
  const t = ctx.doc.tables
  const row = t.family_members.find((m) => m.owner_id === owner && m.member_id === member)
  if (!row || owner === null || member === null) return raise('not_found')
  t.family_members = t.family_members.filter((m) => m !== row)
  recordMemberEvent(ctx, owner, kind, kind === 'member_left' ? member : owner, member, row.role)
  revokeMemberCodes(ctx, owner, member)
  return null
}

/** The owner removes a member. */
export const removeMember = (ctx: Ctx, args: arg.Args): Json =>
  removeMembership(ctx, requireGrownup(ctx), arg.uuid(args, 'p_member'), 'member_removed')
/** A member leaves. */
export const leaveFamily = (ctx: Ctx, args: arg.Args): Json =>
  removeMembership(ctx, arg.uuid(args, 'p_owner'), requireGrownup(ctx), 'member_left')

/** `set_member_role(p_family, p_user, p_role)`: the owner changes a member's role. */
export function setMemberRole(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const family = arg.uuid(args, 'p_family')
  const user = arg.uuid(args, 'p_user')
  const role = arg.text(args, 'p_role')
  if (family !== uid) raise('not_owner')
  if (role === null || !ROLES.includes(role)) raise('invalid_input')
  const member = ctx.doc.tables.family_members.find((m) => m.owner_id === uid && m.member_id === user)
  if (!member) return raise('not_found')
  if (member.role === role) return null
  const from = member.role
  member.role = role as FamilyRole
  recordMemberEvent(ctx, uid, 'role_changed', uid, member.member_id, member.role, from)
  if (member.role === 'requests') revokeMemberCodes(ctx, uid, member.member_id)
  return null
}

export function revokeInvite(ctx: Ctx, args: arg.Args): Json {
  const uid = requireGrownup(ctx)
  const code = (arg.text(args, 'p_code') ?? '').trim().toUpperCase()
  const t = ctx.doc.tables
  const before = t.invite_codes.length
  t.invite_codes = t.invite_codes.filter((i) => !(i.code === code && i.owner_id === uid))
  if (t.invite_codes.length === before) raise('not_found')
  return null
}

const EXPORT_QUEST_LOG = 5000
const EXPORT_ACTIVITY = 10000
const EXPORT_REQUESTS = 2000

/** One JSON document with everything the family's owner can read; bounded, and three a minute. */
export function exportFamily(ctx: Ctx): Json {
  const uid = requireGrownup(ctx)
  const t = ctx.doc.tables
  const recent = t.rate_events.filter((r) => r.user_id === uid && r.bucket === 'export_family' && Date.parse(r.at) > ctx.now - MS_PER_MINUTE)
  if (recent.length >= EXPORT_LIMIT) raise('rate_limited')
  t.rate_events.push({ user_id: uid, bucket: 'export_family', at: nowIso(ctx) })
  const mine = t.children.filter((c) => c.owner_id === uid).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
  const ids = new Set(mine.map((c) => c.id))
  const newest = <T extends { id: number | string }>(rows: readonly T[], at: (r: T) => string, limit: number) =>
    [...rows].sort((a, b) => at(b).localeCompare(at(a)) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)).slice(0, limit)
  const logs = t.quest_log.filter((q) => ids.has(q.child_id))
  const events = t.activity_events.filter((e) => ids.has(e.child_id))
  const requests = t.time_requests.filter((r) => ids.has(r.child_id))
  const profile = t.profiles.find((p) => p.id === uid)
  return {
    format: 'minute-jar-export', version: 1, exported_at: isoTs(ctx.now),
    truncated: { quest_log: logs.length > EXPORT_QUEST_LOG, activity: events.length > EXPORT_ACTIVITY, requests: requests.length > EXPORT_REQUESTS },
    profile: profile ? { display_name: profile.display_name, timezone: profile.timezone, created_at: isoTs(Date.parse(profile.created_at)) } : null,
    children: mine.map((c) => ({
      id: c.id, nickname: c.nickname, avatar: c.avatar, settings: c.settings, schedule: c.schedule, word_list: c.word_list,
      videos: c.videos as unknown as Json, balance_seconds: c.balance_seconds, stars: c.stars, quests_done: c.quests_done,
      created_at: isoTs(Date.parse(c.created_at)),
    })),
    devices: t.devices.filter((d) => ids.has(d.child_id)).sort((a, b) => a.paired_at.localeCompare(b.paired_at) || a.label.localeCompare(b.label))
      .map((d) => ({ child_id: d.child_id, label: d.label, paired_at: isoTs(Date.parse(d.paired_at)), last_seen: isoTs(Date.parse(d.last_seen)) })),
    quest_log: newest(logs, (q) => q.created_at, EXPORT_QUEST_LOG).map((q): JsonObject => ({
      child_id: q.child_id, subject: q.subject, correct: q.correct, total: q.total, passed: q.passed, seconds_awarded: q.seconds_awarded,
      duration_s: q.duration_s, at: isoTs(Date.parse(q.created_at)), detail: q.detail as unknown as Json,
    })),
    requests: newest(requests, (r) => r.created_at, EXPORT_REQUESTS)
      .map((r) => ({ ...requestJson(ctx, r), decided_by_you: r.decided_by === null ? null : r.decided_by === uid })),
    activity: newest(events, (e) => e.at, EXPORT_ACTIVITY).map((e) => ({
      child_id: e.child_id, at: isoTs(Date.parse(e.at)), ended_at: e.ended_at === null ? null : isoTs(Date.parse(e.ended_at)),
      kind: e.kind, actor: e.actor, data: e.data,
    })),
    members: t.family_members.filter((m) => m.owner_id === uid).sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((m) => ({ display_name: ctx.doc.tables.profiles.find((p) => p.id === m.member_id)?.display_name ?? '', role: m.role, created_at: isoTs(Date.parse(m.created_at)) })),
  }
}
