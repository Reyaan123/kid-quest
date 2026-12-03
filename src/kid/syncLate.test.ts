/** BACKEND-TODO items 3, 5 and 9 on the device: p_at on spend batches, the play cap, notes, "unlinked" only when sure. */
import { describe, expect, it, vi } from 'vitest'
import { addSpend, readOutbox, takeSpend, writeCache } from './cache'
import { sanitizeRequest } from './state'
import { createPairedStore, type SyncDeps } from './sync'
import { MemoryStorage, fail, fakeRpc, kidState, ok, snap } from './testkit'

const T0 = Date.parse('2026-12-03T10:00:00Z')
const USER = '0b8e7c1a-2f3d-4e5f-8a9b-0c1d2e3f4a5b'
const OTHER = '9f8e7d6c-5b4a-4321-8fed-cba987654321'

function setup(handlers: Parameters<typeof fakeRpc>[0], extra: Partial<SyncDeps> = {}, storage = new MemoryStorage()) {
  const { rpc, calls } = fakeRpc(handlers)
  const clock = { now: T0 }
  let n = 0
  const store = createPairedStore({ rpc, storage, now: () => new Date(clock.now), newId: () => `b-${++n}`, childId: 'child-1', confirmUnpairedMs: 0, ...extra })
  return { store, calls, clock, storage }
}

const spends = (calls: { name: string; args: Record<string, unknown> }[]) => calls.filter((c) => c.name === 'spend_time').map((c) => c.args)
const iso = (ms: number) => new Date(ms).toISOString()

describe('spend batches carry p_at (API 14.3)', () => {
  it('sends the server-clock moment the last second was played, when the server has late_play', async () => {
    // The device clock is 30 s behind the server.
    const { store, calls, clock } = setup({
      kid_state: () => ok(kidState({ balance_seconds: 600 }, { features: ['late_play'], server_now: iso(T0 + 30_000) })),
      spend_time: () => ok(590),
    })
    await store.refresh()
    store.spend(5, 'game', 'pairs')
    clock.now += 1000
    store.spend(5, 'game', 'pairs')
    await store.flush()
    expect(spends(calls)).toEqual([{ p_seconds: 10, p_batch: 'b-1', p_kind: 'game', p_ref: 'pairs', p_at: iso(T0 + 1000 + 30_000) }])
  })

  it('leaves p_at out for an older server (no late_play feature), which would refuse the parameter', async () => {
    const { store, calls } = setup({ kid_state: () => ok(kidState({ balance_seconds: 600 })), spend_time: () => ok(590) })
    await store.refresh()
    store.spend(10)
    await store.flush()
    expect(spends(calls)).toEqual([{ p_seconds: 10, p_batch: 'b-1' }])
  })

  it('never merges play from before and after a gap (a block, a pause) into one batch', async () => {
    const { store, calls, clock } = setup({
      kid_state: () => ok(kidState({ balance_seconds: 600 }, { features: ['late_play'], server_now: iso(T0) })),
      spend_time: () => ok(580),
    })
    await store.refresh()
    store.spend(4, 'game', 'pairs')
    clock.now += 60_000
    store.spend(6, 'game', 'pairs')
    await store.flush()
    expect(spends(calls).map((a) => [a.p_seconds, a.p_at])).toEqual([
      [4, iso(T0)],
      [6, iso(T0 + 60_000)],
    ])
  })

  it('keeps p_at for a batch retried after a failure (same id, same moment)', async () => {
    let offline = true
    const { store, calls, clock } = setup({
      kid_state: () => ok(kidState({ balance_seconds: 600 }, { features: ['late_play'], server_now: iso(T0) })),
      spend_time: () => (offline ? fail('Load failed') : ok(590)),
    })
    await store.refresh()
    store.spend(10)
    await store.flush()
    clock.now += 120_000
    offline = false
    await store.flush()
    const [a, b] = spends(calls)
    expect(a).toEqual(b)
    expect(b?.p_at).toBe(iso(T0))
  })

  it('splits a long segment into chunks that each end when their own seconds did', () => {
    const at = iso(T0 + 300_000)
    const { taken, rest } = takeSpend(addSpend([], 300, 'video', 'abc', at), 120)
    expect(taken).toEqual({ kind: 'video', ref: 'abc', seconds: 120, endedAt: iso(T0 + 120_000) })
    expect(rest).toEqual([{ kind: 'video', ref: 'abc', seconds: 180, endedAt: at }])
  })

  it('reads p_at back from a stored outbox and ignores junk', () => {
    const storage = new MemoryStorage()
    storage.setItem('kidquest.kid.queue.v1', JSON.stringify({ quests: [], pending: [{ seconds: 5, endedAt: 'soon' }, { seconds: 6, endedAt: iso(T0) }], inflight: { batch: 'x', seconds: 3, endedAt: iso(T0) } }))
    const o = readOutbox(storage)
    expect(o.pending.map((s) => s.endedAt)).toEqual([null, iso(T0)])
    expect(o.inflight?.endedAt).toBe(iso(T0))
  })
})

