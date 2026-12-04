/**
 * Parity with docs/overhaul/API.md section 15 (supabase/tests/10_round2.sql): detail by role, requests limits,
 * member roles, one open quest, late play v2, jar events, answered_by_name and push.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULE, ROUND2_FEATURES, SERVER_FEATURES } from './rules'
import { upgradeDoc } from './store'
import { harness, type Harness } from './testkit'
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from './time'
import type { DemoDoc, JsonObject } from './types'

type Data = Record<string, unknown>

async function ok<T = Data>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await p
  expect(error).toBeNull()
  return data as T
}

async function fails(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<{ code: string; message: string }> {
  const { error } = await p
  expect(error).not.toBeNull()
  return error as { code: string; message: string }
}

const M1 = '00000000-0000-4000-8000-0000000000d1'
const M2 = '00000000-0000-4000-8000-0000000000d2'
const batch = (n: number) => `9c000000-0000-4000-8000-${String(n).padStart(12, '0')}`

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

const mayaRow = (h: Harness) => h.doc().tables.children.find((c) => c.id === h.ids.maya) as DemoDoc['tables']['children'][number]
const mayaEvents = (h: Harness, kind: string) => h.doc().tables.activity_events.filter((e) => e.child_id === h.ids.maya && e.kind === kind)
const settings = (extra: JsonObject): JsonObject => ({ minutesPerQuest: 10, dailyMaxMinutes: 60, questionsPerQuest: 5, passMark: 4, difficulty: 1, ...extra })

/** Add `id` to the owner's family with `role` through the real invite flow. */
async function join(h: Harness, id: string, name: string, role: 'full' | 'requests'): Promise<void> {
  addGrownup(h, id, name)
  as(h, h.ids.parent)
  const inv = await ok<{ code: string }>(h.parent.rpc('create_invite', { p_role: role }))
  as(h, id)
  await ok(h.parent.rpc('accept_invite', { p_code: inv.code }))
  as(h, h.ids.parent)
}

describe('feature list (15.1)', () => {
  it('adds the six round 2 flags, never push, and wraps server_features', async () => {
    const h = harness()
    expect(ROUND2_FEATURES).toHaveLength(6)
    expect(SERVER_FEATURES).not.toContain('push')
    expect(await ok(h.kid.rpc('server_features'))).toEqual({ features: [...SERVER_FEATURES], vapid_public_key: null })
    expect(await ok(h.kid.rpc('kid_state'))).toMatchObject({ features: expect.arrayContaining([...ROUND2_FEATURES]) })
    const rows = await ok<Data[]>(h.parent.rpc('today_overview'))
    for (const r of rows) expect(r.features).toEqual([...SERVER_FEATURES])
  })
})

describe('detail_by_role (15.2)', () => {
  let h: Harness
  beforeEach(async () => {
    h = harness()
    h.mutate((doc) => {
      doc.seq.quest_log += 1
      const id = doc.seq.quest_log
      const detail = [{ s: 'add', ok: true, q: '1+1', a: '2', c: '2' }]
      doc.tables.quest_log.push({
        id, child_id: h.ids.maya, lesson_id: null, subject: 'math', correct: 1, total: 1, seconds_awarded: 60,
        created_at: new Date(h.now()).toISOString(), passed: true, detail, duration_s: 5,
      })
      doc.seq.activity_events += 1
      doc.tables.activity_events.push({
        id: doc.seq.activity_events, child_id: h.ids.maya, at: new Date(h.now()).toISOString(), ended_at: null, kind: 'practice',
        actor: 'child', actor_id: null, data: { subject: 'math', correct: 1, total: 1, passed: true, seconds_awarded: 60, quest_log_id: id },
      })
    })
    await join(h, M1, 'Grandma', 'full')
    await join(h, M2, 'Sitter', 'requests')
  })

  const practice = (rows: Data[]) => rows.find((e) => e.kind === 'practice') as { data: Data } | undefined

  it('keeps detail for owner and full members', async () => {
    for (const id of [h.ids.parent, M1]) {
      as(h, id)
      expect(practice(await ok<Data[]>(h.parent.rpc('activity_feed', { p_child: h.ids.maya })))?.data.detail).toHaveLength(1)
    }
  })

  it('leaves detail out of activity_feed(child), activity_feed(null) and today_overview recent for requests', async () => {
    as(h, M2)
    for (const args of [{ p_child: h.ids.maya }, {}]) {
      const item = practice(await ok<Data[]>(h.parent.rpc('activity_feed', args)))
      expect(item).toBeDefined()
      expect(item?.data).not.toHaveProperty('detail')
      expect(item?.data).toMatchObject({ correct: 1, total: 1, passed: true, seconds_awarded: 60 })
    }
    const maya = (await ok<{ child: { id: string }; recent: Data[] }[]>(h.parent.rpc('today_overview'))).find((r) => r.child.id === h.ids.maya)
    expect(practice(maya?.recent ?? [])?.data).not.toHaveProperty('detail')
  })
})

