/** PIN checking with a lockout that survives a reload (so refreshing the page can't reset the attempt counter). */
import { NO_LOCK, PIN_LOCK_MS, isLocked, nextPinLock, verifyPin, type PinLock } from '../logic/pin'
import { clampInt, isRecord } from '../logic/sanitize'
import type { StorageLike } from '../logic/store'

export const PIN_LOCK_KEY = 'kidquest.kid.pinlock.v1'

export function loadPinLock(storage: StorageLike, now: number = Date.now()): PinLock {
  try {
    const text = storage.getItem(PIN_LOCK_KEY)
    const raw: unknown = text ? JSON.parse(text) : null
    if (!isRecord(raw)) return NO_LOCK
    const lockedUntil = clampInt(raw.lockedUntil, 0, Number.MAX_SAFE_INTEGER, 0)
    // A lock further away than one lockout period can only come from a changed clock; don't trap the device.
    return { fails: clampInt(raw.fails, 0, 99, 0), lockedUntil: lockedUntil > now + PIN_LOCK_MS ? 0 : lockedUntil }
  } catch {
    return NO_LOCK
  }
}

export function savePinLock(storage: StorageLike, lock: PinLock): void {
  try {
    storage.setItem(PIN_LOCK_KEY, JSON.stringify(lock))
  } catch {
    /* private mode: the lockout still works until the page reloads */
  }
}

export function lockRemainingMs(storage: StorageLike, now: number = Date.now()): number {
  const lock = loadPinLock(storage, now)
  return isLocked(lock, now) ? lock.lockedUntil - now : 0
}

export type PinCheck = 'ok' | 'wrong' | 'locked' | 'error'

/** Check a PIN against its hash, counting failures in storage. 'error' means the browser couldn't hash (no crypto). */
export async function checkPin(storage: StorageLike, pin: string, hash: string | null, now: () => number = Date.now): Promise<PinCheck> {
  const before = loadPinLock(storage, now())
  if (isLocked(before, now())) return 'locked'
  let ok: boolean
  try {
    ok = await verifyPin(pin, hash)
  } catch {
    return 'error'
  }
  const after = nextPinLock(before, ok, now())
  savePinLock(storage, after)
  if (ok) return 'ok'
  return isLocked(after, now()) ? 'locked' : 'wrong'
}

export const PIN_ERROR_MESSAGE = 'This browser can’t check PINs here. Open the app over https and try again.'
export const lockMessage = (ms: number): string => `Too many tries. Wait ${Math.max(1, Math.ceil(ms / 1000))} seconds.`
