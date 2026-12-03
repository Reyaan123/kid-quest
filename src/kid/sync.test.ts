import { describe, expect, it, vi } from 'vitest'
import { CACHE_KEY, QUEUE_KEY, readCache, readOutbox, writeCache } from './cache'
import { sanitizeSnapshot } from './state'
import { MAX_SPEND_CHUNK, applyAward, createPairedStore, isRetryable, reconcileBalance } from './sync'
import { MemoryStorage, OFFLINE, award, fail, fakeRpc, kidState, ok, snap } from './testkit'

const NOW = new Date('2026-12-01T10:00:00Z')

function setup(handlers: Parameters<typeof fakeRpc>[0], storage = new MemoryStorage(), extra: Partial<Parameters<typeof createPairedStore>[0]> = {}) {
  const { rpc, calls } = fakeRpc(handlers)
  let n = 0
  const store = createPairedStore({ rpc, storage, now: () => NOW, newId: () => `id-${++n}`, childId: 'child-1', ...extra })
  return { store, calls, storage }
}

const quest = { questId: 'q-1', subject: 'math' as const, correct: 5, total: 5, lessonId: null }
const spendCalls = (calls: { name: string; args: Record<string, unknown> }[]) => calls.filter((c) => c.name === 'spend_time')

describe('reconcileBalance', () => {
  it('never exceeds the server balance and never goes negative', () => {
    expect(reconcileBalance(600, 0)).toBe(600)
    expect(reconcileBalance(600, 45)).toBe(555)
    expect(reconcileBalance(30, 100)).toBe(0)
  })
})

describe('cache', () => {
  it('writes and reads the kid state under the documented key', () => {
    const storage = new MemoryStorage()
    expect(readCache(storage)).toBeNull()
    expect(writeCache(storage, snap())).toBe(true)
    expect(storage.getItem(CACHE_KEY)).not.toBeNull()
    expect(readCache(storage)?.child.nickname).toBe('Ava')
  })

  it('ignores corrupt cache and sanitizes hostile values', () => {
    const storage = new MemoryStorage()
    storage.setItem(CACHE_KEY, '{oops')
    expect(readCache(storage)).toBeNull()
    const state = sanitizeSnapshot({
      child: { id: 'c', nickname: 'x'.repeat(99), avatar: 'dragon', balance_seconds: -5, locked: 'yes' },
      lessons: 'nope',
    })
    expect(state?.child.nickname).toHaveLength(20)
    expect(state?.child.avatar).toBe('blue')
    expect(state?.child.balance_seconds).toBe(0)
    expect(state?.child.locked).toBe(false)
    expect(state?.lessons).toEqual([])
    expect(sanitizeSnapshot({ child: {} })).toBeNull()
  })

  it('keeps teacher lessons through sanitizing', () => {
    const lesson = {
      id: 'abc-1',
      title: 'Bees',
      teacher: 'Ms. K',
      text: 'Bees make honey.',
      questions: [{ prompt: 'Bees make _____', choices: ['honey', 'milk'], answer: 'honey' }],
    }
    expect(sanitizeSnapshot({ ...kidState(), lessons: [lesson] })?.lessons).toHaveLength(1)
  })
})

describe('isRetryable', () => {
  it('treats only coded business errors as permanent', () => {
    for (const code of ['invalid_input', 'rate_limited', 'not_paired', 'too_fast', 'invalid_code']) {
      expect(isRetryable(`Something went wrong: ${code}`)).toBe(false)
      expect(isRetryable('whatever', code)).toBe(false)
    }
    expect(isRetryable('Take your time \u2014 that was too fast to count.')).toBe(false)
  })

  it('retries everything else, including Safari and server errors', () => {
    const texts = ['TypeError: Load failed', 'Something went wrong: Load failed', 'Internal Server Error 502', 'Something went wrong: JWT expired', OFFLINE, 'timed out', '']
    for (const text of texts) expect(isRetryable(text)).toBe(true)
  })

  it('keeps a quest queued when the failure is Safari "Load failed"', async () => {
    const { store } = setup({ kid_state: () => ok(kidState()), award_quest: () => fail('Something went wrong: TypeError: Load failed') })
    await store.refresh()
    const outcome = await store.completeQuest(quest)
    expect(outcome.queued).toBe(true)
    expect(store.model().pendingQuests).toBe(1)
  })
})