describe('requests_limits (15.3)', () => {
  let h: Harness
  beforeEach(async () => {
    h = harness()
    await join(h, M2, 'Sitter', 'requests')
  })

  const pauseRow = () => mayaRow(h)

  it('caps a requests member at 30 gift minutes per child per family-local day', async () => {
    as(h, M2)
    await ok(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 20 }))
    expect((await fails(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 11 }))).message).toBe('bonus_limit')
    await ok(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 10 }))
    expect((await fails(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 1 }))).message).toBe('bonus_limit')
    await ok(h.parent.rpc('add_bonus', { p_child: h.ids.theo, p_minutes: 30 }))
    expect(mayaEvents(h, 'bonus').filter((e) => e.actor_id === M2)).toHaveLength(2)
    as(h, h.ids.parent)
    await ok(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 120 }))
    as(h, M2)
    h.advance(MS_PER_DAY)
    await ok(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 30 }))
  })

  it('lets a requests member approve what was asked but not more (bonus_limit)', async () => {
    const req = await ok<{ id: string }>(h.kid.rpc('request_time', { p_minutes: 10, p_reason: 'finish_video' }))
    as(h, M2)
    expect((await fails(h.parent.rpc('decide_request', { p_id: req.id, p_approve: true, p_minutes: 60 }))).message).toBe('bonus_limit')
    await ok(h.parent.rpc('decide_request', { p_id: req.id, p_approve: true, p_minutes: 5 }))
  })

  it('stores who set a pause and lets only the owner lift or shorten it', async () => {
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'indefinite' }))
    expect(pauseRow()).toMatchObject({ locked_by: h.ids.parent, locked: true })
    expect(pauseRow().locked_at).toBe(new Date(h.now()).toISOString())
    as(h, M2)
    expect((await fails(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'off' }))).message).toBe('not_allowed')
    expect((await fails(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'hour' }))).message).toBe('not_allowed')
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'indefinite' }))
    expect(pauseRow().locked_by).toBe(h.ids.parent)
    expect((await fails(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'off' }))).message).toBe('not_allowed')
    as(h, h.ids.parent)
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'off' }))
    expect(pauseRow()).toMatchObject({ locked: false, locked_by: null, locked_at: null })
  })

  it('lets a member extend the owner pause (keeping the setter) and own their pauses', async () => {
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'hour' }))
    as(h, M2)
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'tomorrow' }))
    expect(pauseRow().locked_by).toBe(h.ids.parent)
    expect((await fails(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'off' }))).message).toBe('not_allowed')
    as(h, h.ids.parent)
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'off' }))
    as(h, M2)
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'hour' }))
    expect(pauseRow().locked_by).toBe(M2)
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'off' }))
    expect(pauseRow().locked_by).toBeNull()
  })

  it('clears the setter when a pause ends', async () => {
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'hour' }))
    h.advance(MS_PER_HOUR + MS_PER_MINUTE)
    await ok(h.parent.rpc('today_overview'))
    expect(pauseRow()).toMatchObject({ locked: false, locked_by: null, locked_at: null })
  })

  it('shares 60 grown-up writes a minute between bonus, decide, adjust and pause', async () => {
    as(h, h.ids.parent)
    for (let i = 0; i < 20; i++) await ok(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 1 }))
    for (let i = 0; i < 20; i++) await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: i % 2 === 0 ? 'hour' : 'off' }))
    for (let i = 0; i < 20; i++) await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -1 }))
    const id = '99999999-9999-4999-8999-999999999999'
    expect((await fails(h.parent.rpc('decide_request', { p_id: id, p_approve: true }))).message).toBe('rate_limited')
    expect((await fails(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 1 }))).message).toBe('rate_limited')
    h.advance(61_000)
    await ok(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 1 }))
  })
})

