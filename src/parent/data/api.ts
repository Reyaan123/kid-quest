/**
 * Family data for the parent app (API.md 3, 5). Direct writes only touch the columns parents own
 * (nickname, avatar, settings, schedule, word_list, videos; profile display_name/timezone/teaching/
 * onboarded). Time and pause always go through RPCs.
 */
import { callFunction, supabase } from '../../shared/backend'
import {
  mapActivityList,
  mapChild,
  mapDevice,
  mapFamily,
  mapInsights,
  mapNamedRequest,
  mapProfile,
  mapTodayList,
  mapWeek,
  DEFAULT_RULES,
  DEFAULT_SCHEDULE,
} from '../lib/mappers'
import type {
  ActivityItem,
  AvatarColor,
  ChildInsights,
  ChildRecord,
  ChildToday,
  AdjustReason,
  Device,
  FamilyInfo,
  GradeBand,
  MemberRole,
  NamedRequest,
  Profile,
  RequestNote,
  RequestStatus,
  Rules,
  Schedule,
  Video,
  WeeklySummary,
} from '../lib/model'
import { defaultVideos, titleFromOembed } from '../lib/videos'
import { call, callRpc, mapRes, type Res } from './net'

const CHILD_COLUMNS = 'id, owner_id, nickname, avatar, settings, schedule, word_list, videos, balance_seconds, locked, locked_until, created_at'

// ---------------------------------------------------------------- profile

export async function getProfile(id: string): Promise<Res<Profile>> {
  const r = await call<unknown>((db) => db.from('profiles').select('display_name, timezone, teaching, onboarded').eq('id', id).maybeSingle())
  return mapRes(r, (row) => mapProfile(row, id))
}

export type ProfilePatch = Partial<{ display_name: string; timezone: string; teaching: boolean; onboarded: boolean }>

export const updateProfile = (id: string, patch: ProfilePatch): Promise<Res<unknown>> =>
  call((db) => db.from('profiles').update(patch).eq('id', id))

// --------------------------------------------------------------- children

/** Children this account can read; with `ownerId`, only its own (a member also reads the families it helps in). */
export async function listChildren(ownerId?: string): Promise<Res<ChildRecord[]>> {
  const r = await call<unknown[]>((db) => {
    const q = db.from('children').select(CHILD_COLUMNS)
    return (ownerId ? q.eq('owner_id', ownerId) : q).order('created_at', { ascending: true })
  })
  return mapRes(r, (rows) => (rows ?? []).map(mapChild))
}

export async function getChild(id: string): Promise<Res<ChildRecord>> {
  const r = await call<unknown>((db) => db.from('children').select(CHILD_COLUMNS).eq('id', id).maybeSingle())
  if (!r.ok) return r
  if (!r.data) return { ok: false, error: 'That child isn’t in your family.', code: 'not_found', details: null }
  return { ok: true, data: mapChild(r.data) }
}

export interface NewChild {
  readonly nickname: string
  readonly avatar: AvatarColor
  readonly band: GradeBand
  /** Copy another child's rules and schedule (a second child inherits the first's by default). */
  readonly rules?: Rules
  readonly schedule?: Schedule
}

/** New children start with an empty video list in the database, so the defaults are added here. */
export async function createChild(ownerId: string, c: NewChild): Promise<Res<ChildRecord>> {
  const row = {
    owner_id: ownerId,
    nickname: c.nickname,
    avatar: c.avatar,
    settings: c.rules ?? { ...DEFAULT_RULES, difficulty: c.band },
    schedule: c.schedule ?? DEFAULT_SCHEDULE,
    videos: defaultVideos(c.band),
  }
  const r = await call<unknown>((db) => db.from('children').insert(row).select(CHILD_COLUMNS).single())
  return mapRes(r, mapChild)
}

export type ChildPatch = Partial<{
  nickname: string
  avatar: AvatarColor
  settings: Rules
  schedule: Schedule
  word_list: readonly string[]
  videos: readonly Video[]
}>

export const updateChild = (id: string, patch: ChildPatch): Promise<Res<unknown>> =>
  call((db) => db.from('children').update(patch).eq('id', id))

