/**
 * Parity with supabase/tests/09_family2.sql: auto-answer, take-back, late play, request notes, a second grown-up,
 * device names, practice duration, daily play cap, carry-over, holidays, setup flag, export and the feature list.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { deviceChild, type Ctx } from './access'
import { DEFAULT_SCHEDULE, SERVER_FEATURES, validOverrides, validSchedule, validSettings, validWordList } from './rules'
import { harness, T0, type Harness } from './testkit'
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from './time'
import type { JsonObject } from './types'

type Data = Record<string, unknown>

async function ok<T = Data>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await p
  expect(error).toBeNull()
  return data as T
}

async function fails(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<{ code: string; message: string; details: string | null }> {
  const { error } = await p
  expect(error).not.toBeNull()
  return error as { code: string; message: string; details: string | null }
}

const base = { minutesPerQuest: 10, dailyMaxMinutes: 60, questionsPerQuest: 5, passMark: 4, difficulty: 1 }

const X = '00000000-0000-4000-8000-0000000000e1'
const M1 = '00000000-0000-4000-8000-0000000000d1'
const M2 = '00000000-0000-4000-8000-0000000000d2'

function addGrownup(h: Harness, id: string, name: string): void {
  h.mutate((doc) => {
    const now = new Date(h.now()).toISOString()
    doc.users.push({ id, email: `${name.toLowerCase()}@example.test`, is_anonymous: false, user_metadata: { display_name: name }, created_at: now })
    doc.tables.profiles.push({ id, display_name: name, timezone: 'America/Los_Angeles', teaching: false, onboarded: true, created_at: now })
  })
}

const as = (h: Harness, id: string) => h.parent.auth._signInAs(id)

function setMaya(h: Harness, patch: Record<string, unknown>): void {
  h.mutate((doc) => {
    const c = doc.tables.children.find((x) => x.id === h.ids.maya)
    if (c) Object.assign(c, patch)
  })
}

function mayaSettings(h: Harness, extra: JsonObject): void {
  setMaya(h, { settings: { ...base, ...extra } })
}

/** A pending request that expired `agoMin` minutes ago (asked 10 minutes before that). */
function lapsed(h: Harness, child: string, minutes = 10, status: 'pending' | 'cancelled' = 'pending', agoMin = 10): string {
  const id = `00000000-0000-4000-8000-${String(h.doc().tables.time_requests.length + 5000).padStart(12, '0')}`
  h.mutate((doc) => {
    doc.tables.time_requests.push({
      id, child_id: child, minutes, reason: 'finish_game', status, granted_minutes: null,
      created_at: new Date(h.now() - (agoMin + 10) * MS_PER_MINUTE).toISOString(), expires_at: new Date(h.now() - agoMin * MS_PER_MINUTE).toISOString(),
      decided_at: null, decided_by: null, note: null,
    })
  })
  return id
}

const requestRow = (h: Harness, id: string) => h.doc().tables.time_requests.find((r) => r.id === id)
const mayaRow = (h: Harness) => h.doc().tables.children.find((c) => c.id === h.ids.maya) as ReturnType<Harness['doc']>['tables']['children'][number]

function pass(h: Harness, child: string, agoMs: number): void {
  h.mutate((doc) => {
    doc.seq.quest_log += 1
    doc.tables.quest_log.push({
      id: doc.seq.quest_log, child_id: child, lesson_id: null, subject: 'math', correct: 5, total: 5, seconds_awarded: 600,
      created_at: new Date(h.now() - agoMs).toISOString(), passed: true, detail: null, duration_s: null,
    })
  })
}

describe('feature list', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
  })

  it('is on kid_state, every today_overview row and server_features', async () => {
    const features = [...SERVER_FEATURES]
    expect(await ok(h.kid.rpc('kid_state'))).toMatchObject({ features })
    const rows = await ok<Data[]>(h.parent.rpc('today_overview'))
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) expect(r).toMatchObject({ features, role: 'owner' })
    expect(await ok(h.kid.rpc('server_features'))).toEqual({ features, vapid_public_key: null })
    expect(features).not.toContain('push')
    expect(features).toEqual(expect.arrayContaining(['detail_by_role', 'requests_limits', 'member_roles', 'one_open_quest', 'late_play_v2', 'jar_events']))
    expect(features).toEqual(expect.arrayContaining(['auto_answer', 'jar_adjust']))
  })

  it('answers `auth` for a request with no user (not not_paired)', () => {
    const ctx = { doc: h.doc(), uid: null, now: h.now(), newId: () => 'x' } satisfies Ctx
    expect(() => deviceChild(ctx)).toThrow('auth')
  })
})