describe('member_roles (15.4)', () => {
  let h: Harness
  beforeEach(async () => {
    h = harness()
    addGrownup(h, M1, 'Grandma')
  })

  const events = (kind: string) => mayaEvents(h, kind)

  it('requires p_role on create_invite', async () => {
    expect((await fails(h.parent.rpc('create_invite'))).code).toBe('PGRST202')
    expect((await fails(h.parent.rpc('create_invite', { p_role: 'boss' }))).message).toBe('invalid_input')
  })

  it('keeps the role and the code when an existing member accepts again', async () => {
    await join(h, M1, 'Grandma', 'requests')
    const before = h.doc().tables.activity_events.length
    const inv = await ok<{ code: string }>(h.parent.rpc('create_invite', { p_role: 'full' }))
    as(h, M1)
    expect((await fails(h.parent.rpc('accept_invite', { p_code: inv.code }))).message).toBe('already_member')
    expect(h.doc().tables.family_members.find((m) => m.member_id === M1)?.role).toBe('requests')
    expect(h.doc().tables.invite_codes.some((i) => i.code === inv.code)).toBe(true)
    expect(h.doc().tables.pair_attempts).toHaveLength(0)
    expect(h.doc().tables.activity_events).toHaveLength(before)
  })

  it('logs member_joined on each of the owner children', async () => {
    await join(h, M1, 'Grandma', 'full')
    for (const child of [h.ids.maya, h.ids.theo]) {
      const e = h.doc().tables.activity_events.filter((x) => x.child_id === child && x.kind === 'member_joined')
      expect(e).toHaveLength(1)
      expect(e[0]).toMatchObject({ actor: 'parent', actor_id: M1, data: { member_id: M1, name: 'Grandma', role: 'full' } })
    }
    const feed = await ok<Data[]>(h.parent.rpc('activity_feed', { p_child: h.ids.maya }))
    expect(feed.find((e) => e.kind === 'member_joined')).toMatchObject({ actor_name: 'Grandma' })
  })

  it('changes roles, logs role_changed and revokes the member codes when going to requests', async () => {
    await join(h, M1, 'Grandma', 'full')
    as(h, M1)
    await ok(h.parent.rpc('create_pairing_code', { p_child: h.ids.maya }))
    expect(h.doc().tables.pairing_codes.some((p) => p.created_by === M1)).toBe(true)
    as(h, h.ids.parent)
    await ok(h.parent.rpc('set_member_role', { p_family: h.ids.parent, p_user: M1, p_role: 'full' }))
    expect(events('role_changed')).toHaveLength(0)
    await ok(h.parent.rpc('set_member_role', { p_family: h.ids.parent, p_user: M1, p_role: 'requests' }))
    expect(h.doc().tables.family_members.find((m) => m.member_id === M1)?.role).toBe('requests')
    expect(events('role_changed')[0]).toMatchObject({
      actor_id: h.ids.parent, data: { member_id: M1, name: 'Grandma', role: 'requests', from: 'full' },
    })
    expect(h.doc().tables.pairing_codes.some((p) => p.created_by === M1)).toBe(false)
  })

  it('guards set_member_role', async () => {
    await join(h, M1, 'Grandma', 'full')
    const call = (args: Data) => h.parent.rpc('set_member_role', { p_family: h.ids.parent, p_user: M1, p_role: 'requests', ...args })
    as(h, M1)
    expect((await fails(call({}))).message).toBe('not_owner')
    expect((await fails(h.kid.rpc('set_member_role', { p_family: h.ids.parent, p_user: M1, p_role: 'requests' }))).message).toBe('not_owner')
    as(h, h.ids.parent)
    expect((await fails(call({ p_role: 'boss' }))).message).toBe('invalid_input')
    expect((await fails(call({ p_user: h.ids.maya }))).message).toBe('not_found')
    expect((await fails(call({ p_family: M1 }))).message).toBe('not_owner')
  })

  it('logs member_removed and member_left and revokes live pairing codes', async () => {
    await join(h, M1, 'Grandma', 'full')
    as(h, M1)
    await ok(h.parent.rpc('create_pairing_code', { p_child: h.ids.maya }))
    as(h, h.ids.parent)
    await ok(h.parent.rpc('remove_member', { p_member: M1 }))
    expect(events('member_removed')[0]).toMatchObject({ actor: 'parent', actor_id: h.ids.parent, data: { member_id: M1, name: 'Grandma', role: 'full' } })
    expect(h.doc().tables.pairing_codes.some((p) => p.created_by === M1)).toBe(false)

    await join(h, M1, 'Grandma', 'full')
    as(h, M1)
    await ok(h.parent.rpc('create_pairing_code', { p_child: h.ids.theo }))
    await ok(h.parent.rpc('leave_family', { p_owner: h.ids.parent }))
    expect(events('member_left')[0]).toMatchObject({ actor_id: M1, data: { member_id: M1, name: 'Grandma', role: 'full' } })
    expect(h.doc().tables.pairing_codes.some((p) => p.created_by === M1)).toBe(false)
    expect((await fails(h.parent.rpc('leave_family', { p_owner: h.ids.parent }))).message).toBe('not_found')
  })
})