export const saveRules = (id: string, rules: Rules, schedule: Schedule): Promise<Res<unknown>> => updateChild(id, { settings: rules, schedule })

export const deleteChild = (id: string): Promise<Res<unknown>> => call((db) => db.from('children').delete().eq('id', id))

// ------------------------------------------------------------- read models

export async function today(): Promise<Res<ChildToday[]>> {
  return mapRes(await callRpc<unknown>('today_overview'), mapTodayList)
}

export async function activity(child: string | null, day: string): Promise<Res<ActivityItem[]>> {
  return mapRes(await callRpc<unknown>('activity_feed', { p_child: child, p_day: day }), mapActivityList)
}

export async function week(child: string, weekStart: string): Promise<Res<WeeklySummary>> {
  return mapRes(await callRpc<unknown>('weekly_summary', { p_child: child, p_week_start: weekStart }), mapWeek)
}

export async function insights(child: string): Promise<Res<ChildInsights>> {
  return mapRes(await callRpc<unknown>('child_insights', { p_child: child }), mapInsights)
}

export async function requests(days = 30): Promise<Res<NamedRequest[]>> {
  const r = await callRpc<unknown>('list_requests', { p_days: days })
  return mapRes(r, (rows) => (Array.isArray(rows) ? rows.map(mapNamedRequest) : []))
}

// ----------------------------------------------------------------- actions

export interface Decision {
  readonly status: RequestStatus
  readonly grantedMinutes: number | null
}

export async function decide(id: string, approve: boolean, minutes?: number, note?: RequestNote): Promise<Res<Decision>> {
  const args: Record<string, unknown> = { p_id: id, p_approve: approve }
  if (approve && minutes !== undefined) args.p_minutes = minutes
  // Only sent when set, so an older server without p_note still answers.
  if (note) args.p_note = note
  const r = await callRpc<{ status?: string; granted_minutes?: number | null }>('decide_request', args)
  return mapRes(r, (d) => ({ status: (d?.status as RequestStatus) ?? (approve ? 'approved' : 'denied'), grantedMinutes: d?.granted_minutes ?? null }))
}

export const addBonus = (child: string, minutes: number): Promise<Res<number>> => callRpc<number>('add_bonus', { p_child: child, p_minutes: minutes })

/** Take minutes back (API.md 14.3). `minutes` is positive here; returns the new balance in seconds. */
export const adjustJar = (child: string, minutes: number, reason: Exclude<AdjustReason, 'carry_over'> | null): Promise<Res<number>> =>
  callRpc<number>('adjust_jar', { p_child: child, p_minutes: -Math.abs(Math.round(minutes)), p_reason: reason })

export type PauseMode = 'hour' | 'tomorrow' | 'indefinite' | 'off'

export const setPause = (child: string, mode: PauseMode): Promise<Res<unknown>> => callRpc('set_pause', { p_child: child, p_mode: mode })

// ----------------------------------------------------------------- devices

export async function listDevices(child: string): Promise<Res<Device[]>> {
  const r = await call<unknown[]>((db) =>
    db.from('devices').select('user_id, label, paired_at, last_seen').eq('child_id', child).order('paired_at', { ascending: false }),
  )
  return mapRes(r, (rows) => (rows ?? []).map(mapDevice))
}

/** Every device of every own child: used for "Maya's iPad · active 4 min ago" lines. */
export async function listAllDevices(): Promise<Res<(Device & { childId: string })[]>> {
  const r = await call<{ child_id?: string }[]>((db) => db.from('devices').select('user_id, child_id, label, paired_at, last_seen').order('paired_at', { ascending: false }))
  return mapRes(r, (rows) => (rows ?? []).map((row) => ({ ...mapDevice(row), childId: String(row.child_id ?? '') })))
}

export const renameDevice = (userId: string, label: string): Promise<Res<unknown>> => callRpc('rename_device', { p_user: userId, p_label: label })

export const unlinkDevice = (userId: string): Promise<Res<unknown>> => call((db) => db.from('devices').delete().eq('user_id', userId))