describe('the daily play cap on the device', () => {
  const capped = (over: Record<string, unknown> = {}) => kidState({ balance_seconds: 3600, settings: { dailyPlayMaxMinutes: 15 } }, { server_now: iso(T0), features: ['late_play', 'play_cap'], play_state: { can_play: true, can_practice: true, block: 'ok', until: null }, ...over })

  it('shows play_cap from kid_state', async () => {
    const { store } = setup({ kid_state: () => ok(capped({ play_state: { can_play: false, can_practice: true, block: 'play_cap', until: '2026-12-04T00:00:00Z' } })) })
    await store.refresh()
    expect(store.model().playState).toMatchObject({ canPlay: false, canPractice: true, block: 'play_cap' })
  })

  it('stops play the second this device has played up to the cap, before the next pull', async () => {
    const { store } = setup({ kid_state: () => ok(capped()) })
    await store.refresh()
    store.spend(15 * 60 - 1)
    expect(store.model().playState.block).toBe('ok')
    store.spend(1)
    expect(store.model().playState.block).toBe('play_cap')
  })

  it('does not count without a cap (no cache write per second)', async () => {
    const { store } = setup({ kid_state: () => ok(kidState({ balance_seconds: 3600 })) })
    await store.refresh()
    store.spend(30)
    expect(store.model().playState.block).toBe('ok')
  })

  it("trusts the server when it still allows play after every second was reported", async () => {
    const { store } = setup({ kid_state: () => ok(capped()), spend_time: () => ok(2700) })
    await store.refresh()
    store.spend(15 * 60)
    expect(store.model().playState.block).toBe('play_cap')
    await store.refresh()
    expect(store.model().playState.block).toBe('ok')
  })

  it('keeps the count through a pull during a pause; only an open (ok) pull settles it', async () => {
    let paused = false
    const { store } = setup({
      kid_state: () => ok(paused ? capped({ play_state: { can_play: false, can_practice: true, block: 'paused', until: null } }) : capped()),
      spend_time: () => ok(2700),
    })
    await store.refresh()
    store.spend(15 * 60)
    paused = true
    await store.refresh()
    paused = false
    await store.pull()
    expect(store.model().playState.block).toBe('ok')
  })

  it('a pause, then the end of the pause, without a fresh ok pull keeps play capped', async () => {
    const { store } = setup({ kid_state: () => ok(capped({ play_state: { can_play: false, can_practice: true, block: 'paused', until: null } })), spend_time: () => ok(2700) })
    await store.refresh()
    store.spend(15 * 60)
    await store.refresh()
    expect(store.model().playState.block).toBe('play_cap')
  })

  it('keeps the count while seconds are still unsent (the server has not seen them yet)', async () => {
    const { store } = setup({ kid_state: () => ok(capped()), spend_time: () => fail('Load failed') })
    await store.refresh()
    store.spend(15 * 60)
    await store.refresh()
    expect(store.model().playState.block).toBe('play_cap')
  })

  it('a play_cap without an until still closes play', async () => {
    const { store } = setup({ kid_state: () => ok(capped({ play_state: { block: 'play_cap', until: null } })) })
    await store.refresh()
    expect(store.model().playState.canPlay).toBe(false)
  })

  it('pulls when the grown-up changes the cap or holidays (realtime row)', async () => {
    const { store } = setup({ kid_state: () => ok(capped()) })
    await store.refresh()
    const row = capped().child
    expect(store.isRemoteChange(row)).toBe(false)
    expect(store.isRemoteChange({ ...row, settings: { dailyPlayMaxMinutes: 60 } })).toBe(true)
    expect(store.isRemoteChange({ ...row, schedule: { overrides: [{ from: '2026-12-24', to: '2026-12-24', type: 'free' }] } })).toBe(true)
  })
})