describe('one_open_quest (15.5)', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
  })

  it('voids the earlier open set; the replaced token cannot be awarded', async () => {
    const a = await ok<{ quest_id: string; total: number }>(h.kid.rpc('start_quest', { p_subject: 'math' }))
    h.advance(1000)
    const b = await ok<{ quest_id: string; total: number }>(h.kid.rpc('start_quest', { p_subject: 'spelling' }))
    h.advance(30_000)
    expect((await fails(h.kid.rpc('award_quest', { p_quest: a.quest_id, p_correct: 5 }))).message).toBe('quest_replaced')
    expect((await fails(h.kid.rpc('award_quest', { p_quest: '99999999-9999-4999-8999-999999999999', p_correct: 5 }))).message).toBe('invalid_quest')
    const result = await ok(h.kid.rpc('award_quest', { p_quest: b.quest_id, p_correct: 5 }))
    expect(await ok(h.kid.rpc('award_quest', { p_quest: b.quest_id, p_correct: 5 }))).toEqual(result)
    const c = await ok<{ quest_id: string }>(h.kid.rpc('start_quest', { p_subject: 'math' }))
    expect(await ok(h.kid.rpc('award_quest', { p_quest: b.quest_id, p_correct: 5 }))).toEqual(result)
    expect(c.quest_id).not.toBe(b.quest_id)
  })

  it('checks replaced before expiry and ignores voided sets in "practising"', async () => {
    const a = await ok<{ quest_id: string }>(h.kid.rpc('start_quest', { p_subject: 'math' }))
    h.advance(1000)
    const b = await ok<{ quest_id: string }>(h.kid.rpc('start_quest', { p_subject: 'spelling' }))
    h.advance(30_000)
    await ok(h.kid.rpc('award_quest', { p_quest: b.quest_id, p_correct: 5 }))
    const maya = (await ok<{ child: { id: string }; status: string }[]>(h.parent.rpc('today_overview'))).find((r) => r.child.id === h.ids.maya)
    expect(maya?.status).not.toBe('practising')
    h.advance(4 * MS_PER_HOUR)
    expect((await fails(h.kid.rpc('award_quest', { p_quest: a.quest_id, p_correct: 5 }))).message).toBe('quest_replaced')
  })

  it('does not void sets that were finished or have expired', async () => {
    const a = await ok<{ quest_id: string }>(h.kid.rpc('start_quest', { p_subject: 'math' }))
    h.advance(4 * MS_PER_HOUR)
    await ok(h.kid.rpc('start_quest', { p_subject: 'math' }))
    expect((await fails(h.kid.rpc('award_quest', { p_quest: a.quest_id, p_correct: 5 }))).message).toBe('quest_expired')
  })
})

