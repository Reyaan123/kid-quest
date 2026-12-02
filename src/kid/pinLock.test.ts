import { describe, expect, it } from 'vitest'
import { MAX_PIN_ATTEMPTS, PIN_LOCK_MS, hashPin } from '../logic/pin'
import { PIN_LOCK_KEY, checkPin, loadPinLock, lockRemainingMs } from './pinLock'
import { MemoryStorage } from './testkit'

describe('persisted PIN lockout', () => {
  it('counts failures across reloads and locks after the limit', async () => {
    const storage = new MemoryStorage()
    const hash = await hashPin('1234')
    let clock = 1_000_000
    const now = () => clock
    for (let i = 1; i < MAX_PIN_ATTEMPTS; i++) expect(await checkPin(storage, '0000', hash, now)).toBe('wrong')
    // "reload": nothing but storage survives
    expect(await checkPin(storage, '0000', hash, now)).toBe('locked')
    expect(await checkPin(storage, '1234', hash, now)).toBe('locked')
    expect(lockRemainingMs(storage, now())).toBe(PIN_LOCK_MS)
    clock += PIN_LOCK_MS + 1
    expect(await checkPin(storage, '1234', hash, now)).toBe('ok')
    expect(loadPinLock(storage, now()).fails).toBe(0)
  })

  it('ignores corrupt or absurd stored values', () => {
    const storage = new MemoryStorage()
    storage.setItem(PIN_LOCK_KEY, '{nope')
    expect(loadPinLock(storage).lockedUntil).toBe(0)
    storage.setItem(PIN_LOCK_KEY, JSON.stringify({ fails: 2, lockedUntil: Date.now() + 10 * PIN_LOCK_MS }))
    expect(loadPinLock(storage).lockedUntil).toBe(0)
  })

  it('reports an error instead of throwing when hashing is unavailable', async () => {
    const storage = new MemoryStorage()
    const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true })
    try {
      expect(await checkPin(storage, '1234', 'a'.repeat(64))).toBe('error')
    } finally {
      if (original) Object.defineProperty(globalThis, 'crypto', original)
    }
  })
})
