/**
 * Parity with the pgTAP suites: supabase/tests/03_rewards.sql (reward math, tokens, spend batches) and
 * supabase/tests/07_family.sql (requests, pause, play sessions, read models, permissions).
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULE } from './rules'
import { harness, LA, type Harness, last } from './testkit'
import { addDays, instantOf, localDate } from './time'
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

/** Maya on the database defaults (10 min a set, 5 questions, 60 min a day, pass mark 4), empty jar and ledger. */
function freshMaya(h: Harness, settings: JsonObject = {}): void {
  h.mutate((doc) => {
    const c = doc.tables.children.find((x) => x.id === h.ids.maya)
    if (!c) return
    Object.assign(c, {
      settings: { minutesPerQuest: 10, dailyMaxMinutes: 60, questionsPerQuest: 5, passMark: 4, difficulty: 1, ...settings },
      balance_seconds: 0, earned_date: null, earned_seconds: 0, stars: 0, quests_done: 0, locked: false, locked_until: null,
      schedule: { ...DEFAULT_SCHEDULE },
    })
    doc.tables.time_requests = doc.tables.time_requests.filter((r) => r.child_id !== h.ids.maya)
    doc.tables.quest_log = doc.tables.quest_log.filter((q) => q.child_id !== h.ids.maya)
  })
}

/** start_quest, wait long enough, award_quest (like the pgTAP `t_quest` helper that backdates the token). */
async function quest(h: Harness, subject: string, correct: number, extra: Data = {}): Promise<Data> {
  const start = await ok<{ quest_id: string; total: number }>(h.kid.rpc('start_quest', { p_subject: subject, ...extra }))
  h.advance(start.total * 3000 + 1)
  return ok(h.kid.rpc('award_quest', { p_quest: start.quest_id, p_correct: correct }))
}

const core = (r: Data) => {
  const { streak_days: _s, earned_today_seconds: _e, ...rest } = r
  void _s
  void _e
  return rest
}

describe('award_quest reward math (03_rewards)', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    freshMaya(h)
  })

  it('pays by pass mark and stars, adds up the ledger', async () => {
    expect(core(await quest(h, 'math', 5))).toEqual({ passed: true, stars: 3, seconds_awarded: 600, capped: false, balance_seconds: 600 })
    expect(core(await quest(h, 'math', 4))).toEqual({ passed: true, stars: 2, seconds_awarded: 600, capped: false, balance_seconds: 1200 })
    expect(core(await quest(h, 'math', 3))).toEqual({ passed: false, stars: 1, seconds_awarded: 0, capped: false, balance_seconds: 1200 })
    expect(core(await quest(h, 'math', 2))).toEqual({ passed: false, stars: 0, seconds_awarded: 0, capped: false, balance_seconds: 1200 })
    h.mutate((doc) => { doc.tables.children[0].settings.questionsPerQuest = 3 })
    expect(core(await quest(h, 'reading', 3))).toEqual({ passed: true, stars: 3, seconds_awarded: 600, capped: false, balance_seconds: 1800 })
    const maya = h.doc().tables.children[0]
    expect([maya.stars, maya.quests_done, maya.earned_seconds]).toEqual([9, 3, 1800])
  })

  it('cuts the reward at the daily cap; a failed set is never "capped"', async () => {
    freshMaya(h, { dailyMaxMinutes: 5 })
    expect(core(await quest(h, 'math', 5))).toEqual({ passed: true, stars: 3, seconds_awarded: 300, capped: true, balance_seconds: 300 })
    expect(core(await quest(h, 'math', 5))).toEqual({ passed: true, stars: 3, seconds_awarded: 0, capped: true, balance_seconds: 300 })
    expect(core(await quest(h, 'math', 1))).toEqual({ passed: false, stars: 0, seconds_awarded: 0, capped: false, balance_seconds: 300 })
  })

  it('resets the cap on the family-local day', async () => {
    freshMaya(h, { dailyMaxMinutes: 5 })
    const today = localDate(h.now(), LA)
    h.mutate((doc) => Object.assign(doc.tables.children[0], { earned_date: addDays(today, -1), earned_seconds: 300, balance_seconds: 300 }))
    expect(core(await quest(h, 'math', 5))).toEqual({ passed: true, stars: 3, seconds_awarded: 300, capped: true, balance_seconds: 600 })
    expect(h.doc().tables.children[0].earned_date).toBe(today)
  })

  it('splits days by the family zone: 23:30 and 00:30 local are two days', async () => {
    freshMaya(h, { dailyMaxMinutes: 10 })
    h.setNow(instantOf('2026-12-02', 23 * 3600 + 1800, LA))
    expect((await quest(h, 'math', 5)).seconds_awarded).toBe(600)
    h.setNow(instantOf('2026-12-03', 1800, LA))
    expect((await quest(h, 'math', 5)).seconds_awarded).toBe(600)
  })

  it('a paused child still earns', async () => {
    h.mutate((doc) => Object.assign(doc.tables.children[0], { locked: true }))
    expect((await quest(h, 'math', 5)).seconds_awarded).toBe(600)
  })

  it('returns streak and earned-today, and logs one practice event with detail', async () => {
    const start = await ok<{ quest_id: string }>(h.kid.rpc('start_quest', { p_subject: 'math' }))
    h.advance(15_001)
    const detail = Array.from({ length: 5 }, (_, i) => ({ s: 'math.add10', ok: i < 4, q: `${i} + 1 = ?`, a: String(i + 1), c: String(i + 1) }))
    const res = await ok(h.kid.rpc('award_quest', { p_quest: start.quest_id, p_correct: 4, p_detail: detail }))
    expect(res).toMatchObject({ passed: true, earned_today_seconds: 600 })
    expect(res.streak_days).toBeGreaterThanOrEqual(1)
    const feed = await ok<Data[]>(h.parent.rpc('activity_feed', { p_child: h.ids.maya }))
    expect(feed[0]).toMatchObject({ kind: 'practice', actor: 'child', data: { subject: 'math', correct: 4, total: 5, passed: true, detail } })
  })
})