describe('late_play_v2 (15.6)', () => {
  let h: Harness
  const at = (agoMs: number) => new Date(h.now() - agoMs).toISOString()
  const spend = (n: number, agoMs: number | null, extra: Data = {}) =>
    h.kid.rpc('spend_time', { p_seconds: 60, p_batch: batch(n), ...(agoMs === null ? {} : { p_at: at(agoMs) }), ...extra })
  const plays = () => mayaEvents(h, 'play').filter((e) => Date.parse(e.at) > h.now() - 5 * MS_PER_DAY)

  beforeEach(() => {
    h = harness()
    setMaya(h, { balance_seconds: 3000, schedule: { ...DEFAULT_SCHEDULE, enabled: true }, settings: settings({ dailyPlayMaxMinutes: 15 }) })
    h.mutate((doc) => { doc.tables.activity_events = doc.tables.activity_events.filter((e) => e.kind !== 'play') })
  })

  it('accepts p_at up to 72 h back, never the future, never before pairing', async () => {
    await ok(spend(1, 3 * MS_PER_HOUR, { p_kind: 'game', p_ref: 'toggle' }))
    expect(Date.parse(plays()[0].ended_at as string)).toBe(h.now() - 3 * MS_PER_HOUR)
    await ok(spend(2, -MS_PER_HOUR, { p_kind: 'game', p_ref: 'pairs' }))
    expect(Date.parse(plays().find((e) => e.data.ref === 'pairs')?.ended_at as string)).toBe(h.now())
    await ok(spend(3, 100 * MS_PER_HOUR, { p_kind: 'game', p_ref: 'toggle' }))
    expect(plays().some((e) => Date.parse(e.ended_at as string) === h.now() - 72 * MS_PER_HOUR)).toBe(true)
    h.mutate((doc) => { doc.tables.devices.forEach((d) => { d.paired_at = at(MS_PER_HOUR) }) })
    await ok(spend(4, 5 * MS_PER_HOUR, { p_kind: 'game', p_ref: 'pairs' }))
    expect(plays().some((e) => Date.parse(e.ended_at as string) === h.now() - MS_PER_HOUR && e.data.ref === 'pairs')).toBe(true)
  })

  it('judges bedtime at p_at in the family zone', async () => {
    // Tue 1 Dec 22:00 in Los Angeles is after the 20:00 school-night bedtime.
    const tue2200 = Date.parse('2026-12-02T06:00:00.000Z')
    await ok(spend(1, h.now() - tue2200, { p_kind: 'game', p_ref: 'toggle' }))
    expect(plays()[0].data).toMatchObject({ late: true })
    // Tue 17:00 is inside the window: not late.
    const tue1700 = Date.parse('2026-12-02T01:00:00.000Z')
    await ok(spend(2, h.now() - tue1700, { p_kind: 'game', p_ref: 'pairs' }))
    expect(plays().find((e) => e.data.ref === 'pairs')?.data).not.toHaveProperty('late')
  })

  it('counts a pause only when it was set at or before p_at', async () => {
    await ok(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'indefinite' }))
    h.advance(10 * MS_PER_MINUTE)
    await ok(spend(1, 2 * MS_PER_MINUTE, { p_kind: 'game', p_ref: 'toggle' }))
    await ok(spend(2, 20 * MS_PER_MINUTE, { p_kind: 'game', p_ref: 'pairs' }))
    expect(plays().find((e) => e.data.ref === 'toggle')?.data).toMatchObject({ late: true })
    expect(plays().find((e) => e.data.ref === 'pairs')?.data).not.toHaveProperty('late')
  })

  it('never marks a batch moved back to the bound as late', async () => {
    setMaya(h, { locked: true, locked_until: null, locked_by: h.ids.parent, locked_at: at(10 * MS_PER_DAY) })
    await ok(spend(1, 3 * MS_PER_HOUR, { p_kind: 'game', p_ref: 'toggle' }))
    await ok(spend(2, 100 * MS_PER_HOUR, { p_kind: 'game', p_ref: 'pairs' }))
    expect(plays().find((e) => e.data.ref === 'toggle')?.data).toMatchObject({ late: true })
    expect(plays().find((e) => e.data.ref === 'pairs')?.data).not.toHaveProperty('late')
  })

  it('counts play toward the play cap of the day it happened, not today', async () => {
    setMaya(h, { played_by_day: {}, played_date: null, played_seconds: 0 })
    await ok(spend(1, 3 * MS_PER_DAY, { p_seconds: 120, p_kind: 'game', p_ref: 'toggle' }))
    const row = mayaRow(h)
    expect(row.played_seconds).toBe(0)
    expect(Object.values(row.played_by_day)).toEqual([120])
    expect(plays()[0].data).not.toHaveProperty('late')
    // Cap of 15 minutes: 14 minutes today leaves room, so a 3-day-old batch cannot tip today over it.
    setMaya(h, { played_by_day: { [new Date(h.now()).toISOString().slice(0, 10)]: 0 } })
    const state = (await ok<{ play_state: { block: string } }>(h.kid.rpc('kid_state'))).play_state
    expect(state.block).toBe('ok')
  })

  it('merges only with a same-ref, same-flag session that ended within 120 s before p_at', async () => {
    await ok(spend(1, 30 * MS_PER_MINUTE, { p_seconds: 30, p_kind: 'game', p_ref: 'toggle' }))
    await ok(spend(2, 30 * MS_PER_MINUTE - 60_000, { p_seconds: 30, p_kind: 'game', p_ref: 'toggle' }))
    expect(plays().map((e) => e.data.seconds)).toEqual([60])
    await ok(spend(3, 30 * MS_PER_MINUTE + 30_000, { p_seconds: 10, p_kind: 'game', p_ref: 'toggle' }))
    expect(plays()).toHaveLength(2)
    await ok(spend(4, 30 * MS_PER_MINUTE - 5 * 60_000, { p_seconds: 10, p_kind: 'game', p_ref: 'toggle' }))
    expect(plays()).toHaveLength(3)
  })

  it('lets carry-over trimmed minutes pay for play that ended before the rollover', async () => {
    setMaya(h, { settings: settings({ carryOverMaxMinutes: 20 }), balance_seconds: 3600, rolled_date: '2000-01-01' })
    await ok(h.kid.rpc('kid_state'))
    expect(mayaRow(h)).toMatchObject({ balance_seconds: 1200, rolled_trim_seconds: 2400 })
    expect(await ok(spend(1, 36 * MS_PER_HOUR, { p_seconds: 100 }))).toBe(1200)
    expect(mayaRow(h).rolled_trim_seconds).toBe(2300)
    expect(await ok(spend(2, MS_PER_MINUTE, { p_seconds: 100 }))).toBe(1100)
    expect(mayaRow(h).rolled_trim_seconds).toBe(2300)
    expect(await ok(spend(3, 36 * MS_PER_HOUR, { p_seconds: 120 }))).toBe(1100)
    expect(mayaRow(h).rolled_trim_seconds).toBe(2180)
  })

  it('remembers batch ids for 14 days', async () => {
    await ok(spend(1, null, { p_seconds: 10 }))
    h.advance(13 * MS_PER_DAY)
    const balance = await ok(spend(1, null, { p_seconds: 10 }))
    expect(await ok(spend(1, null, { p_seconds: 10 }))).toBe(balance)
    expect(h.doc().tables.spend_batches.some((b) => b.batch_id === batch(1))).toBe(true)
  })
})

