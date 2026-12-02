import { describe, expect, it } from 'vitest'
import { MemoryStorage } from '../kid/testkit'
import { KID_AUTH_KEY, KID_DEVICE_KEY, looksLikeKidDevice } from './kidDevice'

describe('looksLikeKidDevice', () => {
  it('is false for a clean browser', () => {
    expect(looksLikeKidDevice(new MemoryStorage())).toBe(false)
  })

  it('is true when the student app left a device config or login behind', () => {
    const device = new MemoryStorage()
    device.setItem(KID_DEVICE_KEY, '{}')
    expect(looksLikeKidDevice(device)).toBe(true)
    const auth = new MemoryStorage()
    auth.setItem(KID_AUTH_KEY, '{}')
    expect(looksLikeKidDevice(auth)).toBe(true)
  })

  it('does not throw when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => undefined,
    }
    expect(looksLikeKidDevice(blocked)).toBe(false)
  })
})