describe('request notes (API 14.5)', () => {
  const req = { id: 'r1', minutes: 10, reason: 'finish_game', status: 'denied', granted_minutes: null, created_at: iso(T0), expires_at: iso(T0 + 600_000), decided_at: iso(T0 + 60_000) }

  it('reads a known note, ignores anything else, and round-trips through the cache', () => {
    expect(sanitizeRequest({ ...req, note: 'do_a_set' })?.note).toBe('do_a_set')
    expect(sanitizeRequest({ ...req, note: 'go_outside' })?.note).toBeNull()
    expect(sanitizeRequest(req)?.note).toBeNull()
    const storage = new MemoryStorage()
    writeCache(storage, snap({}, { last_request: { ...req, note: 'homework' } }))
    const { store } = setup({}, {}, storage)
    expect(store.model().lastRequest?.note).toBe('homework')
  })
})

describe('"This device was unlinked" only when sure (BACKEND-TODO item 9)', () => {
  const notPaired = () => fail('This device is not linked.', 'not_paired')

  it('re-asks once: a stray not_paired followed by a good kid_state is harmless', async () => {
    const onUnpaired = vi.fn()
    let n = 0
    const { store, calls } = setup({ kid_state: () => (++n === 1 ? notPaired() : ok(kidState())) }, { onUnpaired, sessionUserId: async () => USER, pairedUserId: USER })
    await store.refresh()
    await vi.waitFor(() => expect(calls.filter((c) => c.name === 'kid_state')).toHaveLength(2))
    await new Promise((r) => setTimeout(r, 10))
    expect(onUnpaired).not.toHaveBeenCalled()
  })

  it('two not_paired in a row with the paired session: unlinked, once', async () => {
    const onUnpaired = vi.fn()
    const { store } = setup({ kid_state: notPaired }, { onUnpaired, sessionUserId: async () => USER, pairedUserId: USER })
    await store.refresh()
    await vi.waitFor(() => expect(onUnpaired).toHaveBeenCalledTimes(1))
    await store.refresh()
    await new Promise((r) => setTimeout(r, 10))
    expect(onUnpaired).toHaveBeenCalledTimes(1)
  })

  it('a session of another user means link again, never "unlinked"', async () => {
    const onUnpaired = vi.fn()
    const onSessionMismatch = vi.fn()
    const { store, calls } = setup({ kid_state: notPaired }, { onUnpaired, onSessionMismatch, sessionUserId: async () => OTHER, pairedUserId: USER })
    await store.refresh()
    await vi.waitFor(() => expect(onSessionMismatch).toHaveBeenCalledTimes(1))
    expect(onUnpaired).not.toHaveBeenCalled()
    expect(calls.filter((c) => c.name === 'kid_state')).toHaveLength(1)
  })

  it('no session at all is a lost session (recover or relink), never "unlinked"', async () => {
    const onUnpaired = vi.fn()
    const onAuthLost = vi.fn()
    const { store } = setup({ kid_state: notPaired }, { onUnpaired, onAuthLost, sessionUserId: async () => null, pairedUserId: USER })
    await store.refresh()
    await vi.waitFor(() => expect(onAuthLost).toHaveBeenCalledTimes(1))
    expect(onUnpaired).not.toHaveBeenCalled()
    expect(store.status().authLost).toBe(true)
  })

  it('the `auth` code (no session on the server) is a lost session, never "unlinked"', async () => {
    const onUnpaired = vi.fn()
    const onAuthLost = vi.fn()
    const { store } = setup({ kid_state: () => fail('Your session ended. Reconnecting…', 'auth') }, { onUnpaired, onAuthLost })
    await store.refresh()
    expect(onAuthLost).toHaveBeenCalledTimes(1)
    expect(onUnpaired).not.toHaveBeenCalled()
    expect(store.status().online).toBe(true)
  })

  it('a pairing without a stored user id still needs a second not_paired', async () => {
    const onUnpaired = vi.fn()
    let n = 0
    const { store } = setup({ kid_state: () => (++n === 1 ? notPaired() : ok(kidState())) }, { onUnpaired, sessionUserId: async () => USER, pairedUserId: null })
    await store.refresh()
    await new Promise((r) => setTimeout(r, 20))
    expect(onUnpaired).not.toHaveBeenCalled()
  })

  it('reports a good pull so the runtime can remember the paired user', async () => {
    const onSynced = vi.fn()
    const { store } = setup({ kid_state: () => ok(kidState()) }, { onSynced })
    await store.refresh()
    expect(onSynced).toHaveBeenCalledTimes(1)
  })

  it('does nothing after stop()', async () => {
    const onUnpaired = vi.fn()
    const { store } = setup({ kid_state: notPaired }, { onUnpaired, confirmUnpairedMs: 5 })
    await store.refresh()
    store.stop()
    await new Promise((r) => setTimeout(r, 20))
    expect(onUnpaired).not.toHaveBeenCalled()
  })
})