describe('jar_events and who answered (15.7)', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    setMaya(h, { balance_seconds: 600 })
    h.mutate((doc) => {
      doc.tables.time_requests = []
      doc.tables.activity_events = doc.tables.activity_events.filter((e) => e.child_id !== h.ids.maya)
    })
  })

  const jar = async () => (await ok<{ jar_events: Data[] }>(h.kid.rpc('kid_state'))).jar_events

  it('lists gifts, undo, take-backs, answers and auto answers, newest first with signed minutes', async () => {
    await ok(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 10 }))
    h.advance(1000)
    await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -4, p_reason: 'undo' }))
    h.advance(1000)
    await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -3, p_reason: 'consequence' }))
    h.advance(1000)
    setMaya(h, { balance_seconds: 0 })
    const req = await ok<{ id: string }>(h.kid.rpc('request_time', { p_minutes: 10, p_reason: 'finish_video' }))
    h.advance(1000)
    await ok(h.parent.rpc('decide_request', { p_id: req.id, p_approve: true, p_note: 'do_a_set' }))
    const events = await jar()
    expect(events.map((e) => [e.kind, e.minutes, e.actor_name, e.reason, e.note])).toEqual([
      ['answer', 10, 'Alex', null, 'do_a_set'],
      ['take_back', -3, 'Alex', 'consequence', null],
      ['undo', -4, 'Alex', 'undo', null],
      ['gift', 10, 'Alex', null, null],
    ])
    for (const e of events) {
      expect(typeof e.id).toBe('number')
      expect(typeof e.at).toBe('string')
    }
  })

  it('shows auto answers and the carry-over trim without a name; denials are not listed', async () => {
    setMaya(h, { settings: settings({ autoAnswer: { mode: 'give', upTo: 10, ifPassedToday: false }, carryOverMaxMinutes: 5 }), balance_seconds: 0 })
    await ok(h.kid.rpc('request_time', { p_minutes: 10, p_reason: 'finish_video' }))
    h.advance(11 * MS_PER_MINUTE)
    setMaya(h, { balance_seconds: 3600, rolled_date: '2000-01-01' })
    const events = await jar()
    expect(events.map((e) => [e.kind, e.actor_name, e.reason])).toEqual(expect.arrayContaining([
      ['auto_answer', null, null], ['take_back', null, 'carry_over'],
    ]))
    expect(events.find((e) => e.kind === 'auto_answer')).toMatchObject({ minutes: 10 })
    expect(events.find((e) => e.reason === 'carry_over')!.minutes as number).toBeLessThan(0)
  })

  it('keeps at most 20 events from the last 7 days', async () => {
    for (let i = 0; i < 22; i++) await ok(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 1 }))
    expect(await jar()).toHaveLength(20)
    h.advance(8 * MS_PER_DAY)
    expect(await jar()).toHaveLength(0)
  })

  it('names the decider in every request JSON and leaves it null otherwise', async () => {
    setMaya(h, { balance_seconds: 0 })
    const req = await ok<{ id: string; answered_by_name: unknown }>(h.kid.rpc('request_time', { p_minutes: 10, p_reason: 'finish_video' }))
    expect(req.answered_by_name).toBeNull()
    const listed = async () => (await ok<Data[]>(h.parent.rpc('list_requests'))).find((r) => r.id === req.id)
    expect((await listed())?.answered_by_name).toBeNull()
    await ok(h.parent.rpc('decide_request', { p_id: req.id, p_approve: true }))
    expect((await listed())?.answered_by_name).toBe('Alex')
    expect((await ok<{ last_request: Data }>(h.kid.rpc('kid_state'))).last_request.answered_by_name).toBe('Alex')
    const exported = await ok<{ requests: Data[] }>(h.parent.rpc('export_family'))
    expect(exported.requests.find((r) => r.id === req.id)?.answered_by_name).toBe('Alex')
    setMaya(h, { balance_seconds: 0 })
    const cancelled = await ok<{ id: string }>(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))
    await ok(h.kid.rpc('cancel_request', { p_id: cancelled.id }))
    expect((await ok<Data[]>(h.parent.rpc('list_requests'))).find((r) => r.id === cancelled.id)?.answered_by_name).toBeNull()
  })

  it('stores the minutes that really fitted as granted_minutes', async () => {
    setMaya(h, { balance_seconds: 0 })
    const a = await ok<{ id: string }>(h.kid.rpc('request_time', { p_minutes: 15, p_reason: 'weekend' }))
    setMaya(h, { balance_seconds: 86_400 - 100 })
    expect(await ok(h.parent.rpc('decide_request', { p_id: a.id, p_approve: true }))).toMatchObject({ granted_minutes: 2 })
    expect(h.doc().tables.time_requests.find((r) => r.id === a.id)?.granted_minutes).toBe(2)
  })

  it('subtracts undone gifts from "given" today and in the week, never below 0', async () => {
    await ok(h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 10 }))
    await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -4, p_reason: 'undo' }))
    await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -3, p_reason: 'mistake' }))
    const given = async () => (await ok<{ child: { id: string }; bonus_today_seconds: number }[]>(h.parent.rpc('today_overview')))
      .find((r) => r.child.id === h.ids.maya)?.bonus_today_seconds
    expect(await given()).toBe(360)
    const weekly = await ok<{ totals: { given_s: number } }>(h.parent.rpc('weekly_summary', { p_child: h.ids.maya, p_week_start: '2026-11-30' }))
    expect(weekly.totals.given_s).toBe(360)
    await ok(h.parent.rpc('adjust_jar', { p_child: h.ids.maya, p_minutes: -20, p_reason: 'undo' }))
    expect(await given()).toBeGreaterThanOrEqual(0)
  })
})