export interface PairingCode {
  readonly code: string
  readonly expiresAt: string
}

export async function createPairingCode(child: string): Promise<Res<PairingCode>> {
  const r = await callRpc<{ code?: string; expires_at?: string } | string>('create_pairing_code', { p_child: child })
  if (!r.ok) return r
  const code = typeof r.data === 'string' ? r.data : r.data?.code
  const expiresAt = typeof r.data === 'object' && r.data?.expires_at ? r.data.expires_at : new Date(Date.now() + 15 * 60_000).toISOString()
  return code ? { ok: true, data: { code, expiresAt } } : { ok: false, error: 'Couldn’t make a code just now. Try again.', code: 'try_again', details: null }
}

// ----------------------------------------------------------------- classes

export async function joinClass(code: string, child: string): Promise<Res<{ name: string }>> {
  const r = await callRpc<{ class_id: string; name: string } | null>('join_class', { p_code: code, p_child: child })
  if (!r.ok) return r
  return r.data ? { ok: true, data: { name: r.data.name } } : { ok: false, error: 'That class code didn’t work. Check it with the teacher.', code: 'invalid_code', details: null }
}

export async function childClasses(child: string): Promise<Res<{ id: string; name: string }[]>> {
  const r = await call<{ classes: { id: string; name: string } | { id: string; name: string }[] | null }[]>((db) =>
    db.from('class_members').select('classes(id, name)').eq('child_id', child),
  )
  return mapRes(r, (rows) => (rows ?? []).flatMap((m) => (Array.isArray(m.classes) ? m.classes : m.classes ? [m.classes] : [])))
}

// ---------------------------------------------------------------- family (API.md 14.7)

export interface Invite {
  readonly code: string
  readonly role: MemberRole
  readonly expiresAt: string
}

export async function createInvite(role: MemberRole): Promise<Res<Invite>> {
  const r = await callRpc<{ code?: string; role?: string; expires_at?: string }>('create_invite', { p_role: role })
  if (!r.ok) return r
  const code = r.data?.code
  if (!code) return { ok: false, error: 'Couldn’t make a code just now. Try again.', code: 'try_again', details: null }
  return { ok: true, data: { code, role: r.data?.role === 'requests' ? 'requests' : 'full', expiresAt: r.data?.expires_at ?? new Date(Date.now() + 86_400_000).toISOString() } }
}

export interface Joined {
  readonly ownerId: string
  readonly ownerName: string
  readonly role: MemberRole
}

/** A bad, used or expired code answers null on the server: reported here as code 'invalid_code'. */
export async function acceptInvite(code: string): Promise<Res<Joined>> {
  const r = await callRpc<{ owner_id?: string; owner_name?: string; role?: string } | null>('accept_invite', { p_code: code })
  if (!r.ok) {
    if (r.code === 'invalid_input') return { ...r, error: 'That’s your own invite code. Send it to the grown-up you want to add.' }
    if (r.code === 'already_member') return { ...r, error: 'You’re already in this family, so nothing changed. Your role stays the same.' }
    return r
  }
  if (!r.data?.owner_id) return { ok: false, error: 'That code didn’t work. It may have been used or run out. Ask for a new one.', code: 'invalid_code', details: null }
  return { ok: true, data: { ownerId: r.data.owner_id, ownerName: r.data.owner_name || 'Grown-up', role: r.data.role === 'requests' ? 'requests' : 'full' } }
}

export async function listFamily(): Promise<Res<FamilyInfo>> {
  return mapRes(await callRpc<unknown>('list_family'), mapFamily)
}

export const removeMember = (memberId: string): Promise<Res<unknown>> => callRpc('remove_member', { p_member: memberId })

/** Owner only (API.md 15.4): change a helper's role without removing and re-inviting them. */
export const setMemberRole = (ownerId: string, memberId: string, role: MemberRole): Promise<Res<unknown>> =>
  callRpc('set_member_role', { p_family: ownerId, p_user: memberId, p_role: role })

// ------------------------------------------------------------- server info / push (API.md 15.1, 15.8)

