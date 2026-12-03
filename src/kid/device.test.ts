import { describe, expect, it } from 'vitest'
import { DEVICE_KEY, deviceLabel, loadDevice, normalizeCode, pairDevice, resolveStartMode, saveDevice, type DeviceConfig } from './device'
import { MemoryStorage, fail, fakeRpc, ok } from './testkit'

const PAIRED: DeviceConfig = { mode: 'paired', childId: 'c1', pinHash: null, avatar: 'teal', seenIntro: false, userId: null }
const USER = '0b8e7c1a-2f3d-4e5f-8a9b-0c1d2e3f4a5b'

describe('resolveStartMode', () => {
  it('has nothing to start without a backend client', () => {
    expect(resolveStartMode(false, null)).toBe('unavailable')
    expect(resolveStartMode(false, PAIRED)).toBe('unavailable')
  })

  it('asks to link a never-set-up device when configured', () => {
    expect(resolveStartMode(true, null)).toBe('link')
  })

  it('only stays paired; a standalone device is sent to link when a backend exists', () => {
    expect(resolveStartMode(true, PAIRED)).toBe('paired')
    expect(resolveStartMode(true, { ...PAIRED, mode: 'standalone', childId: null })).toBe('link')
  })
})

describe('device config storage', () => {
  it('round-trips and sanitizes', () => {
    const storage = new MemoryStorage()
    expect(loadDevice(storage)).toBeNull()
    saveDevice(storage, PAIRED)
    expect(loadDevice(storage)).toEqual(PAIRED)
  })

  it('rejects a paired config without a child and bad data', () => {
    const storage = new MemoryStorage()
    storage.setItem(DEVICE_KEY, JSON.stringify({ mode: 'paired' }))
    expect(loadDevice(storage)).toBeNull()
    storage.setItem(DEVICE_KEY, '{nope')
    expect(loadDevice(storage)).toBeNull()
  })

  it('drops a malformed pin hash and unknown avatars', () => {
    const storage = new MemoryStorage()
    storage.setItem(DEVICE_KEY, JSON.stringify({ mode: 'standalone', pinHash: 'abc', avatar: 'dragon' }))
    expect(loadDevice(storage)).toEqual({ mode: 'standalone', childId: null, pinHash: null, avatar: 'blue', seenIntro: false, userId: null })
  })
})

describe('normalizeCode', () => {
  it('uppercases and strips separators and look-alike characters', () => {
    expect(normalizeCode('abcd-2345')).toBe('ABCD2345')
    expect(normalizeCode('a b c d 2 3 4 5 6 7')).toBe('ABCD2345')
    expect(normalizeCode('O0I1')).toBe('')
  })
})

describe('pairDevice', () => {
  /** A fake auth: `has` says whether a session exists; signing in creates one (after an optional delay). */
  const session = (has: boolean, delayMs = 0) => {
    const signIns: number[] = []
    let user: string | null = has ? USER : null
    return {
      signIns,
      deps: {
        sessionUser: async () => user,
        signInAnonymously: async () => {
          signIns.push(1)
          if (delayMs) await new Promise((r) => setTimeout(r, delayMs))
          user = USER
          return ok(null)
        },
      },
    }
  }

  it('rejects codes of the wrong length without calling the server', async () => {
    const { rpc, calls } = fakeRpc({})
    const res = await pairDevice({ ...session(true).deps, rpc }, 'ABC')
    expect(res.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('signs in anonymously first when there is no session, and returns the paired user', async () => {
    const { rpc, calls } = fakeRpc({ pair_device: () => ok('child-9') })
    const s = session(false)
    const res = await pairDevice({ ...s.deps, rpc }, 'abcd-2345')
    expect(res).toEqual({ ok: true, data: { childId: 'child-9', userId: USER } })
    expect(s.signIns).toHaveLength(1)
    expect(calls[0]).toEqual({ name: 'pair_device', args: { p_code: 'ABCD2345', p_label: 'Tablet' } })
  })

  it('reuses an existing session', async () => {
    const { rpc } = fakeRpc({ pair_device: () => ok('child-9') })
    const s = session(true)
    await pairDevice({ ...s.deps, rpc }, 'ABCD2345')
    expect(s.signIns).toHaveLength(0)
  })

  it('is single-flight: overlapping submits share one sign-in and one pair_device', async () => {
    const { rpc, calls } = fakeRpc({ pair_device: () => ok('child-9') })
    const s = session(false, 20)
    const [a, b] = await Promise.all([pairDevice({ ...s.deps, rpc }, 'ABCD2345'), pairDevice({ ...s.deps, rpc }, 'abcd 2345')])
    expect(s.signIns).toHaveLength(1)
    expect(calls.filter((c) => c.name === 'pair_device')).toHaveLength(1)
    expect(a).toEqual(b)
  })

  it('runs a different code after the first one, never signing in twice', async () => {
    const { rpc, calls } = fakeRpc({ pair_device: (args) => (args.p_code === 'ABCD2345' ? fail('That code didn’t work.') : ok('child-2')) })
    const s = session(false, 20)
    const [a, b] = await Promise.all([pairDevice({ ...s.deps, rpc }, 'ABCD2345'), pairDevice({ ...s.deps, rpc }, 'WXYZ2345')])
    expect(a.ok).toBe(false)
    expect(b).toEqual({ ok: true, data: { childId: 'child-2', userId: USER } })
    expect(s.signIns).toHaveLength(1)
    expect(calls.map((c) => c.args.p_code)).toEqual(['ABCD2345', 'WXYZ2345'])
  })

  it('passes server errors through', async () => {
    const { rpc } = fakeRpc({ pair_device: () => fail('That code didn’t work.') })
    const res = await pairDevice({ ...session(true).deps, rpc }, 'ABCD2345')
    expect(res).toEqual({ ok: false, error: 'That code didn’t work.' })
  })

  it('stops when anonymous sign-in fails', async () => {
    const { rpc, calls } = fakeRpc({})
    const deps = { sessionUser: async () => null, signInAnonymously: async () => fail('nope'), rpc }
    expect((await pairDevice(deps, 'ABCD2345')).ok).toBe(false)
    expect(calls).toHaveLength(0)
  })
})

describe('paired user id', () => {
  it('is stored with a pairing and read back (lowercased); junk or a standalone device gives null', () => {
    const storage = new MemoryStorage()
    saveDevice(storage, { ...PAIRED, userId: USER.toUpperCase() })
    expect(loadDevice(storage)?.userId).toBe(USER)
    storage.setItem(DEVICE_KEY, JSON.stringify({ ...PAIRED, userId: 'not-a-uuid' }))
    expect(loadDevice(storage)?.userId).toBeNull()
    storage.setItem(DEVICE_KEY, JSON.stringify({ mode: 'paired', childId: 'c1' }))
    expect(loadDevice(storage)?.userId).toBeNull()
    storage.setItem(DEVICE_KEY, JSON.stringify({ mode: 'standalone', userId: USER }))
    expect(loadDevice(storage)?.userId).toBeNull()
  })
})

describe('deviceLabel', () => {
  it('names common devices', () => {
    expect(deviceLabel('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe('iPad')
    expect(deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 5)).toBe('iPad')
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe('iPhone')
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 14) Mobile')).toBe('Android phone')
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0)')).toBe('Tablet')
  })
})
