export const MAX_PIN_ATTEMPTS = 5
export const PIN_LOCK_MS = 30_000
const PIN_SALT = 'kid-quest:v1:'

export interface PinLock {
  readonly fails: number
  readonly lockedUntil: number
}

export const NO_LOCK: PinLock = { fails: 0, lockedUntil: 0 }

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin)
}

export async function hashPin(pin: string): Promise<string> {
  if (!isValidPin(pin)) throw new Error('PIN must be exactly 4 digits')
  const bytes = new TextEncoder().encode(PIN_SALT + pin)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function verifyPin(pin: string, hash: string | null): Promise<boolean> {
  if (!hash || !isValidPin(pin)) return false
  return (await hashPin(pin)) === hash
}

export function isLocked(lock: PinLock, now: number): boolean {
  return lock.lockedUntil > now
}

export function nextPinLock(lock: PinLock, success: boolean, now: number): PinLock {
  if (success) return NO_LOCK
  const fails = lock.fails + 1
  return fails >= MAX_PIN_ATTEMPTS ? { fails: 0, lockedUntil: now + PIN_LOCK_MS } : { fails, lockedUntil: 0 }
}