describe('refresh', () => {
  it('pulls kid_state, caches it and notifies', async () => {
    const { store, storage } = setup({ kid_state: () => ok(kidState({ stars: 9 })) })
    const changed = vi.fn()
    store.onChange(changed)
    expect(store.hasData()).toBe(false)
    await store.refresh()
    expect(store.hasData()).toBe(true)
    expect(store.model().stars).toBe(9)
    expect(store.model().name).toBe('Ava')
    expect(store.model().avatar).toBe('purple')
    expect(readCache(storage)?.child.stars).toBe(9)
    expect(store.status().online).toBe(true)
    expect(changed).toHaveBeenCalled()
  })

  it('keeps rendering from the cache when offline', async () => {
    const storage = new MemoryStorage()
    writeCache(storage, snap({ balance_seconds: 300 }))
    const { store } = setup({ kid_state: () => fail(OFFLINE) }, storage)
    await store.refresh()
    expect(store.model().balanceSeconds).toBe(300)
    expect(store.status().online).toBe(false)
  })

  it('shows locked state from the server', async () => {
    const { store } = setup({ kid_state: () => ok(kidState({ locked: true })) })
    await store.refresh()
    expect(store.model().locked).toBe(true)
  })
})

describe('quests', () => {
  it('uses the server award and balance when online', async () => {
    const { store, calls } = setup({
      kid_state: () => ok(kidState()),
      award_quest: () => ok(award({ balance_seconds: 1200 })),
    })
    await store.refresh()
    const outcome = await store.completeQuest({ ...quest, lessonId: 'lesson-1' })
    expect(outcome).toMatchObject({ passed: true, stars: 3, secondsAwarded: 600, queued: false })
    expect(calls.find((c) => c.name === 'award_quest')?.args).toEqual({ p_quest: 'q-1', p_correct: 5 })
    expect(store.model().balanceSeconds).toBe(1200)
    expect(store.model().stars).toBe(7)
    expect(store.model().questsDone).toBe(3)
    expect(store.model().earnedTodaySeconds).toBe(600)
  })

  it('queues results offline without granting time', async () => {
    const { store, storage } = setup({ kid_state: () => ok(kidState()), award_quest: () => fail(OFFLINE) })
    await store.refresh()
    const outcome = await store.completeQuest(quest)
    expect(outcome).toMatchObject({ passed: true, stars: 3, secondsAwarded: 0, queued: true })
    expect(store.model().balanceSeconds).toBe(600)
    expect(store.model().pendingQuests).toBe(1)
    expect(readOutbox(storage).quests).toHaveLength(1)
  })

  it('replays the queue in order when the connection returns', async () => {
    let offline = true
    const { store, calls } = setup({
      kid_state: () => ok(kidState()),
      award_quest: () => (offline ? fail(OFFLINE) : ok(award())),
    })
    await store.refresh()
    await store.completeQuest({ ...quest, questId: 'q-a', subject: 'math' })
    await store.completeQuest({ ...quest, questId: 'q-b', subject: 'spelling' })
    expect(store.model().pendingQuests).toBe(2)
    offline = false
    calls.length = 0
    await store.refresh()
    expect(store.model().pendingQuests).toBe(0)
    expect(calls.filter((c) => c.name === 'award_quest').map((c) => c.args.p_quest)).toEqual(['q-a', 'q-b'])
  })

  it('survives a reload with the queue intact', async () => {
    const storage = new MemoryStorage()
    const first = setup({ kid_state: () => ok(kidState()), award_quest: () => fail(OFFLINE) }, storage)
    await first.store.refresh()
    await first.store.completeQuest(quest)
    const second = setup({ award_quest: () => ok(award()), kid_state: () => ok(kidState()) }, storage)
    expect(second.store.model().pendingQuests).toBe(1)
    await second.store.refresh()
    expect(second.store.model().pendingQuests).toBe(0)
  })

  it('drops results the server rejects instead of retrying forever', async () => {
    const { store } = setup({
      kid_state: () => ok(kidState()),
      award_quest: () => fail('Something went wrong: invalid_input', 'invalid_input'),
    })
    await store.refresh()
    const outcome = await store.completeQuest(quest)
    expect(outcome).toMatchObject({ rejected: true, queued: false, secondsAwarded: 0 })
    expect(store.model().pendingQuests).toBe(0)
  })

  it('starts a new daily total on a new day', () => {
    const next = applyAward(snap({ earned_date: '2026-11-30', earned_seconds: 900 }), award({ seconds_awarded: 300 }), NOW)
    expect(next.child.earned_date).toBe('2026-12-01')
    expect(next.child.earned_seconds).toBe(300)
  })
})

