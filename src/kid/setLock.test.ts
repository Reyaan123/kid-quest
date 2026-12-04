/** One live set per child across tabs (child critique N1): the lock, probe and take-over handshake. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { claimSetLock, HEARTBEAT_MS, holdSetLock, lockKey, PROBE_MS, readLock, setOpenElsewhere, STALE_MS, takeSetOver, type ChannelLike, type LockEnv } from './setLock'
import { MemoryStorage } from './testkit'

/** An in-memory BroadcastChannel: a message reaches every other open channel, never the sender. */
class Bus {
  readonly open = new Set<FakeChannel>()
  /** Like a browser, a throwing listener is reported, not passed to the sender. */
  readonly errors: unknown[] = []
  channel(): FakeChannel {
    const c = new FakeChannel(this)
    this.open.add(c)
    return c
  }
}

class FakeChannel implements ChannelLike {
  private readonly listeners = new Set<(e: MessageEvent) => void>()
  private readonly bus: Bus
  constructor(bus: Bus) {
    this.bus = bus
  }
  postMessage(message: unknown): void {
    for (const other of this.bus.open) {
      if (other === this) continue
      // Real channels deliver asynchronously.
      queueMicrotask(() => other.deliver(message))
    }
  }
  deliver(data: unknown): void {
    for (const fn of [...this.listeners]) {
      try {
        fn({ data } as MessageEvent)
      } catch (e) {
        this.bus.errors.push(e)
      }
    }
  }
  addEventListener(_type: 'message', fn: (e: MessageEvent) => void): void {
    this.listeners.add(fn)
  }
  removeEventListener(_type: 'message', fn: (e: MessageEvent) => void): void {
    this.listeners.delete(fn)
  }
  close(): void {
    this.bus.open.delete(this)
  }
}

let clock = 1_000_000
const env = (storage: MemoryStorage, token: string, bus: Bus | null): LockEnv => ({
  storage,
  now: () => clock,
  channel: () => (bus ? bus.channel() : null),
  token,
})

beforeEach(() => {
  vi.useFakeTimers()
  clock = 1_000_000
})
afterEach(() => vi.useRealTimers())

/** Let queued microtasks and probe timers run. */
async function settle(ms = PROBE_MS * 3): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms)
}