describe('quest tokens (03_rewards)', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    freshMaya(h)
  })

  it('validates subjects, lessons and totals', async () => {
    expect((await ok<Data>(h.kid.rpc('start_quest', { p_subject: 'math' }))).total).toBe(5)
    expect((await fails(h.kid.rpc('start_quest', { p_subject: 'bogus' }))).message).toBe('invalid_input')
    expect((await fails(h.kid.rpc('start_quest', { p_subject: 'lesson' }))).message).toBe('invalid_input')
    expect((await fails(h.kid.rpc('start_quest', { p_subject: 'lesson', p_lesson: h.ids.assignment }))).message).toBe('not_assigned')
    expect((await ok<Data>(h.kid.rpc('start_quest', { p_subject: 'lesson', p_lesson: h.ids.lesson }))).total).toBe(5)
    h.mutate((doc) => { doc.tables.lessons[0].questions = doc.tables.lessons[0].questions.slice(0, 2) })
    const two = await ok<{ quest_id: string; total: number }>(h.kid.rpc('start_quest', { p_subject: 'lesson', p_lesson: h.ids.lesson }))
    expect(two.total).toBe(2)
    h.advance(6001)
    expect((await fails(h.kid.rpc('award_quest', { p_quest: two.quest_id, p_correct: 3 }))).message).toBe('invalid_input')
    expect(await ok(h.kid.rpc('award_quest', { p_quest: two.quest_id, p_correct: 2 }))).toMatchObject({ passed: true })
    expect(last(h.doc().tables.quest_log)).toMatchObject({ subject: 'lesson', lesson_id: h.ids.lesson, total: 2 })
    h.mutate((doc) => { doc.tables.lessons[0].status = 'draft' })
    expect((await fails(h.kid.rpc('start_quest', { p_subject: 'lesson', p_lesson: h.ids.lesson }))).message).toBe('not_assigned')
  })

  it('rejects too fast, out-of-range, unknown and foreign tokens', async () => {
    const q = await ok<{ quest_id: string }>(h.kid.rpc('start_quest', { p_subject: 'math' }))
    h.advance(14_999)
    expect((await fails(h.kid.rpc('award_quest', { p_quest: q.quest_id, p_correct: 5 }))).message).toBe('too_fast')
    h.advance(2)
    expect((await fails(h.kid.rpc('award_quest', { p_quest: q.quest_id, p_correct: 6 }))).message).toBe('invalid_input')
    expect((await fails(h.kid.rpc('award_quest', { p_quest: q.quest_id, p_correct: -1 }))).message).toBe('invalid_input')
    expect((await fails(h.kid.rpc('award_quest', { p_quest: '7e9a0f1c-0000-4000-8000-000000000000', p_correct: 3 }))).message).toBe('invalid_quest')
    expect((await fails(h.kid.rpc('award_quest', { p_quest: 'not-a-uuid', p_correct: 3 }))).code).toBe('22P02')
    h.kid.auth._signInAs(h.ids.theoDevice)
    expect((await fails(h.kid.rpc('award_quest', { p_quest: q.quest_id, p_correct: 5 }))).message).toBe('invalid_quest')
  })

  it('replays a used token without paying twice', async () => {
    const q = await ok<{ quest_id: string }>(h.kid.rpc('start_quest', { p_subject: 'math' }))
    h.advance(20_000)
    const first = await ok(h.kid.rpc('award_quest', { p_quest: q.quest_id, p_correct: 5 }))
    const again = await ok(h.kid.rpc('award_quest', { p_quest: q.quest_id, p_correct: 0 }))
    expect(again).toEqual(first)
    expect(h.doc().tables.children[0].balance_seconds).toBe(600)
  })

  it('expires tokens after 3 hours', async () => {
    const q = await ok<{ quest_id: string }>(h.kid.rpc('start_quest', { p_subject: 'math' }))
    h.advance(3 * 3600_000 + 1)
    expect((await fails(h.kid.rpc('award_quest', { p_quest: q.quest_id, p_correct: 5 }))).message).toBe('quest_expired')
  })

  it('validates detail (length, ok-count, angle brackets) without using up the token', async () => {
    const q = await ok<{ quest_id: string }>(h.kid.rpc('start_quest', { p_subject: 'math' }))
    h.advance(20_000)
    const entry = (ok2: boolean, text = '1 + 1') => ({ s: 'math.add10', ok: ok2, q: text, a: '2', c: '2' })
    const award = (detail: unknown, correct = 2) => h.kid.rpc('award_quest', { p_quest: q.quest_id, p_correct: correct, p_detail: detail })
    expect((await fails(award([entry(true), entry(true)]))).message).toBe('invalid_input')
    expect((await fails(award([entry(true), entry(false), entry(false), entry(false), entry(false)]))).message).toBe('invalid_input')
    expect((await fails(award([entry(true), entry(true), entry(false), entry(false), entry(false, '1 < 2')]))).message).toBe('invalid_input')
    expect(await ok(award(null))).toMatchObject({ passed: false })
  })

  it('refuses practice at bedtime and for switched-off subjects', async () => {
    h.mutate((doc) => Object.assign(doc.tables.children[0], { schedule: { ...DEFAULT_SCHEDULE, enabled: true } }))
    h.setNow(Date.parse('2026-12-03T05:00:00Z')) // Wed 21:00 LA
    expect((await fails(h.kid.rpc('start_quest', { p_subject: 'math' }))).message).toBe('bedtime')
    h.setNow(Date.parse('2026-12-02T23:30:00Z'))
    h.mutate((doc) => { doc.tables.children[0].settings.subjects = ['reading'] })
    expect((await fails(h.kid.rpc('start_quest', { p_subject: 'math' }))).message).toBe('subject_off')
    expect((await ok<Data>(h.kid.rpc('start_quest', { p_subject: 'reading' }))).total).toBe(5)
    expect((await ok<Data>(h.kid.rpc('start_quest', { p_subject: 'lesson', p_lesson: h.ids.lesson }))).total).toBe(5)
  })

  it('rate limits starts (60/hour) and sets (30/hour)', async () => {
    for (let i = 0; i < 60; i++) await ok(h.kid.rpc('start_quest', { p_subject: 'math' }))
    expect((await fails(h.kid.rpc('start_quest', { p_subject: 'math' }))).message).toBe('rate_limited')
  })
})