export interface ServerInfo {
  readonly features: readonly string[]
  /** Web Push application server key, or null when push isn't set up on this server. */
  readonly vapidPublicKey: string | null
}

/** server_features(): an object on new servers, a bare array on older ones. */
export async function serverInfo(): Promise<Res<ServerInfo>> {
  const r = await callRpc<unknown>('server_features')
  return mapRes(r, (d) => {
    if (Array.isArray(d)) return { features: d.filter((f): f is string => typeof f === 'string'), vapidPublicKey: null }
    const o = (d ?? {}) as { features?: unknown; vapid_public_key?: unknown }
    const features = Array.isArray(o.features) ? o.features.filter((f): f is string => typeof f === 'string') : []
    const key = typeof o.vapid_public_key === 'string' && o.vapid_public_key.length > 0 ? o.vapid_public_key : null
    return { features, vapidPublicKey: key }
  })
}

export const savePushSubscription = (endpoint: string, p256dh: string, auth: string): Promise<Res<unknown>> =>
  callRpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth })

export const deletePushSubscription = (endpoint: string): Promise<Res<unknown>> => callRpc('delete_push_subscription', { p_endpoint: endpoint })
export const leaveFamily = (ownerId: string): Promise<Res<unknown>> => callRpc('leave_family', { p_owner: ownerId })
export const revokeInvite = (code: string): Promise<Res<unknown>> => callRpc('revoke_invite', { p_code: code })

// ------------------------------------------------------------------ videos

const OEMBED_TIMEOUT_MS = 4000

/** YouTube oEmbed title with a 4 s timeout; falls back to "YouTube video" (P12.2). */
export async function videoTitle(id: string): Promise<string> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), OEMBED_TIMEOUT_MS)
  try {
    const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
    return res.ok ? titleFromOembed(await res.json()) : 'YouTube video'
  } catch {
    return 'YouTube video'
  } finally {
    window.clearTimeout(timer)
  }
}

// ----------------------------------------------------------------- account

const EXPORT_ROWS = 5000

/**
 * "Download my data" (critique M8): every row this grown-up owns that the API lets them read,
 * as one JSON document. Activity and practice are capped at the newest 5000 rows each.
 */
export async function exportFamily(userId: string, server = false): Promise<Res<Record<string, unknown>>> {
  // The server document (API.md 14.6) is complete and bounded; the client export is the fallback for older servers.
  if (server) return mapRes(await callRpc<Record<string, unknown>>('export_family'), (d) => d ?? {})
  const read = (table: string, columns = '*', order = 'created_at') =>
    call<unknown[]>((db) => db.from(table).select(columns).order(order, { ascending: false }).limit(EXPORT_ROWS))
  const [profile, children, devices, requestsRes, practice, events] = await Promise.all([
    call<unknown>((db) => db.from('profiles').select('display_name, timezone, teaching, onboarded, created_at').eq('id', userId).maybeSingle()),
    read('children', CHILD_COLUMNS),
    read('devices', 'child_id, label, paired_at, last_seen', 'paired_at'),
    read('time_requests', 'id, child_id, minutes, reason, status, granted_minutes, created_at, expires_at, decided_at'),
    read('quest_log', 'child_id, subject, correct, total, passed, seconds_awarded, created_at, detail'),
    read('activity_events', 'child_id, at, ended_at, kind, actor, data', 'at'),
  ])
  const parts = { profile, children, devices, requests: requestsRes, practice, activity: events }
  const failed = Object.values(parts).find((r) => !r.ok)
  if (failed && !failed.ok) return failed
  const data: Record<string, unknown> = { exported_at: new Date().toISOString(), app: 'Minute Jar' }
  for (const [k, r] of Object.entries(parts)) if (r.ok) data[k] = r.data
  return { ok: true, data }
}

export async function deleteAccount(): Promise<Res<unknown>> {
  const r = await callFunction<unknown>('delete-account', {})
  return r.ok ? { ok: true, data: r.data } : { ok: false, error: r.error, code: null, details: null }
}

export async function signOut(): Promise<void> {
  try {
    await supabase()?.auth.signOut()
  } catch {
    /* already signed out */
  }
}