describe('setLock', () => {
  it('sees no set elsewhere when nothing holds the lock, or this tab does', async () => {
    const storage = new MemoryStorage()
    const bus = new Bus()
    const a = env(storage, 'tab-a', bus)
    expect(await setOpenElsewhere(a, 'c1')).toBe(false)
    const held = holdSetLock(a, 'c1', () => undefined)
    expect(readLock(a, 'c1')?.owner).toBe('tab-a')
    expect(await setOpenElsewhere(a, 'c1')).toBe(false)
    held.release()
    expect(storage.getItem(lockKey('c1'))).toBeNull()
  })

  it('finds a live set in another tab because the owner answers the probe', async () => {
    const storage = new MemoryStorage()
    const bus = new Bus()
    const held = holdSetLock(env(storage, 'tab-a', bus), 'c1', () => undefined)
    const probe = setOpenElsewhere(env(storage, 'tab-b', bus), 'c1')
    await settle()
    expect(await probe).toBe(true)
    held.release()
  })

  it('treats a stale lock left by a closed tab as gone (no answer)', async () => {
    const storage = new MemoryStorage()
    const bus = new Bus()
    storage.setItem(lockKey('c1'), JSON.stringify({ owner: 'dead-tab', at: clock - STALE_MS - 1 }))
    const probe = setOpenElsewhere(env(storage, 'tab-b', bus), 'c1')
    await settle()
    expect(await probe).toBe(false)
  })

  it('counts a fresh lock whose tab cannot answer (frozen in the background) as open', async () => {
    const storage = new MemoryStorage()
    const bus = new Bus()
    storage.setItem(lockKey('c1'), JSON.stringify({ owner: 'frozen-tab', at: clock }))
    const probe = setOpenElsewhere(env(storage, 'tab-b', bus), 'c1')
    await settle()
    expect(await probe).toBe(true)
  })

  it('only answers for its own child', async () => {
    const storage = new MemoryStorage()
    const bus = new Bus()
    const held = holdSetLock(env(storage, 'tab-a', bus), 'c1', () => undefined)
    storage.setItem(lockKey('c2'), JSON.stringify({ owner: 'tab-a', at: clock - STALE_MS - 1 }))
    const probe = setOpenElsewhere(env(storage, 'tab-b', bus), 'c2')
    await settle()
    expect(await probe).toBe(false)
    held.release()
  })

  it('falls back to lock freshness without BroadcastChannel', async () => {
    const storage = new MemoryStorage()
    const a = env(storage, 'tab-a', null)
    const held = holdSetLock(a, 'c1', () => undefined)
    const b = env(storage, 'tab-b', null)
    expect(await setOpenElsewhere(b, 'c1')).toBe(true)
    clock += STALE_MS + 1
    expect(await setOpenElsewhere(b, 'c1')).toBe(false)
    held.release()
  })

  it('moves the set: the owner saves, lets go, then says released', async () => {
    const storage = new MemoryStorage()
    const bus = new Bus()
    const order: string[] = []
    holdSetLock(env(storage, 'tab-a', bus), 'c1', () => {
      order.push('owner saved')
      expect(storage.getItem(lockKey('c1'))).toBeNull()
    })
    const take = takeSetOver(env(storage, 'tab-b', bus), 'c1').then(() => order.push('taker continues'))
    await settle()
    await take
    expect(order).toEqual(['owner saved', 'taker continues'])
    // The old owner no longer answers probes.
    const probe = setOpenElsewhere(env(storage, 'tab-c', bus), 'c1', 'tab-a')
    await settle()
    expect(await probe).toBe(false)
  })

  it('still releases when the owner throws while saving', async () => {
    const storage = new MemoryStorage()
    const bus = new Bus()
    const onTaken = vi.fn(() => {
      throw new Error('save failed')
    })
    holdSetLock(env(storage, 'tab-a', bus), 'c1', onTaken)
    const take = takeSetOver(env(storage, 'tab-b', bus), 'c1')
    await settle()
    await take
    expect(onTaken).toHaveBeenCalledTimes(1)
    expect(bus.errors).toHaveLength(1)
    expect(storage.getItem(lockKey('c1'))).toBeNull()
  })

  it('keeps the lock fresh while held and stops after release', async () => {
    const storage = new MemoryStorage()
    const a = env(storage, 'tab-a', null)
    const held = holdSetLock(a, 'c1', () => undefined)
    clock += 5_000
    await vi.advanceTimersByTimeAsync(2_000)
    expect(readLock(a, 'c1')?.at).toBe(clock)
    held.release()
    held.release()
    expect(readLock(a, 'c1')).toBeNull()
  })

  it('reads a damaged lock as none', () => {
    const storage = new MemoryStorage()
    storage.setItem(lockKey('c1'), '{nope')
    expect(readLock(env(storage, 'x', null), 'c1')).toBeNull()
    storage.setItem(lockKey('c1'), JSON.stringify({ owner: 3 }))
    expect(readLock(env(storage, 'x', null), 'c1')).toBeNull()
  })

  it('lets only the last of two same-moment starts keep the set', async () => {
    const storage = new MemoryStorage()
    const bus = new Bus()
    const a = claimSetLock(env(storage, 'tab-a', bus), 'c1', () => undefined)
    const b = claimSetLock(env(storage, 'tab-b', bus), 'c1', () => undefined)
    await settle()
    const [heldA, heldB] = await Promise.all([a, b])
    expect(heldA).toBeNull()
    expect(heldB).not.toBeNull()
    expect(readLock(env(storage, 'x', null), 'c1')?.owner).toBe('tab-b')
    heldB?.release()
  })

  it('ends its set when it wakes up to find another tab took the lock', async () => {
    const storage = new MemoryStorage()
    const onTaken = vi.fn()
    holdSetLock(env(storage, 'tab-a', null), 'c1', onTaken)
    // A tab that moved the set here while tab-a was frozen.
    storage.setItem(lockKey('c1'), JSON.stringify({ owner: 'tab-b', at: clock }))
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS)
    expect(onTaken).toHaveBeenCalledTimes(1)
    expect(readLock(env(storage, 'x', null), 'c1')?.owner).toBe('tab-b')
  })

  it('survives a browser that cannot open a channel', async () => {
    const storage = new MemoryStorage()
    const broken: LockEnv = { ...env(storage, 'tab-a', null), channel: () => null }
    const held = await (async () => {
      const p = claimSetLock(broken, 'c1', () => undefined)
      await settle()
      return p
    })()
    expect(held).not.toBeNull()
    held?.release()
  })
})
