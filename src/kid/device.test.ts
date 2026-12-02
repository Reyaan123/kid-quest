import { describe, expect, it } from 'vitest'
import { DEVICE_KEY, loadDevice, normalizeCode, pairDevice, resolveStartMode, saveDevice, type DeviceConfig } from './device'
import { MemoryStorage, fail, fakeRpc, ok } from './testkit'

const PAIRED: DeviceConfig = { mode: 'paired', childId: 'c1', pinHash: null, avatar: 'teal' }

describe('resolveStartMode', () => {
  it('is standalone whenever the backend is not configured', () => {
    expect(resolveStartMode(false, null)).toBe('standalone')
    expect(resolveStartMode(false, PAIRED)).toBe('standalone')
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
    expect(loadDevice(storage)).toEqual({ mode: 'standalone', childId: null, pinHash: null, avatar: 'blue' })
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
  const session = (has: boolean) => {
    const signIns: number[] = []
    return {
      signIns,
      deps: {
        hasSession: async () => has,
        signInAnonymously: async () => {
          signIns.push(1)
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

  it('signs in anonymously first when there is no session', async () => {
    const { rpc, calls } = fakeRpc({ pair_device: () => ok('child-9') })
    const s = session(false)
    const res = await pairDevice({ ...s.deps, rpc }, 'abcd-2345')
    expect(res).toEqual({ ok: true, data: 'child-9' })
    expect(s.signIns).toHaveLength(1)
    expect(calls[0]).toEqual({ name: 'pair_device', args: { p_code: 'ABCD2345', p_label: 'Kid tablet' } })
  })

  it('reuses an existing session', async () => {
    const { rpc } = fakeRpc({ pair_device: () => ok('child-9') })
    const s = session(true)
    await pairDevice({ ...s.deps, rpc }, 'ABCD2345')
    expect(s.signIns).toHaveLength(0)
  })

  it('passes server errors through', async () => {
    const { rpc } = fakeRpc({ pair_device: () => fail('That code didn’t work.') })
    const res = await pairDevice({ ...session(true).deps, rpc }, 'ABCD2345')
    expect(res).toEqual({ ok: false, error: 'That code didn’t work.' })
  })

  it('stops when anonymous sign-in fails', async () => {
    const { rpc, calls } = fakeRpc({})
    const deps = { hasSession: async () => false, signInAnonymously: async () => fail('nope'), rpc }
    expect((await pairDevice(deps, 'ABCD2345')).ok).toBe(false)
    expect(calls).toHaveLength(0)
  })
})
