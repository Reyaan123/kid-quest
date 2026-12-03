import { describe, expect, it } from 'vitest'
import { cleanDetail, readOutbox } from './cache'
import { createPairedStore } from './sync'
import { MemoryStorage, OFFLINE, award, fail, fakeRpc, kidState, ok } from './testkit'

const NOW = new Date('2026-12-03T00:00:00Z') // Wed 16:00 in Los Angeles, Thu 00:00 UTC

function setup(handlers: Parameters<typeof fakeRpc>[0], storage = new MemoryStorage()) {
  const { rpc, calls } = fakeRpc(handlers)
  let n = 0
  const store = createPairedStore({ rpc, storage, now: () => NOW, newId: () => `id-${++n}`, childId: 'child-1' })
  return { store, calls, storage }
}

const detail = [
  { s: 'math.add10', ok: true, q: '2 + 3 = ?', a: '5', c: '5' },
  { s: 'math.add10', ok: false, q: 'Is 4 < 5?', a: '<b>', c: '6' },
]
const quest = { questId: 'q-1', subject: 'math' as const, correct: 1, total: 2, lessonId: null, detail }
const SCHEDULE = {
  v: 1,
  enabled: true,
  schoolDays: [1, 2, 3, 4, 5],
  school: { playFrom: '15:00', playUntil: '19:30', bedtime: '20:00' },
  free: { playFrom: '08:00', playUntil: '19:30', bedtime: '20:30' },
  wake: '07:00',
}

describe('award detail (API 4.3)', () => {
  it('sends the per-question detail, stripped of angle brackets', async () => {
    const { store, calls } = setup({ kid_state: () => ok(kidState()), award_quest: () => ok(award()) })
    await store.refresh()
    await store.completeQuest({ ...quest, detail: cleanDetail(detail) })
    const args = calls.find((c) => c.name === 'award_quest')?.args
    expect(args?.p_detail).toHaveLength(2)
    expect(JSON.stringify(args?.p_detail)).not.toMatch(/[<>]/)
  })

  it('retries once without detail when the server refuses it, so minutes still arrive', async () => {
    const { store, calls } = setup({
      kid_state: () => ok(kidState()),
      award_quest: (a) => (a.p_detail ? fail('Something went wrong: invalid_input', 'invalid_input') : ok(award({ balance_seconds: 1500 }))),
    })
    await store.refresh()
    const outcome = await store.completeQuest(quest)
    expect(outcome).toMatchObject({ passed: true, queued: false, rejected: false })
    expect(calls.filter((c) => c.name === 'award_quest')).toHaveLength(2)
    expect(store.model().balanceSeconds).toBe(1500)
  })
})

describe('spend batches carry kind and ref (API 4.4)', () => {
  it('keeps segments per video and sends them separately', async () => {
    const { store, calls, storage } = setup({ kid_state: () => ok(kidState({ balance_seconds: 600 })), spend_time: () => ok(500) })
    await store.refresh()
    store.spend(20, 'video', 'abcdefghijk')
    store.spend(10, 'video', 'abcdefghijk')
    store.spend(5, 'game', 'pairs')
    expect(readOutbox(storage).pending).toHaveLength(2)
    await store.flush()
    const sent = calls.filter((c) => c.name === 'spend_time').map((c) => [c.args.p_seconds, c.args.p_kind, c.args.p_ref])
    expect(sent).toEqual([
      [30, 'video', 'abcdefghijk'],
      [5, 'game', 'pairs'],
    ])
  })

  it('reads an old untagged outbox', () => {
    const storage = new MemoryStorage()
    storage.setItem('kidquest.kid.queue.v1', JSON.stringify({ quests: [], pendingSpend: 12, inflight: null, childId: 'child-1' }))
    expect(readOutbox(storage).pending).toEqual([{ kind: null, ref: null, seconds: 12, endedAt: null }])
  })
})