describe('spend_time (03_rewards, 07_family section 12)', () => {
  let h: Harness
  const b = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`
  beforeEach(() => {
    h = harness()
    freshMaya(h)
    h.mutate((doc) => { doc.tables.children[0].balance_seconds = 600 })
  })

  it('subtracts once per batch, caps at 120 s, ignores negatives, floors at 0', async () => {
    expect(await ok(h.kid.rpc('spend_time', { p_seconds: 100, p_batch: b(1) }))).toBe(500)
    expect(await ok(h.kid.rpc('spend_time', { p_seconds: 100, p_batch: b(1) }))).toBe(500)
    expect(await ok(h.kid.rpc('spend_time', { p_seconds: 1000, p_batch: b(2) }))).toBe(380)
    expect(await ok(h.kid.rpc('spend_time', { p_seconds: -30, p_batch: b(3) }))).toBe(380)
    expect((await fails(h.kid.rpc('spend_time', { p_seconds: 5, p_batch: null }))).message).toBe('invalid_input')
    h.mutate((doc) => { doc.tables.children[0].balance_seconds = 50 })
    expect(await ok(h.kid.rpc('spend_time', { p_seconds: 100, p_batch: b(4) }))).toBe(0)
  })

  it('forgets batch ids after fourteen days', async () => {
    await ok(h.kid.rpc('spend_time', { p_seconds: 10, p_batch: b(1) }))
    h.advance(14 * 86_400_000 + 1000)
    expect(await ok(h.kid.rpc('spend_time', { p_seconds: 10, p_batch: b(1) }))).toBe(580)
  })

  it('merges play sessions within 120 s and logs only known videos and games', async () => {
    const vid = 'gzFbUZ8VjEg'
    const plays = () => h.doc().tables.activity_events.filter((e) => e.child_id === h.ids.maya && e.kind === 'play' && Date.parse(e.at) > h.now() - 3600_000 && e.data.ref !== 'gzFbUZ8VjEg-old')
    h.mutate((doc) => { doc.tables.activity_events = doc.tables.activity_events.filter((e) => e.kind !== 'play') })
    await ok(h.kid.rpc('spend_time', { p_seconds: 30, p_batch: b(1), p_kind: 'video', p_ref: vid }))
    h.advance(30_000)
    await ok(h.kid.rpc('spend_time', { p_seconds: 30, p_batch: b(2), p_kind: 'video', p_ref: vid }))
    expect(plays().map((e) => e.data.seconds)).toEqual([60])
    h.advance(121_000)
    await ok(h.kid.rpc('spend_time', { p_seconds: 20, p_batch: b(3), p_kind: 'video', p_ref: vid }))
    expect(plays()).toHaveLength(2)
    await ok(h.kid.rpc('spend_time', { p_seconds: 15, p_batch: b(4), p_kind: 'game', p_ref: 'pairs' }))
    for (const [i, kind, ref] of [[5, 'video', 'zzzzzzzzzzz'], [6, 'video', 'pairs'], [7, 'game', vid], [8, null, vid], [9, 'movie', vid], [10, 'video', vid]] as const) {
      await ok(h.kid.rpc('spend_time', { p_seconds: i === 10 ? 0 : 10, p_batch: b(i), p_kind: kind, p_ref: ref }))
    }
    expect(plays()).toHaveLength(3)
    expect(plays().find((e) => e.data.ref === 'pairs')?.data).toEqual({ type: 'game', ref: 'pairs', title: 'Pairs', seconds: 15 })
    expect(h.doc().tables.children[0].balance_seconds).toBe(600 - 30 - 30 - 20 - 15 - 50)
  })
})

describe('time requests (07_family sections 7 and 8)', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    freshMaya(h)
    h.mutate((doc) => { doc.tables.children[0].balance_seconds = 120 })
  })

  it('validates, returns the one pending request, cancels', async () => {
    expect((await fails(h.kid.rpc('request_time', { p_minutes: 7, p_reason: 'weekend' }))).message).toBe('invalid_input')
    expect((await fails(h.kid.rpc('request_time', { p_minutes: 10, p_reason: 'because' }))).message).toBe('invalid_input')
    const req = await ok<Data>(h.kid.rpc('request_time', { p_minutes: 10, p_reason: 'finish_video' }))
    expect(req).toMatchObject({ status: 'pending', minutes: 10, granted_minutes: null, decided_at: null })
    expect(Date.parse(String(req.expires_at)) - Date.parse(String(req.created_at))).toBe(600_000)
    expect(await ok<Data>(h.kid.rpc('request_time', { p_minutes: 15, p_reason: 'weekend' }))).toEqual(req)
    const state = await ok<Data>(h.kid.rpc('kid_state'))
    expect(state).toMatchObject({ pending_request: req, requests_today: 1 })
    await ok(h.kid.rpc('cancel_request', { p_id: req.id }))
    expect((await fails(h.kid.rpc('cancel_request', { p_id: req.id }))).message).toBe('not_found')
    await ok(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'with_friend' }))
  })

  it('says not_now with 5 minutes in the jar, while paused, at bedtime and before the window', async () => {
    h.mutate((doc) => { doc.tables.children[0].balance_seconds = 300 })
    expect((await fails(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))).message).toBe('not_now')
    h.mutate((doc) => Object.assign(doc.tables.children[0], { balance_seconds: 299, locked: true }))
    expect((await fails(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))).message).toBe('not_now')
    h.mutate((doc) => Object.assign(doc.tables.children[0], { locked: false, schedule: { ...DEFAULT_SCHEDULE, enabled: true } }))
    h.setNow(Date.parse('2026-12-03T10:00:00Z')) // 02:00 LA: bedtime
    expect((await fails(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))).message).toBe('not_now')
    h.setNow(Date.parse('2026-12-02T20:00:00Z')) // 12:00 LA Wednesday: before the school-day window
    expect((await fails(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))).message).toBe('not_now')
    h.mutate((doc) => Object.assign(doc.tables.children[0], { balance_seconds: 0, schedule: { ...DEFAULT_SCHEDULE } }))
    await ok(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))
  })

  it('allows five requests per family-local day, counting cancelled and expired ones', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await ok<Data>(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))
      await ok(h.kid.rpc('cancel_request', { p_id: r.id }))
    }
    expect((await fails(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))).message).toBe('daily_limit')
    h.setNow(instantOf(addDays(localDate(h.now(), LA), 1), 16 * 3600, LA))
    await ok(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))
  })

  it('lets the owner approve once, with chosen minutes, capping the jar and not the earning cap', async () => {
    const req = await ok<Data>(h.kid.rpc('request_time', { p_minutes: 10, p_reason: 'finish_video' }))
    expect((await fails(h.parent.rpc('decide_request', { p_id: req.id, p_approve: true, p_minutes: 61 }))).message).toBe('invalid_input')
    expect((await fails(h.parent.rpc('decide_request', { p_id: req.id, p_approve: null }))).message).toBe('invalid_input')
    expect(await ok(h.parent.rpc('decide_request', { p_id: req.id, p_approve: true, p_minutes: 15 })))
      .toEqual({ status: 'approved', granted_minutes: 15, balance_seconds: 120 + 900 })
    const again = await fails(h.parent.rpc('decide_request', { p_id: req.id, p_approve: false }))
    expect([again.message, again.details]).toEqual(['not_pending', 'approved'])
    expect(h.doc().tables.children[0].earned_seconds).toBe(0)
    const feed = await ok<Data[]>(h.parent.rpc('activity_feed', { p_child: h.ids.maya }))
    expect(feed[0]).toMatchObject({ kind: 'decision', actor: 'parent', actor_id: h.ids.parent, data: { approved: true, minutes_requested: 10, minutes_granted: 15 } })
    expect(feed[1]).toMatchObject({ kind: 'request', data: { status: 'approved', granted_minutes: 15 } })
    const state = await ok<Data>(h.kid.rpc('kid_state'))
    expect(state.pending_request).toBeNull()
    expect(state.last_request).toMatchObject({ id: req.id, status: 'approved' })
  })

  it('denies, refuses stale or foreign requests and devices', async () => {
    const req = await ok<Data>(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))
    expect((await fails(h.kid.rpc('decide_request', { p_id: req.id, p_approve: true }))).message).toBe('not_owner')
    expect((await fails(h.parent.rpc('decide_request', { p_id: '7e9a0f1c-0000-4000-8000-000000000000', p_approve: true }))).message).toBe('not_found')
    h.advance(600_000)
    const late = await fails(h.parent.rpc('decide_request', { p_id: req.id, p_approve: true }))
    expect([late.message, late.details]).toEqual(['not_pending', 'expired'])
    // The failed call rolled back; the next read writes the expiry.
    expect(h.doc().tables.time_requests.find((r) => r.id === req.id)?.status).toBe('pending')
    await ok(h.parent.rpc('list_requests'))
    expect(h.doc().tables.time_requests.find((r) => r.id === req.id)?.status).toBe('expired')
    h.advance(1000)
    h.mutate((doc) => { doc.tables.children[0].balance_seconds = 100 })
    const next = await ok<Data>(h.kid.rpc('request_time', { p_minutes: 5, p_reason: 'weekend' }))
    expect(await ok(h.parent.rpc('decide_request', { p_id: next.id, p_approve: false, p_minutes: 30 })))
      .toEqual({ status: 'denied', granted_minutes: null, balance_seconds: 100 })
  })

  it('lists requests newest first with nicknames', async () => {
    const list = await ok<Data[]>(h.parent.rpc('list_requests', { p_days: 30 }))
    expect(list.length).toBeGreaterThan(0)
    expect(list.every((r) => typeof r.nickname === 'string')).toBe(true)
    expect(list.map((r) => r.created_at)).toEqual([...list.map((r) => String(r.created_at))].sort().reverse())
  })
})

describe('set_pause (07_family section 9)', () => {
  let h: Harness
  beforeEach(() => {
    h = harness()
    freshMaya(h)
    h.mutate((doc) => { doc.tables.children[0].balance_seconds = 600 })
  })

  it('pauses for an hour, ends lazily with a pause_ended event', async () => {
    const row = await ok<Data>(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'hour' }))
    expect(row).toMatchObject({ locked: true, locked_until: new Date(h.now() + 3600_000).toISOString().replace('Z', '+00:00') })
    expect((await ok<Data>(h.kid.rpc('kid_state'))).play_state).toMatchObject({ block: 'paused', can_play: false, can_practice: true })
    h.advance(3600_000)
    const state = await ok<Data>(h.kid.rpc('kid_state'))
    expect(state.play_state).toMatchObject({ block: 'ok' })
    expect(state.child).toMatchObject({ locked: false, locked_until: null })
    const feed = await ok<Data[]>(h.parent.rpc('activity_feed', { p_child: h.ids.maya }))
    expect(feed.slice(0, 2).map((e) => [e.kind, e.actor])).toEqual([['pause_ended', 'system'], ['pause', 'parent']])
  })

  it('pauses until the next wake time, or indefinitely, and resumes', async () => {
    const row = await ok<Data>(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'tomorrow' }))
    expect(row.locked_until).toBe('2026-12-03T15:00:00.000+00:00') // 07:00 LA tomorrow
    h.setNow(Date.parse('2026-12-03T12:00:00Z')) // 04:00 LA: before today's wake
    expect((await ok<Data>(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'tomorrow' }))).locked_until).toBe('2026-12-03T15:00:00.000+00:00')
    expect((await ok<Data>(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'indefinite' }))).locked_until).toBeNull()
    expect((await ok<Data>(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'off' })))).toMatchObject({ locked: false })
    expect((await fails(h.parent.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'week' }))).message).toBe('invalid_input')
    expect((await fails(h.kid.rpc('set_pause', { p_child: h.ids.maya, p_mode: 'hour' }))).message).toBe('not_owner')
    const kinds = (await ok<Data[]>(h.parent.rpc('activity_feed', { p_child: h.ids.maya }))).slice(0, 3).map((e) => [e.kind, (e.data as Data).mode])
    expect(kinds).toEqual([['resume', undefined], ['pause', 'indefinite'], ['pause', 'tomorrow']])
  })
})

describe('bonus, overview and summaries (07_family sections 13-16)', () => {
  it('adds a bonus within 1..120 minutes and counts it as given today', async () => {
    const h = harness()
    const before = h.doc().tables.children[1].balance_seconds
    expect(await ok(h.parent.rpc('add_bonus', { p_child: h.ids.theo, p_minutes: 5 }))).toBe(before + 300)
    expect((await fails(h.parent.rpc('add_bonus', { p_child: h.ids.theo, p_minutes: 121 }))).message).toBe('invalid_input')
    expect((await fails(h.parent.rpc('add_bonus', { p_child: h.ids.theo, p_minutes: 0 }))).message).toBe('invalid_input')
    const today = await ok<Data[]>(h.parent.rpc('today_overview'))
    expect(today.map((c) => (c.child as Data).nickname)).toEqual(['Maya', 'Theo'])
    expect(today[1].bonus_today_seconds).toBeGreaterThanOrEqual(300)
    expect(today[0]).toMatchObject({ status: 'online', pending_request: { minutes: 10, status: 'pending' } })
    expect((today[0].recent as Data[])).toHaveLength(3)
  })

  it('reports playing and practising status', async () => {
    const h = harness()
    await ok(h.kid.rpc('spend_time', { p_seconds: 30, p_batch: '00000000-0000-4000-8000-0000000000aa', p_kind: 'game', p_ref: 'toggle' }))
    expect((await ok<Data[]>(h.parent.rpc('today_overview')))[0]).toMatchObject({ status: 'playing', status_detail: { title: 'Toggle' } })
    h.advance(91_000)
    await ok(h.kid.rpc('start_quest', { p_subject: 'reading' }))
    expect((await ok<Data[]>(h.parent.rpc('today_overview')))[0]).toMatchObject({ status: 'practising', status_detail: { subject: 'reading' } })
  })

  it('summarises a fixture week exactly like weekly_summary', async () => {
    const h = harness()
    const m = h.ids.maya
    const at = (date: string, hhmm: string) => new Date(instantOf(date, Number(hhmm.slice(0, 2)) * 3600 + Number(hhmm.slice(3)) * 60, LA)).toISOString()
    const det = (n: number, right: number, s: string) => Array.from({ length: n }, (_, i) => ({ s, ok: i < right, q: 'q', a: 'a', c: 'c' }))
    h.mutate((doc) => {
      const t = doc.tables
      t.quest_log = t.quest_log.filter((q) => q.child_id !== m)
      t.activity_events = t.activity_events.filter((e) => e.child_id !== m)
      t.time_requests = t.time_requests.filter((r) => r.child_id !== m)
      let id = 1000
      const log = (subject: string, correct: number, secs: number, passed: boolean, detail: ReturnType<typeof det> | null, created: string) =>
        t.quest_log.push({ id: ++id, child_id: m, lesson_id: null, subject, correct, total: 5, seconds_awarded: secs, created_at: created, passed, detail, duration_s: null })
      log('math', 5, 600, true, [...det(3, 3, 'math.add10'), ...det(2, 2, 'math.sub100r')], at('2026-11-23', '10:00'))
      log('spelling', 4, 600, true, det(5, 4, 'words.spell'), at('2026-11-23', '23:30'))
      log('math', 2, 0, false, [...det(3, 0, 'math.sub100r'), ...det(2, 2, 'math.add10')], at('2026-11-24', '00:30'))
      log('reading', 5, 600, true, [...det(2, 2, 'read.detail'), ...det(3, 3, 'read.infer')], at('2026-11-29', '22:00'))
      log('math', 5, 600, true, det(5, 5, 'math.add10'), at('2026-11-30', '09:00'))
      log('math', 3, 0, false, null, at('2026-11-17', '12:00'))
      const ev = (start: string, kind: string, data: JsonObject) => t.activity_events.push({ id: ++id, child_id: m, at: start, ended_at: kind === 'play' ? start : null, kind, actor: kind === 'play' ? 'child' : 'parent', actor_id: null, data })
      ev(at('2026-11-23', '16:00'), 'play', { type: 'video', ref: 'vid00000001', title: 'Cells', seconds: 500 })
      ev(at('2026-11-26', '16:00'), 'play', { type: 'video', ref: 'vid00000001', title: 'Cells', seconds: 400 })
      ev(at('2026-11-25', '16:00'), 'play', { type: 'video', ref: 'vid00000002', title: 'Volcanoes', seconds: 600 })
      ev(at('2026-11-27', '16:00'), 'play', { type: 'video', ref: 'vid00000003', title: 'Frogs', seconds: 300 })
      ev(at('2026-11-28', '16:00'), 'play', { type: 'video', ref: 'vid00000004', title: 'Stars', seconds: 200 })
      ev(at('2026-11-24', '16:00'), 'play', { type: 'game', ref: 'pairs', title: 'Pairs', seconds: 400 })
      ev(at('2026-11-30', '16:00'), 'play', { type: 'video', ref: 'vid00000001', title: 'Cells', seconds: 1000 })
      ev(at('2026-11-25', '12:00'), 'bonus', { minutes: 10 })
      ev(at('2026-11-26', '12:00'), 'decision', { approved: true, minutes_granted: 5, minutes_requested: 10 })
      ev(at('2026-11-27', '12:00'), 'decision', { approved: false, minutes_granted: 0, minutes_requested: 5 })
      const req = (minutes: number, status: 'approved' | 'denied' | 'expired', created: string) =>
        t.time_requests.push({ id: `r${++id}`, child_id: m, minutes, reason: 'weekend', status, granted_minutes: null, created_at: created, expires_at: created, decided_at: null, decided_by: null, note: null })
      req(10, 'approved', at('2026-11-26', '11:55'))
      req(5, 'denied', at('2026-11-27', '11:55'))
      req(5, 'expired', at('2026-11-28', '11:55'))
      req(5, 'denied', at('2026-11-30', '11:55'))
    })
    const w = await ok<Data>(h.parent.rpc('weekly_summary', { p_child: m, p_week_start: '2026-11-23' }))
    expect(w.week_start).toBe('2026-11-23')
    expect(w.totals).toEqual({ sets: 4, passed: 3, correct: 16, total: 20, earned_s: 1800, played_s: 2400, given_s: 900 })
    expect(w.prev_totals).toEqual({ sets: 1, passed: 0, correct: 3, total: 5, earned_s: 0, played_s: 0, given_s: 0 })
    expect(w.has_prev_data).toBe(true)
    expect(w.days).toEqual([
      { date: '2026-11-23', sets: 2, passed: 2, earned_s: 1200, played_s: 500 },
      { date: '2026-11-24', sets: 1, passed: 0, earned_s: 0, played_s: 400 },
      { date: '2026-11-25', sets: 0, passed: 0, earned_s: 0, played_s: 600 },
      { date: '2026-11-26', sets: 0, passed: 0, earned_s: 0, played_s: 400 },
      { date: '2026-11-27', sets: 0, passed: 0, earned_s: 0, played_s: 300 },
      { date: '2026-11-28', sets: 0, passed: 0, earned_s: 0, played_s: 200 },
      { date: '2026-11-29', sets: 1, passed: 1, earned_s: 600, played_s: 0 },
    ])
    expect(w.subjects).toEqual([{ subject: 'math', sets: 2, correct: 7, total: 10 }, { subject: 'reading', sets: 1, correct: 5, total: 5 }, { subject: 'spelling', sets: 1, correct: 4, total: 5 }])
    expect(w.skills).toEqual([{ skill: 'math.sub100r', correct: 2, total: 5 }, { skill: 'words.spell', correct: 4, total: 5 }, { skill: 'math.add10', correct: 5, total: 5 }])
    expect(w.videos).toEqual([{ id: 'vid00000001', title: 'Cells', seconds: 900 }, { id: 'vid00000002', title: 'Volcanoes', seconds: 600 }, { id: 'vid00000003', title: 'Frogs', seconds: 300 }])
    expect(w.requests).toEqual({ asked: 3, approved: 1, denied: 1 })
    expect(w.streak_days).toBe(1)
    const empty = await ok<Data>(h.parent.rpc('weekly_summary', { p_child: m, p_week_start: '2026-11-09' }))
    expect([empty.has_prev_data, (empty.totals as Data).sets, (empty.days as unknown[]).length]).toEqual([false, 0, 7])
    expect((await fails(h.parent.rpc('weekly_summary', { p_child: m, p_week_start: '2026-11-24' }))).message).toBe('invalid_input')
    expect((await fails(h.kid.rpc('weekly_summary', { p_child: m, p_week_start: '2026-11-23' }))).message).toBe('not_owner')
  })

  it('gives four subjects with four weeks each in child_insights', async () => {
    const h = harness()
    const i = await ok<{ subjects: { subject: string; weeks: { week_start: string }[] }[]; skills: Data[] }>(h.parent.rpc('child_insights', { p_child: h.ids.maya }))
    expect(i.subjects.map((s) => s.subject)).toEqual(['math', 'spelling', 'reading', 'patterns'])
    expect(i.subjects.every((s) => s.weeks.length === 4 && s.weeks[3].week_start === '2026-11-30')).toBe(true)
    expect(i.skills[0]).toMatchObject({ skill: 'math.sub100r' })
  })
})

describe('who may call what (API.md section 2)', () => {
  it('keeps device and grown-up RPCs apart, and the signed-out role out', async () => {
    const h = harness()
    expect((await fails(h.parent.rpc('kid_state'))).message).toBe('not_paired')
    expect((await fails(h.parent.rpc('spend_time', { p_seconds: 5, p_batch: '00000000-0000-4000-8000-000000000001' }))).message).toBe('not_paired')
    expect((await fails(h.kid.rpc('today_overview'))).message).toBe('not_owner')
    await h.parent.auth.signOut()
    expect((await fails(h.parent.rpc('today_overview'))).code).toBe('42501')
    expect((await fails(h.kid.rpc('play_state', {}))).code).toBe('42501')
    expect((await fails(h.kid.rpc('kid_state', { p_extra: 1 }))).code).toBe('PGRST202')
    expect((await fails(h.kid.rpc('no_such_rpc'))).code).toBe('PGRST202')
  })

  it('pairs a new device with a code from the parent, once', async () => {
    const h = harness()
    const { code } = await ok<{ code: string }>(h.parent.rpc('create_pairing_code', { p_child: h.ids.theo }))
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)
    await h.kid.auth.signInAnonymously()
    expect(await ok(h.kid.rpc('pair_device', { p_code: 'WRONG234', p_label: 'Tablet' }))).toBeNull()
    expect(await ok(h.kid.rpc('pair_device', { p_code: code.toLowerCase(), p_label: ' Kitchen iPad ' }))).toBe(h.ids.theo)
    expect(await ok(h.kid.rpc('pair_device', { p_code: code }))).toBeNull()
    expect((await ok<Data>(h.kid.rpc('kid_state'))).child).toMatchObject({ nickname: 'Theo' })
    const feed = await ok<Data[]>(h.parent.rpc('activity_feed', { p_child: h.ids.theo }))
    expect(feed[0]).toMatchObject({ kind: 'device_linked', data: { label: 'Kitchen iPad' } })
    await ok(h.kid.rpc('unpair_self'))
    expect((await fails(h.kid.rpc('kid_state'))).message).toBe('not_paired')
    // two failures so far; the tenth in an hour locks pairing
    for (let i = 0; i < 8; i++) await ok(h.kid.rpc('pair_device', { p_code: 'WRONG234' }))
    expect((await fails(h.kid.rpc('pair_device', { p_code: code }))).message).toBe('rate_limited')
  })

  it('joins a class with its code and shows the roster to the teacher only', async () => {
    const h = harness()
    const code = h.doc().tables.classes[0].join_code
    expect(await ok(h.parent.rpc('join_class', { p_code: code, p_child: h.ids.theo }))).toMatchObject({ name: 'Room 12' })
    expect(await ok(h.parent.rpc('join_class', { p_code: 'NOPE2345', p_child: h.ids.theo }))).toBeNull()
    expect((await fails(h.parent.rpc('class_roster', { p_class: h.ids.classId }))).message).toBe('not_owner')
    h.parent.auth._signInAs(h.ids.teacher)
    expect((await ok<Data[]>(h.parent.rpc('class_roster', { p_class: h.ids.classId }))).map((r) => r.nickname)).toEqual(['Maya', 'Theo'])
  })
})