describe('validators', () => {
  it('autoAnswer, play cap and carry-over', () => {
    expect(validSettings({ ...base, autoAnswer: { mode: 'give', upTo: 10, ifPassedToday: true } })).toBe(true)
    for (const bad of [
      { mode: 'maybe', upTo: 10, ifPassedToday: true }, { mode: 'give', upTo: 7, ifPassedToday: true },
      { mode: 'give', upTo: 10, ifPassedToday: 'yes' }, { mode: 'give', upTo: 10, ifPassedToday: true, x: 1 }, { mode: 'give', upTo: 10 }, null, 'give',
    ]) expect(validSettings({ ...base, autoAnswer: bad })).toBe(false)
    expect(validSettings({ ...base, dailyPlayMaxMinutes: 15, carryOverMaxMinutes: 0 })).toBe(true)
    expect(validSettings({ ...base, dailyPlayMaxMinutes: 300, carryOverMaxMinutes: 120 })).toBe(true)
    for (const bad of [{ dailyPlayMaxMinutes: 14 }, { dailyPlayMaxMinutes: 301 }, { carryOverMaxMinutes: 121 }, { carryOverMaxMinutes: -1 }]) {
      expect(validSettings({ ...base, ...bad })).toBe(false)
    }
  })

  it('word lists keep capitals and two-word items', () => {
    expect(validWordList(['Wednesday', 'ice cream', "Don't", 'well-known', "o'clock"])).toBe(true)
    expect(validWordList(['ice cream cone'])).toBe(false)
    for (const bad of ['ice  cream', ' ice', 'ice ', 'ice -cream', 'a', '-ab', 'ab-', 'ab1', 'café']) expect(validWordList([bad])).toBe(false)
    expect(validWordList(['Cat', 'cat'])).toBe(false)
    expect(validWordList(['Ice cream', 'ice CREAM'])).toBe(false)
    expect(validWordList(['a'.repeat(30)])).toBe(true)
    expect(validWordList(['a'.repeat(31)])).toBe(false)
    expect(validWordList(['cat', 'dog', "don't", 'well-known'])).toBe(true)
  })

  it('holiday ranges', () => {
    const sched = (overrides: unknown) => ({ ...DEFAULT_SCHEDULE, overrides }) as JsonObject
    const r = (from: string, to: string, type = 'free') => ({ from, to, type })
    expect(validSchedule(sched([r('2026-12-20', '2027-01-03')]))).toBe(true)
    expect(validSchedule(sched([]))).toBe(true)
    const ten = Array.from({ length: 10 }, (_, i) => r(`2026-12-${String(i + 1).padStart(2, '0')}`, `2026-12-${String(i + 1).padStart(2, '0')}`))
    expect(validSchedule(sched(ten))).toBe(true)
    expect(validSchedule(sched([...ten, r('2026-12-11', '2026-12-11')]))).toBe(false)
    for (const bad of [
      r('2027-01-03', '2026-12-20'), r('2026-02-30', '2026-03-01'), r('2026-12-20', '2026-12-21', 'school'),
      { ...r('2026-12-20', '2026-12-21'), x: 1 }, r('2026-1-2', '2026-12-21'), r('2026-01-01', '2026-12-31'),
    ]) expect(validSchedule(sched([bad]))).toBe(false)
    expect(validOverrides({ from: '2026-12-20' })).toBe(false)
  })
})