describe('spending', () => {
  it('subtracts locally at once and batches to the server', async () => {
    const { store, calls } = setup({
      kid_state: () => ok(kidState({ balance_seconds: 100 })),
      spend_time: (a) => ok(100 - Number(a.p_seconds)),
    })
    await store.refresh()
    store.spend(1)
    store.spend(1)
    store.spend(1)
    expect(store.model().balanceSeconds).toBe(97)
    expect(spendCalls(calls)).toHaveLength(0)
    await store.flush()
    expect(spendCalls(calls).map((c) => c.args.p_seconds)).toEqual([3])
    expect(store.model().balanceSeconds).toBe(97)
    expect(store.status().pendingSpend).toBe(0)
  })

  it('keeps unsent seconds when offline and reconciles after a pull', async () => {
    let offline = false
    const { store } = setup({
      kid_state: () => ok(kidState({ balance_seconds: 100 })),
      spend_time: () => (offline ? fail(OFFLINE) : ok(55)),
    })
    await store.refresh()
    offline = true
    store.spend(40)
    await store.flush()
    expect(store.status().pendingSpend).toBe(40)
    await store.refresh()
    expect(store.model().balanceSeconds).toBe(60)
    offline = false
    await store.flush()
    expect(store.status().pendingSpend).toBe(0)
  })

  it('cannot spend more than the server balance', async () => {
    const { store } = setup({ kid_state: () => ok(kidState({ balance_seconds: 5 })) })
    await store.refresh()
    store.spend(500)
    expect(store.model().balanceSeconds).toBe(0)
    expect(store.status().pendingSpend).toBe(5)
  })

  it('sends large amounts in server-sized chunks', async () => {
    const { store, calls } = setup({
      kid_state: () => ok(kidState({ balance_seconds: 1000 })),
      spend_time: () => ok(0),
    })
    await store.refresh()
    store.spend(300)
    await store.flush()
    expect(spendCalls(calls).map((c) => c.args.p_seconds)).toEqual([MAX_SPEND_CHUNK, MAX_SPEND_CHUNK, 60])
  })

  it('persists unsent spending so a reload cannot hand out free time', async () => {
    const storage = new MemoryStorage()
    const a = setup({ kid_state: () => ok(kidState({ balance_seconds: 100 })), spend_time: () => fail(OFFLINE) }, storage)
    await a.store.refresh()
    a.store.spend(30)
    expect(readOutbox(storage).pending).toEqual([{ kind: null, ref: null, seconds: 30, endedAt: NOW.toISOString() }])
    const b = setup({}, storage)
    expect(b.store.model().balanceSeconds).toBe(70)
  })
})