describe('push (15.8)', () => {
  const args = { p_endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p_p256dh: 'x'.repeat(87), p_auth: 'y'.repeat(22) }

  it('accepts grown-ups and stores nothing; devices get not_owner', async () => {
    const h = harness()
    const before = JSON.stringify(h.doc().tables)
    expect(await ok(h.parent.rpc('save_push_subscription', args))).toBeNull()
    expect(await ok(h.parent.rpc('delete_push_subscription', { p_endpoint: args.p_endpoint }))).toBeNull()
    expect(JSON.stringify(h.doc().tables)).toBe(before)
    expect((await fails(h.kid.rpc('save_push_subscription', args))).message).toBe('not_owner')
    expect((await fails(h.kid.rpc('delete_push_subscription', { p_endpoint: args.p_endpoint }))).message).toBe('not_owner')
    expect((await fails(h.parent.rpc('save_push_subscription', { p_endpoint: args.p_endpoint }))).code).toBe('PGRST202')
  })
})

describe('older saved documents', () => {
  it('get the round 2 fields with sensible defaults', () => {
    const h = harness()
    const doc = h.doc()
    for (const c of doc.tables.children) {
      const loose = c as unknown as Record<string, unknown>
      for (const k of ['rolled_trim_seconds', 'played_by_day', 'locked_by', 'locked_at']) delete loose[k]
    }
    for (const q of doc.tables.quest_tokens) delete (q as unknown as Record<string, unknown>).voided_at
    const upgraded = upgradeDoc(doc)
    for (const c of upgraded.tables.children) {
      expect(c).toMatchObject({ rolled_trim_seconds: 0, played_by_day: {}, locked_by: null, locked_at: null })
    }
    expect(upgradeDoc(upgraded)).toEqual(upgraded)
  })
})