describe('auto-answer on lazy expiry', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    setMaya(h, { balance_seconds: 1000, earned_date: null, earned_seconds: 0 })
    h.mutate((doc) => {
      doc.tables.time_requests = doc.tables.time_requests.filter((r) => r.child_id !== h.ids.maya)
      doc.tables.quest_log = doc.tables.quest_log.filter((q) => q.child_id !== h.ids.maya)
    })
  })
  const auto = (mode: string, upTo: number, ifPassedToday: boolean) => mayaSettings(h, { autoAnswer: { mode, upTo, ifPassedToday } })
  const lastDecision = () => h.doc().tables.activity_events.filter((e) => e.child_id === h.ids.maya && e.kind === 'decision' && e.data.auto === true).pop()

  it('without a rule a lapsed request just expires', async () => {
    const id = lapsed(h, h.ids.maya)
    await ok(h.kid.rpc('kid_state'))
    expect(requestRow(h, id)?.status).toBe('expired')
    expect(lastDecision()).toBeUndefined()
  })

  it('deny: denied by the system at the moment it lapsed', async () => {
    auto('deny', 10, true)
    const id = lapsed(h, h.ids.maya)
    const state = await ok<{ last_request: Data }>(h.kid.rpc('kid_state'))
    expect(state.last_request.status).toBe('denied')
    const r = requestRow(h, id)
    expect(r).toMatchObject({ status: 'denied', granted_minutes: null, decided_by: null })
    expect(r?.decided_at).toBe(r?.expires_at)
    expect(lastDecision()).toMatchObject({
      actor: 'system', actor_id: null, data: { request_id: id, auto: true, approved: false, minutes_granted: 0, minutes_requested: 10 },
    })
  })

  it('give: grants the lesser of asked and upTo, with a system event', async () => {
    auto('give', 5, false)
    const id = lapsed(h, h.ids.maya, 10)
    await ok(h.kid.rpc('kid_state'))
    expect(requestRow(h, id)).toMatchObject({ status: 'approved', granted_minutes: 5, decided_by: null })
    expect(mayaRow(h).balance_seconds).toBe(1300)
    expect(lastDecision()?.data).toEqual({ request_id: id, auto: true, approved: true, minutes_granted: 5, minutes_requested: 10 })
  })

  it('give only after a passed set: before the request expired, today, family-local', async () => {
    auto('give', 10, true)
    let id = lapsed(h, h.ids.maya)
    await ok(h.kid.rpc('kid_state'))
    expect(requestRow(h, id)?.status).toBe('denied')

    pass(h, h.ids.maya, 5 * MS_PER_MINUTE) // after the 10-minutes-ago expiry
    id = lapsed(h, h.ids.maya)
    await ok(h.kid.rpc('kid_state'))
    expect(requestRow(h, id)?.status).toBe('denied')

    h.mutate((doc) => { doc.tables.quest_log = [] })
    pass(h, h.ids.maya, 26 * MS_PER_HOUR) // yesterday
    id = lapsed(h, h.ids.maya)
    await ok(h.kid.rpc('kid_state'))
    expect(requestRow(h, id)?.status).toBe('denied')

    h.mutate((doc) => { doc.tables.quest_log = [] })
    pass(h, h.ids.maya, 15 * MS_PER_MINUTE) // between asking and expiry
    id = lapsed(h, h.ids.maya)
    await ok(h.kid.rpc('kid_state'))
    expect(requestRow(h, id)).toMatchObject({ status: 'approved', granted_minutes: 10 })
    expect(mayaRow(h).balance_seconds).toBe(1600)
  })

  it('clamps at 24 h and logs the minutes that really fit', async () => {
    auto('give', 15, false)
    setMaya(h, { balance_seconds: 86_400 - 100 })
    const id = lapsed(h, h.ids.maya, 15)
    await ok(h.kid.rpc('kid_state'))
    expect(mayaRow(h).balance_seconds).toBe(86_400)
    expect(requestRow(h, id)?.granted_minutes).toBe(2)
    expect(lastDecision()?.data.minutes_granted).toBe(2)
  })

  it('never touches cancelled or unexpired requests', async () => {
    auto('give', 10, false)
    const cancelled = lapsed(h, h.ids.maya, 10, 'cancelled')
    const open = lapsed(h, h.ids.maya, 10, 'pending', -5)
    await ok(h.kid.rpc('kid_state'))
    expect(requestRow(h, cancelled)?.status).toBe('cancelled')
    expect(requestRow(h, open)?.status).toBe('pending')
    expect(lastDecision()).toBeUndefined()
  })

  it('applies at every entry point and answers not_pending for a late grown-up', async () => {
    auto('deny', 10, false)
    const a = lapsed(h, h.ids.maya)
    const err = await fails(h.parent.rpc('decide_request', { p_id: a, p_approve: true }))
    expect(err).toMatchObject({ code: 'P0001', message: 'not_pending', details: 'denied' })

    h.mutate((doc) => { doc.tables.time_requests = [] })
    const b = lapsed(h, h.ids.maya)
    const rows = await ok<Data[]>(h.parent.rpc('list_requests'))
    expect(rows.find((r) => r.id === b)?.status).toBe('denied')

    const c = lapsed(h, h.ids.maya)
    const feed = await ok<Data[]>(h.parent.rpc('activity_feed', { p_child: h.ids.maya }))
    expect(feed.filter((e) => e.kind === 'decision' && (e.data as Data).request_id === c)).toHaveLength(1)

    const d = lapsed(h, h.ids.maya)
    const overview = await ok<Data[]>(h.parent.rpc('today_overview'))
    expect(overview.find((r) => (r.child as Data).id === h.ids.maya)?.pending_request).toBeNull()
    expect(requestRow(h, d)?.status).toBe('denied')

    setMaya(h, { balance_seconds: 0 })
    const e = lapsed(h, h.ids.maya)
    const fresh = await ok<Data>(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))
    expect(fresh.status).toBe('pending')
    expect(requestRow(h, e)?.status).toBe('denied')
  })
})

describe('adjust_jar', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    setMaya(h, { balance_seconds: 1800, earned_seconds: 700 })
  })
  const events = () => h.doc().tables.activity_events.filter((e) => e.child_id === h.ids.maya && e.kind === 'adjust')

  it('takes minutes, logs what was really taken, keeps earned_seconds, floors at zero', async () => {
    expect(await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -10, p_reason: 'consequence' }))).toBe(1200)
    expect(events().pop()).toMatchObject({ actor: 'parent', actor_id: h.ids.parent, data: { minutes: -10, reason: 'consequence' } })
    expect(mayaRow(h).earned_seconds).toBe(700)
    expect(await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -5 }))).toBe(900)
    expect(events().pop()?.data).toEqual({ minutes: -5 })
    expect(await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -3, p_reason: 'undo' }))).toBe(720)
    expect(await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -120, p_reason: 'mistake' }))).toBe(0)
    expect(events().pop()?.data.minutes).toBe(-12)
    expect(await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -10 }))).toBe(0)
    expect(events()).toHaveLength(4)
  })

  it('rejects bad input and everyone who is not a full-access grown-up', async () => {
    for (const minutes of [0, 5, -121, null]) {
      expect((await fails(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: minutes }))).message).toBe('invalid_input')
    }
    expect((await fails(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -5, p_reason: 'because' }))).message).toBe('invalid_input')
    addGrownup(h, X, 'Xena')
    as(h, X)
    expect((await fails(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -5 }))).message).toBe('not_owner')
    expect((await fails(h.kid.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -5 }))).message).toBe('not_owner')
  })
})