describe('contract: tokens, batches and pairing', () => {
  it('startQuest returns the server token and question count', async () => {
    const { store, calls } = setup({ kid_state: () => ok(kidState()), start_quest: () => ok({ quest_id: 'tok-9', total: 4 }) })
    await store.refresh()
    const start = await store.startQuest('math', null)
    expect(start).toEqual({ questId: 'tok-9', total: 4, notice: null })
    expect(calls.find((c) => c.name === 'start_quest')?.args).toEqual({ p_subject: 'math', p_lesson: null })
  })

  it('offline start means stars only, a notice, and nothing queued', async () => {
    const { store } = setup({ kid_state: () => ok(kidState()), start_quest: () => fail(OFFLINE) })
    await store.refresh()
    const start = await store.startQuest('math', null)
    expect(start.questId).toBeNull()
    expect(start.notice).toMatch(/offline/)
    const outcome = await store.completeQuest({ ...quest, questId: start.questId })
    expect(outcome).toMatchObject({ unrewarded: true, queued: false, secondsAwarded: 0, passed: true })
    expect(store.model().pendingQuests).toBe(0)
  })

  it('persists a finished quest before any network call and clears it once awarded', async () => {
    const storage = new MemoryStorage()
    let seen = 0
    const { store } = setup(
      {
        kid_state: () => ok(kidState()),
        award_quest: () => {
          seen = readOutbox(storage).quests.length
          return ok(award())
        },
      },
      storage,
    )
    await store.refresh()
    await store.completeQuest(quest)
    expect(seen).toBe(1)
    expect(readOutbox(storage).quests).toHaveLength(0)
  })

  it('does not queue the same token twice', async () => {
    const { store } = setup({ kid_state: () => ok(kidState()), award_quest: () => fail(OFFLINE) })
    await store.refresh()
    await store.completeQuest(quest)
    await store.completeQuest(quest)
    expect(store.model().pendingQuests).toBe(1)
  })

  it('reports too_fast as a permanent refusal', async () => {
    const { store } = setup({ kid_state: () => ok(kidState()), award_quest: () => fail('Take your time', 'too_fast') })
    await store.refresh()
    const outcome = await store.completeQuest(quest)
    expect(outcome).toMatchObject({ rejected: true, tooFast: true, queued: false })
  })

  it('settles as queued when the network queue is busy, without losing the quest', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const slowRpc = (async (name: string) => {
      await gate
      return name === 'kid_state' ? ok(kidState()) : ok(award())
    }) as never
    const { store, storage } = setup({}, new MemoryStorage(), { queueWaitMs: 20, rpc: slowRpc })
    void store.refresh()
    const outcome = await store.completeQuest(quest)
    expect(outcome.queued).toBe(true)
    expect(readOutbox(storage).quests).toHaveLength(1)
    release()
  })

  it('reuses the same batch id when a spend chunk is retried', async () => {
    let offline = true
    const { store, calls } = setup({
      kid_state: () => ok(kidState({ balance_seconds: 100 })),
      spend_time: () => (offline ? fail(OFFLINE) : ok(80)),
    })
    await store.refresh()
    store.spend(20)
    await store.flush()
    offline = false
    await store.flush()
    const batches = spendCalls(calls).map((c) => c.args.p_batch)
    expect(batches).toHaveLength(2)
    expect(batches[0]).toBe(batches[1])
    expect(store.status().pendingSpend).toBe(0)
    expect(store.model().balanceSeconds).toBe(80)
  })

  it('tells the app once when the server says the device is not paired (twice in a row)', async () => {
    const onUnpaired = vi.fn()
    const { store } = setup({ kid_state: () => fail('This device is not linked.', 'not_paired') }, new MemoryStorage(), { onUnpaired, confirmUnpairedMs: 0 })
    await store.refresh()
    await store.refresh()
    await vi.waitFor(() => expect(onUnpaired).toHaveBeenCalledTimes(1))
    await store.refresh()
    await new Promise((r) => setTimeout(r, 10))
    expect(onUnpaired).toHaveBeenCalledTimes(1)
  })

  it('ignores a cache and outbox that belong to another child', () => {
    const storage = new MemoryStorage()
    writeCache(storage, snap({ id: 'someone-else', stars: 99 }))
    const stale = { quests: [{ id: 'q', subject: 'math', correct: 1, total: 5, lesson: null }], pendingSpend: 50, inflight: null, childId: 'someone-else' }
    storage.setItem(QUEUE_KEY, JSON.stringify(stale))
    const { store } = setup({}, storage)
    expect(store.hasData()).toBe(false)
    expect(store.model().pendingQuests).toBe(0)
    expect(store.status().pendingSpend).toBe(0)
  })

  it('does nothing after stop(): no cache writes, no outbox writes', async () => {
    const storage = new MemoryStorage()
    const { store } = setup({ kid_state: () => ok(kidState({ balance_seconds: 100 })) }, storage)
    await store.refresh()
    store.stop()
    storage.data.clear()
    store.spend(10)
    await store.refresh()
    expect(storage.data.size).toBe(0)
  })

  it('joins concurrent refreshes into one network round', async () => {
    const { store, calls } = setup({ kid_state: () => ok(kidState()) })
    await Promise.all([store.refresh(), store.refresh(), store.pull()])
    expect(calls.filter((c) => c.name === 'kid_state')).toHaveLength(1)
  })

  it('flags a realtime row only when it differs from our own writes', async () => {
    const { store } = setup({ kid_state: () => ok(kidState({ balance_seconds: 100 })) })
    await store.refresh()
    expect(store.isRemoteChange({ ...kidState({ balance_seconds: 100 }).child })).toBe(false)
    expect(store.isRemoteChange({ ...kidState({ balance_seconds: 700 }).child })).toBe(true)
    expect(store.isRemoteChange({ ...kidState({ locked: true }).child })).toBe(true)
  })
})

describe('lost session and throttling (round-1 engineering 2, rate limits)', () => {
  it('keeps a finished set queued and calls onAuthLost once when the session is refused', async () => {
    const onAuthLost = vi.fn()
    const { store } = setup(
      { kid_state: () => ok(kidState()), award_quest: () => fail('Something went wrong: permission denied for function award_quest') },
      new MemoryStorage(),
      { onAuthLost, queueWaitMs: 50 },
    )
    await store.refresh()
    const outcome = await store.completeQuest(quest)
    expect(outcome.rejected).toBe(false)
    expect(store.model().pendingQuests).toBe(1)
    expect(store.status().online).not.toBe(false)
    expect(store.status().authLost).toBe(true)
    expect(onAuthLost).toHaveBeenCalledTimes(1)
  })

  it('keeps a throttled spend batch and retries it with the same id', async () => {
    let throttled = true
    const { store, calls } = setup({
      kid_state: () => ok(kidState({ balance_seconds: 600 })),
      spend_time: () => (throttled ? fail('rate_limited', 'rate_limited') : ok(540)),
    })
    await store.refresh()
    store.spend(60)
    await store.flush()
    throttled = false
    await store.flush()
    const batches = spendCalls(calls).map((c) => c.args.p_batch)
    expect(batches).toHaveLength(2)
    expect(batches[0]).toBe(batches[1])
    expect(store.status().pendingSpend).toBe(0)
  })
})