describe('family time zone and schedule', () => {
  it('computes the day and play state in the family zone', async () => {
    const { store } = setup({
      kid_state: () =>
        ok(kidState({ earned_date: '2026-12-02', earned_seconds: 1200, schedule: SCHEDULE }, { family: { timezone: 'America/Los_Angeles', parent_name: 'Alex' } })),
    })
    await store.refresh()
    const model = store.model()
    expect(model.earnedTodaySeconds).toBe(1200) // still Wednesday in LA although UTC says Thursday
    expect(model.playState.block).toBe('ok')
    expect(model.parentName).toBe('Alex')
  })

  it('a pause from the server blocks play until it ends', async () => {
    const { store } = setup({ kid_state: () => ok(kidState({ locked: true, locked_until: '2026-12-03T01:00:00Z' })) })
    await store.refresh()
    expect(store.model().playState).toMatchObject({ block: 'paused', canPlay: false, canPractice: true })
  })

  it('startQuest reports bedtime and switched-off subjects', async () => {
    const { store } = setup({
      kid_state: () => ok(kidState()),
      start_quest: (a) => fail(`Something went wrong: ${a.p_subject === 'math' ? 'bedtime' : 'subject_off'}`),
    })
    await store.refresh()
    expect((await store.startQuest('math', null)).blocked).toBe('bedtime')
    expect((await store.startQuest('reading', null)).blocked).toBe('subject_off')
  })

  it('a passed set marks today in the streak row', async () => {
    const { store } = setup({ kid_state: () => ok(kidState()), award_quest: () => ok({ ...award(), streak_days: 1, earned_today_seconds: 600 }) })
    await store.refresh()
    await store.completeQuest({ ...quest, correct: 2, detail: undefined })
    expect(store.model().streakDays).toBe(1)
    expect(store.model().streakWeek[3]).toBe('done') // 2026-12-03 is a Thursday (UTC family)
  })
})

describe('time requests (API 4.5, 4.6)', () => {
  const pending = {
    id: 'r-1',
    child_id: 'child-1',
    minutes: 10,
    reason: 'finish_video',
    status: 'pending',
    granted_minutes: null,
    created_at: '2026-12-02T23:58:00Z',
    expires_at: '2026-12-03T00:08:00Z',
    decided_at: null,
  }

  it('sends a request and holds it as pending', async () => {
    const { store, calls } = setup({ kid_state: () => ok(kidState()), request_time: () => ok(pending) })
    await store.refresh()
    const res = await store.requestTime(10, 'finish_video')
    expect(res.ok).toBe(true)
    expect(calls.find((c) => c.name === 'request_time')?.args).toEqual({ p_minutes: 10, p_reason: 'finish_video' })
    expect(store.model().pendingRequest?.id).toBe('r-1')
    expect(store.model().requestsToday).toBe(1)
  })

  it('maps limit and offline errors', async () => {
    let mode = 'limit'
    const { store } = setup({
      kid_state: () => ok(kidState()),
      request_time: () => (mode === 'limit' ? fail('Something went wrong: daily_limit') : fail(OFFLINE)),
    })
    await store.refresh()
    expect(await store.requestTime(5, 'weekend')).toMatchObject({ ok: false, code: 'daily_limit' })
    mode = 'offline'
    expect(await store.requestTime(5, 'weekend')).toMatchObject({ ok: false, code: 'offline' })
  })

  it('treats a stale pending request as expired by the server clock', async () => {
    const stale = { ...pending, expires_at: '2026-12-02T23:59:00Z' }
    const { store } = setup({ kid_state: () => ok(kidState({}, { pending_request: stale, last_request: stale })) })
    await store.refresh()
    expect(store.model().pendingRequest).toBeNull()
    expect(store.model().lastRequest?.status).toBe('expired')
  })

  it('cancelling clears the pending request', async () => {
    const { store } = setup({ kid_state: () => ok(kidState({}, { pending_request: pending })), cancel_request: () => ok(null) })
    await store.refresh()
    expect(await store.cancelRequest('r-1')).toBe(true)
    expect(store.model().pendingRequest).toBeNull()
    expect(store.model().lastRequest?.status).toBe('cancelled')
  })
})