describe('late play and "playing"', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    h.mutate((doc) => { doc.tables.activity_events = doc.tables.activity_events.filter((e) => !(e.child_id === h.ids.maya && e.kind === 'play')) })
    // Maya: school windows 15:00-19:30, bedtime 20:00 on weekdays; T0 is Wed 15:30 in LA.
    setMaya(h, { schedule: { ...DEFAULT_SCHEDULE, enabled: true }, balance_seconds: 3000 })
  })
  const plays = () => h.doc().tables.activity_events.filter((e) => e.child_id === h.ids.maya && e.kind === 'play')
  const batch = (n: number) => `9a000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  const status = async () => {
    const rows = await ok<Data[]>(h.parent.rpc('today_overview'))
    return rows.find((r) => (r.child as Data).id === h.ids.maya)?.status
  }

  it('charges an on-time batch, flags a blocked one and never shows "playing" while blocked', async () => {
    expect(await ok(h.kid.rpc('spend_time', { p_seconds: 30, p_batch: batch(1), p_kind: 'game', p_ref: 'pairs' }))).toBe(2970)
    expect(plays().map((e) => e.data)).toEqual([{ type: 'game', ref: 'pairs', title: 'Pairs', seconds: 30 }])
    expect(await status()).toBe('playing')

    h.advance(5 * MS_PER_HOUR) // 20:30 local: bedtime
    expect(await ok(h.kid.rpc('spend_time', { p_seconds: 30, p_batch: batch(2), p_kind: 'game', p_ref: 'pairs' }))).toBe(2940)
    expect(plays()).toHaveLength(2)
    expect(plays().filter((e) => e.data.late === true).map((e) => e.data)).toEqual([{ type: 'game', ref: 'pairs', title: 'Pairs', seconds: 30, late: true }])
    await ok(h.kid.rpc('spend_time', { p_seconds: 20, p_batch: batch(3), p_kind: 'game', p_ref: 'pairs' }))
    expect(plays().find((e) => e.data.late === true)?.data.seconds).toBe(50)
    expect(plays().find((e) => e.data.late !== true)?.data.seconds).toBe(30)
    expect(await status()).not.toBe('playing')
    const rows = await ok<Data[]>(h.parent.rpc('today_overview'))
    expect(rows.find((r) => (r.child as Data).id === h.ids.maya)?.played_today_seconds).toBe(80)
  })

  it('p_at sets the real end: up to 72 h back, never in the future', async () => {
    await ok(h.kid.rpc('spend_time', { p_seconds: 10, p_batch: batch(4), p_kind: 'game', p_ref: 'toggle', p_at: new Date(h.now() - 5 * MS_PER_MINUTE).toISOString() }))
    expect(Date.parse(plays()[0].ended_at as string)).toBe(h.now() - 5 * MS_PER_MINUTE)
    h.mutate((doc) => { doc.tables.activity_events = doc.tables.activity_events.filter((e) => e.kind !== 'play') })
    await ok(h.kid.rpc('spend_time', { p_seconds: 10, p_batch: batch(5), p_kind: 'game', p_ref: 'pairs', p_at: new Date(h.now() - 3 * MS_PER_HOUR).toISOString() }))
    expect(Date.parse(plays()[0].ended_at as string)).toBe(h.now() - 3 * MS_PER_HOUR)
    await ok(h.kid.rpc('spend_time', { p_seconds: 10, p_batch: batch(6), p_kind: 'game', p_ref: 'toggle', p_at: new Date(h.now() + MS_PER_HOUR).toISOString() }))
    expect(Date.parse(plays().find((e) => e.data.ref === 'toggle')?.ended_at as string)).toBe(h.now())
    const before = mayaRow(h).balance_seconds
    expect(await ok(h.kid.rpc('spend_time', { p_seconds: 10, p_batch: batch(6), p_kind: 'game', p_ref: 'pairs' }))).toBe(before)
  })
})

describe('request notes', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    setMaya(h, { balance_seconds: 0 })
    h.mutate((doc) => { doc.tables.time_requests = [] })
  })

  it('stores a fixed-list note on the request, the event, kid_state and list_requests', async () => {
    const req = await ok<{ id: string; note: unknown }>(h.kid.rpc('request_time', { p_minutes: 10, p_reason: 'finish_video' }))
    expect(req.note).toBeNull()
    expect((await fails(h.parent.rpc('decide_request', { p_id: req.id, p_approve: false, p_note: 'because' }))).message).toBe('invalid_input')
    expect(await ok(h.parent.rpc('decide_request', { p_id: req.id, p_approve: false, p_note: 'do_a_set' }))).toMatchObject({ status: 'denied' })
    expect(requestRow(h, req.id)?.note).toBe('do_a_set')
    expect(h.doc().tables.activity_events.find((e) => e.kind === 'decision' && e.data.request_id === req.id)?.data.note).toBe('do_a_set')
    expect(await ok<{ last_request: Data }>(h.kid.rpc('kid_state'))).toMatchObject({ last_request: { note: 'do_a_set' } })
    const rows = await ok<Data[]>(h.parent.rpc('list_requests'))
    expect(rows.find((r) => r.id === req.id)?.note).toBe('do_a_set')
    const second = await ok<{ id: string }>(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))
    expect(await ok(h.parent.rpc('decide_request', { p_id: second.id, p_approve: true, p_minutes: 10, p_note: 'homework' }))).toMatchObject({ granted_minutes: 10 })
    expect(requestRow(h, second.id)?.note).toBe('homework')
  })

  it('lets a requests-only member answer, not an unrelated grown-up or the device', async () => {
    const req = await ok<{ id: string }>(h.kid.rpc('request_time', { p_minutes: 10, p_reason: 'finish_video' }))
    addGrownup(h, X, 'Xena')
    as(h, X)
    expect((await fails(h.parent.rpc('decide_request', { p_id: req.id, p_approve: false }))).message).toBe('not_found')
    expect((await fails(h.kid.rpc('decide_request', { p_id: req.id, p_approve: false }))).message).toBe('not_owner')
  })
})

describe('a second grown-up', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    addGrownup(h, M1, 'Grandma')
    addGrownup(h, M2, 'Uncle')
    addGrownup(h, X, 'Xena')
  })

  async function join(member: string, role?: string): Promise<Data> {
    as(h, h.ids.parent)
    const inv = await ok<{ code: string }>(h.parent.rpc('create_invite', { p_role: role ?? 'full' }))
    as(h, member)
    return ok(h.parent.rpc('accept_invite', { p_code: inv.code }))
  }

  it('creates, lists, revokes and caps invites', async () => {
    const inv = await ok<{ code: string; role: string; expires_at: string }>(h.parent.rpc('create_invite', { p_role: 'full' }))
    expect(inv.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)
    expect(inv.role).toBe('full')
    expect(Date.parse(inv.expires_at) - h.now()).toBe(24 * MS_PER_HOUR)
    expect((await fails(h.parent.rpc('create_invite', { p_role: 'admin' }))).message).toBe('invalid_input')
    expect((await fails(h.parent.rpc('create_invite', { p_role: null }))).message).toBe('invalid_input')
    for (let i = 0; i < 4; i++) await ok(h.parent.rpc('create_invite', { p_role: 'full' }))
    expect((await fails(h.parent.rpc('create_invite', { p_role: 'full' }))).message).toBe('too_many_invites')
    const list = await ok<{ invites: Data[] }>(h.parent.rpc('list_family'))
    expect(list.invites).toHaveLength(5)
    await ok(h.parent.rpc('revoke_invite', { p_code: inv.code }))
    expect((await fails(h.parent.rpc('revoke_invite', { p_code: inv.code }))).message).toBe('not_found')
    expect(await ok(h.parent.rpc('create_invite', { p_role: 'full' }))).toBeTruthy()
    h.advance(25 * MS_PER_HOUR)
    expect(((await ok<{ invites: Data[] }>(h.parent.rpc('list_family'))).invites)).toHaveLength(0)
  })

  it('refuses devices and anonymous users, own codes and wrong codes', async () => {
    const inv = await ok<{ code: string }>(h.parent.rpc('create_invite', { p_role: 'full' }))
    expect((await fails(h.parent.rpc('accept_invite', { p_code: inv.code }))).message).toBe('invalid_input')
    expect((await fails(h.kid.rpc('create_invite', { p_role: 'full' }))).message).toBe('not_owner')
    expect((await fails(h.kid.rpc('accept_invite', { p_code: inv.code }))).message).toBe('not_owner')
    as(h, M1)
    expect(await ok(h.parent.rpc('accept_invite', { p_code: 'NOSUCHCD' }))).toBeNull()
    expect(h.doc().tables.invite_codes).toHaveLength(1)
  })

  it('accepts a code once, in any case, and names the family', async () => {
    as(h, h.ids.parent)
    const inv = await ok<{ code: string }>(h.parent.rpc('create_invite', { p_role: 'full' }))
    as(h, M1)
    expect(await ok(h.parent.rpc('accept_invite', { p_code: ` ${inv.code.toLowerCase()} ` }))).toEqual({ owner_id: h.ids.parent, owner_name: 'Alex', role: 'full' })
    as(h, M2)
    expect(await ok(h.parent.rpc('accept_invite', { p_code: inv.code }))).toBeNull()
  })

  it('rate limits wrong codes', async () => {
    as(h, M1)
    for (let i = 0; i < 10; i++) expect(await ok(h.parent.rpc('accept_invite', { p_code: `WRONG${i}XY` }))).toBeNull()
    expect((await fails(h.parent.rpc('accept_invite', { p_code: 'WRONG999' }))).message).toBe('rate_limited')
  })

  it('shows members the family with their role; others see nothing', async () => {
    await join(M1, 'full')
    await join(M2, 'requests')
    const rows = async (id: string) => { as(h, id); return ok<Data[]>(h.parent.rpc('today_overview')) }
    const own = await rows(h.ids.parent)
    expect(own.map((r) => r.role)).toEqual(['owner', 'owner'])
    const full = await rows(M1)
    expect(full.map((r) => (r.child as Data).nickname)).toEqual(['Maya', 'Theo'])
    expect(new Set(full.map((r) => r.role))).toEqual(new Set(['full']))
    expect(new Set((await rows(M2)).map((r) => r.role))).toEqual(new Set(['requests']))
    expect(await rows(X)).toEqual([])
    expect(await ok(h.parent.rpc('activity_feed'))).toEqual([])
    expect((await fails(h.parent.rpc('activity_feed', { p_child: h.ids.maya }))).message).toBe('not_owner')
  })

  it('role matrix', async () => {
    await join(M1, 'full')
    await join(M2, 'requests')
    as(h, M2)
    expect((await ok<Data[]>(h.parent.rpc('list_requests'))).length).toBeGreaterThan(0)
    expect((await ok<Data[]>(h.parent.rpc('activity_feed', { p_child: h.ids.maya }))).length).toBeGreaterThan(0)
    for (const [name, args] of [
      ['weekly_summary', { p_child: h.ids.maya, p_week_start: '2026-11-30' }], ['child_insights', { p_child: h.ids.maya }],
      ['adjust_jar', { p_child: h.ids.maya, p_minutes: -5 }], ['create_pairing_code', { p_child: h.ids.maya }],
      ['rename_device', { p_user: h.ids.mayaDevice, p_label: 'X' }],
    ] as const) expect((await fails(h.parent.rpc(name, args))).message).toBe('not_owner')
    await ok(h.parent.rpc('add_bonus', { p_child: h.ids.theo, p_minutes: 5 }))
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.theo, p_mode: 'hour' }))
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.theo, p_mode: 'off' }))
    expect(h.doc().tables.activity_events.filter((e) => e.kind === 'bonus' && e.child_id === h.ids.theo).pop()?.actor_id).toBe(M2)
    as(h, M1)
    await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.theo, p_minutes: -1 }))
    expect(((await ok<{ code: string }>(h.parent.rpc('create_pairing_code', { p_child: h.ids.theo }))).code)).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)
    await ok(h.parent.rpc('weekly_summary', { p_child: h.ids.maya, p_week_start: '2026-11-30' }))
    await ok(h.parent.rpc('child_insights', { p_child: h.ids.maya }))
    await ok(h.parent.rpc('rename_device', { p_user: h.ids.mayaDevice, p_label: 'Kitchen iPad' }))
    expect(h.doc().tables.devices.find((d) => d.user_id === h.ids.mayaDevice)?.label).toBe('Kitchen iPad')
    expect((await fails(h.parent.rpc('rename_device', { p_user: h.ids.mayaDevice, p_label: '   ' }))).message).toBe('invalid_input')
    expect((await fails(h.parent.rpc('rename_device', { p_user: '99999999-9999-4999-8999-999999999999', p_label: 'x' }))).message).toBe('not_owner')
    as(h, X)
    expect((await fails(h.parent.rpc('rename_device', { p_user: h.ids.mayaDevice, p_label: 'Hacked' }))).message).toBe('not_owner')
    expect((await fails(h.parent.rpc('set_pause', { p_child: h.ids.theo, p_mode: 'hour' }))).message).toBe('not_owner')
  })

  it('names the grown-up behind an action', async () => {
    await join(M1, 'full')
    await ok(h.parent.rpc('add_bonus', { p_child: h.ids.theo, p_minutes: 7 }))
    as(h, h.ids.parent)
    const feed = await ok<Data[]>(h.parent.rpc('activity_feed', { p_child: h.ids.theo }))
    expect(feed.find((e) => e.kind === 'bonus' && e.actor_id === M1)?.actor_name).toBe('Grandma')
    expect(feed.filter((e) => e.actor !== 'parent').every((e) => e.actor_name === null)).toBe(true)
  })

  it('row-level security for members and strangers', async () => {
    await join(M1, 'full')
    await join(M2, 'requests')
    as(h, M2)
    expect((await ok<unknown[]>(h.parent.from('children').select('*'))).length).toBe(2)
    expect((await ok<unknown[]>(h.parent.from('time_requests').select('*'))).length).toBeGreaterThan(0)
    expect((await ok<unknown[]>(h.parent.from('activity_events').select('*'))).length).toBeGreaterThan(0)
    expect(await ok<unknown[]>(h.parent.from('quest_log').select('*'))).toEqual([])
    expect(await ok<unknown[]>(h.parent.from('children').update({ nickname: 'Hacked' }).eq('id', h.ids.maya).select())).toEqual([])
    expect(await ok<unknown[]>(h.parent.from('devices').delete().eq('user_id', h.ids.mayaDevice).select())).toEqual([])
    expect((await h.parent.from('family_members').select('*')).error?.code).toBe('42501')
    expect((await h.parent.from('invite_codes').select('*')).error?.code).toBe('42501')
    as(h, M1)
    expect((await ok<unknown[]>(h.parent.from('quest_log').select('*'))).length).toBeGreaterThan(0)
    expect(await ok<unknown[]>(h.parent.from('children').update({ word_list: ['Monday'] }).eq('id', h.ids.maya).select())).toHaveLength(1)
    expect((await h.parent.from('children').insert({ owner_id: h.ids.parent, nickname: 'Sneaky' })).error?.code).toBe('42501')
    expect(await ok<unknown[]>(h.parent.from('children').delete().eq('id', h.ids.theo).select())).toEqual([])
    expect(h.doc().tables.activity_events.filter((e) => e.kind === 'words').pop()?.actor_id).toBe(M1)
    as(h, X)
    expect(await ok<unknown[]>(h.parent.from('children').select('*'))).toEqual([])
    expect(await ok<unknown[]>(h.parent.from('time_requests').select('*'))).toEqual([])
    expect(await ok<unknown[]>(h.parent.from('children').update({ nickname: 'Hacked' }).eq('id', h.ids.maya).select())).toEqual([])
  })

  it('lists, removes and leaves', async () => {
    await join(M1, 'full')
    await join(M2, 'requests')
    as(h, h.ids.parent)
    const fam = await ok<{ members: Data[]; invites: Data[] }>(h.parent.rpc('list_family'))
    expect(fam.members.map((m) => m.display_name)).toEqual(['Grandma', 'Uncle'])
    as(h, M1)
    const mine = await ok<{ member_of: Data[]; members: Data[]; invites: Data[] }>(h.parent.rpc('list_family'))
    expect(mine.member_of[0]).toMatchObject({ owner_name: 'Alex', role: 'full' })
    expect([mine.members, mine.invites]).toEqual([[], []])
    as(h, X)
    expect((await fails(h.parent.rpc('remove_member', { p_member: M1 }))).message).toBe('not_found')
    as(h, h.ids.parent)
    await ok(h.parent.rpc('remove_member', { p_member: M1 }))
    expect((await fails(h.parent.rpc('remove_member', { p_member: M1 }))).message).toBe('not_found')
    as(h, M1)
    expect(await ok(h.parent.rpc('today_overview'))).toEqual([])
    expect((await fails(h.parent.rpc('add_bonus', { p_child: h.ids.theo, p_minutes: 5 }))).message).toBe('not_owner')
    expect(await ok<unknown[]>(h.parent.from('children').select('*'))).toEqual([])
    as(h, M2)
    await ok(h.parent.rpc('leave_family', { p_owner: h.ids.parent }))
    expect((await fails(h.parent.rpc('leave_family', { p_owner: h.ids.parent }))).message).toBe('not_found')
  })

  it('caps five members per family and three families per grown-up', async () => {
    const guests = Array.from({ length: 6 }, (_, i) => `00000000-0000-4000-8000-0000000000f${i + 1}`)
    guests.forEach((g, i) => addGrownup(h, g, `Guest${i + 1}`))
    for (const g of guests.slice(0, 5)) expect(await join(g)).toMatchObject({ role: 'full' })
    as(h, h.ids.parent)
    const sixth = await ok<{ code: string }>(h.parent.rpc('create_invite', { p_role: 'full' }))
    as(h, guests[5])
    expect((await fails(h.parent.rpc('accept_invite', { p_code: sixth.code }))).message).toBe('too_many_members')
    expect(h.doc().tables.invite_codes.some((i) => i.code === sixth.code)).toBe(true)
    // guest 1 is in Alex's family; two more families make three, the fourth is refused
    const invite = async (owner: string) => { as(h, owner); return (await ok<{ code: string }>(h.parent.rpc('create_invite', { p_role: 'full' }))).code }
    const [fromX, fromGuest6, fromTeacher] = [await invite(X), await invite(guests[5]), await invite(h.ids.teacher)]
    as(h, guests[0])
    expect(await ok(h.parent.rpc('accept_invite', { p_code: fromX }))).toMatchObject({ role: 'full' })
    expect(await ok(h.parent.rpc('accept_invite', { p_code: fromGuest6 }))).toMatchObject({ role: 'full' })
    expect((await fails(h.parent.rpc('accept_invite', { p_code: fromTeacher }))).message).toBe('too_many_families')
  })
})

describe('export_family', () => {
  it('exports the owner\'s own data, three a minute', async () => {
    const h = harness()
    const doc = await ok<Data>(h.parent.rpc('export_family'))
    expect(doc.format).toBe('minute-jar-export')
    expect((doc.children as Data[]).map((c) => c.nickname)).toEqual(['Maya', 'Theo'])
    expect((doc.activity as unknown[]).length).toBeGreaterThan(0)
    expect((doc.quest_log as unknown[]).length).toBeGreaterThan(0)
    await ok(h.parent.rpc('export_family'))
    await ok(h.parent.rpc('export_family'))
    expect((await fails(h.parent.rpc('export_family'))).message).toBe('rate_limited')
    h.advance(61_000)
    await ok(h.parent.rpc('export_family'))
    expect((await fails(h.kid.rpc('export_family'))).message).toBe('not_owner')
    addGrownup(h, M1, 'Grandma')
    as(h, M1)
    expect((await ok<Data>(h.parent.rpc('export_family'))).children).toEqual([])
  })
})

describe('practice duration, play cap, carry-over, holidays, setup', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    setMaya(h, { balance_seconds: 0, earned_date: null, earned_seconds: 0, schedule: { ...DEFAULT_SCHEDULE } })
    h.mutate((doc) => {
      doc.tables.quest_log = doc.tables.quest_log.filter((q) => q.child_id !== h.ids.maya)
      doc.tables.time_requests = doc.tables.time_requests.filter((r) => r.child_id !== h.ids.maya)
    })
  })
  const block = async () => ((await ok<{ play_state: { block: string; until: string | null } }>(h.kid.rpc('kid_state'))).play_state)
  const localDay = (offset = 0) => new Date(T0 + offset * MS_PER_DAY).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })

  it('stores how long a set took', async () => {
    const start = await ok<{ quest_id: string; total: number }>(h.kid.rpc('start_quest', { p_subject: 'math' }))
    h.advance(300_000)
    await ok(h.kid.rpc('award_quest', { p_quest: start.quest_id, p_correct: 5 }))
    expect(h.doc().tables.quest_log.find((q) => q.child_id === h.ids.maya)?.duration_s).toBe(300)
    const ev = h.doc().tables.activity_events.filter((e) => e.child_id === h.ids.maya && e.kind === 'practice').pop()
    expect(ev?.data.duration_s).toBe(300)
  })

  it('daily play cap: play_cap until the next local midnight, restarts the next day', async () => {
    mayaSettings(h, { dailyPlayMaxMinutes: 15 })
    setMaya(h, { balance_seconds: 3000, played_date: localDay(), played_seconds: 890, played_by_day: {} })
    expect((await block()).block).toBe('ok')
    await ok(h.kid.rpc('spend_time', { p_seconds: 30, p_batch: '9b000000-0000-4000-8000-000000000001' }))
    const state = await block()
    expect(state.block).toBe('play_cap')
    expect(Date.parse(state.until as string)).toBeGreaterThan(h.now())
    expect(Date.parse(state.until as string)).toBeLessThanOrEqual(h.now() + MS_PER_DAY)
    expect((await fails(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))).message).toBe('not_now')
    setMaya(h, { balance_seconds: 0 })
    expect((await block()).block).toBe('play_cap')
    setMaya(h, { played_date: localDay(-1), balance_seconds: 3000, played_by_day: {} })
    expect((await block()).block).toBe('ok')
    await ok(h.kid.rpc('spend_time', { p_seconds: 40, p_batch: '9b000000-0000-4000-8000-000000000002' }))
    expect(mayaRow(h)).toMatchObject({ played_seconds: 40, played_date: localDay() })
  })

  it('carry-over: trims once per day, before a bonus', async () => {
    mayaSettings(h, { carryOverMaxMinutes: 20 })
    setMaya(h, { balance_seconds: 3600, rolled_date: localDay(-1) })
    expect(((await ok<{ child: Data }>(h.kid.rpc('kid_state'))).child.balance_seconds)).toBe(1200)
    const adjusts = () => h.doc().tables.activity_events.filter((e) => e.child_id === h.ids.maya && e.kind === 'adjust')
    expect(adjusts().map((e) => [e.actor, e.actor_id, e.data])).toEqual([['system', null, { minutes: -40, reason: 'carry_over' }]])
    await ok(h.kid.rpc('kid_state'))
    expect(adjusts()).toHaveLength(1)
    setMaya(h, { balance_seconds: 3600, rolled_date: localDay(-1) })
    expect(await ok(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 5 }))).toBe(1500)
    mayaSettings(h, {})
    setMaya(h, { balance_seconds: 3600, rolled_date: localDay(-1) })
    expect(((await ok<{ child: Data }>(h.kid.rpc('kid_state'))).child.balance_seconds)).toBe(3600)
    expect(mayaRow(h).rolled_date).toBe(localDay())
  })

  it('holidays use the free window and are not school days for the streak', async () => {
    const sched = (overrides: unknown[]) => ({ ...DEFAULT_SCHEDULE, enabled: true, schoolDays: [1, 2, 3, 4, 5, 6, 7], overrides })
    h.setNow(Date.parse('2026-12-02T18:00:00.000Z')) // 10:00 in Los Angeles
    setMaya(h, { balance_seconds: 3600, schedule: sched([]) })
    expect((await block()).block).toBe('before_window')
    setMaya(h, { schedule: sched([{ from: localDay(), to: localDay(), type: 'free' }]) })
    expect((await block()).block).toBe('ok')
    setMaya(h, { schedule: sched([{ from: localDay(1), to: localDay(1), type: 'free' }]) })
    expect((await block()).block).toBe('before_window')

    setMaya(h, { schedule: { ...DEFAULT_SCHEDULE, schoolDays: [1, 2, 3, 4, 5, 6, 7] } })
    pass(h, h.ids.maya, 60_000)
    pass(h, h.ids.maya, 49 * MS_PER_HOUR)
    expect(((await ok<Data>(h.kid.rpc('kid_state'))).streak_days)).toBe(1)
    setMaya(h, { schedule: { ...DEFAULT_SCHEDULE, schoolDays: [1, 2, 3, 4, 5, 6, 7], overrides: [{ from: localDay(-1), to: localDay(-1), type: 'free' }] } })
    expect(((await ok<Data>(h.kid.rpc('kid_state'))).streak_days)).toBe(2)
  })

  it('the first rules save of a new child is "setup", the next is a change', async () => {
    const added = await ok<{ id: string }[]>(h.parent.from('children').insert({ owner_id: h.ids.parent, nickname: 'Fresh' }).select())
    const id = added[0].id
    await ok(h.parent.from('children').update({ settings: { ...base, difficulty: 2 } }).eq('id', id))
    await ok(h.parent.from('children').update({ settings: { ...base, difficulty: 3 } }).eq('id', id))
    const rules = h.doc().tables.activity_events.filter((e) => e.child_id === id && e.kind === 'rules')
    expect(rules.map((e) => e.data.setup ?? 'no')).toEqual([true, 'no'])
    await ok(h.parent.from('children').update({ settings: { ...base, difficulty: 2 } }).eq('id', h.ids.theo))
    expect(h.doc().tables.activity_events.filter((e) => e.child_id === h.ids.theo && e.kind === 'rules' && 'setup' in e.data)).toEqual([])
  })

  it('upgrades a document saved by an older build', async () => {
    const { upgradeDoc } = await import('./store')
    const old = h.doc()
    const tables = old.tables as unknown as Record<string, unknown>
    delete tables.family_members
    delete tables.invite_codes
    for (const c of old.tables.children) delete (c as Partial<typeof c>).played_seconds
    const fixed = upgradeDoc(old)
    expect(fixed.tables.family_members).toEqual([])
    expect(fixed.tables.children.every((c) => c.played_seconds === 0 && c.played_date === null)).toBe(true)
    expect(fixed.tables.time_requests.every((r) => r.note === null)).toBe(true)
  })
})
