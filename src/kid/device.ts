/** Per-device settings: which mode this tablet runs in, its local PIN, and pairing. */
import { isRecord } from '../logic/sanitize'
import type { StorageLike } from '../logic/store'
import type { Result } from '../shared/backend'
import { asAvatar, type Avatar } from './model'
import type { RpcFn } from './sync'

export const DEVICE_KEY = 'kidquest.kid.device.v1'
export const PAIR_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const PAIR_CODE_LENGTH = 8

export type DeviceMode = 'standalone' | 'paired'
export type StartMode = 'unavailable' | 'paired' | 'link'

export interface DeviceConfig {
  readonly mode: DeviceMode
  readonly childId: string | null
  /** Hashed 4-digit PIN for the on-device Parent controls (paired mode). */
  readonly pinHash: string | null
  readonly avatar: Avatar
  /** The one-time "How it works" card was dismissed. */
  readonly seenIntro: boolean
}

export const DEFAULT_DEVICE: DeviceConfig = { mode: 'standalone', childId: null, pinHash: null, avatar: 'blue', seenIntro: false }

/** null means the device has never been set up. */
export function loadDevice(storage: StorageLike): DeviceConfig | null {
  try {
    const text = storage.getItem(DEVICE_KEY)
    const raw: unknown = text ? JSON.parse(text) : null
    if (!isRecord(raw) || (raw.mode !== 'standalone' && raw.mode !== 'paired')) return null
    const childId = typeof raw.childId === 'string' && raw.childId ? raw.childId : null
    if (raw.mode === 'paired' && !childId) return null
    return {
      mode: raw.mode,
      childId: raw.mode === 'paired' ? childId : null,
      pinHash: typeof raw.pinHash === 'string' && /^[0-9a-f]{64}$/.test(raw.pinHash) ? raw.pinHash : null,
      avatar: asAvatar(raw.avatar),
      seenIntro: raw.seenIntro === true,
    }
  } catch {
    return null
  }
}

export function saveDevice(storage: StorageLike, config: DeviceConfig): boolean {
  try {
    storage.setItem(DEVICE_KEY, JSON.stringify(config))
    return true
  } catch {
    return false
  }
}

/**
 * Which flow to start. The only way in is a pairing (the demo pairs too): a local-only mode would let
 * a child skip the parent's rules. Without any backend client there is nothing to pair with.
 */
export function resolveStartMode(available: boolean, device: DeviceConfig | null): StartMode {
  if (!available) return 'unavailable'
  return device?.mode === 'paired' ? 'paired' : 'link'
}

/** A friendly label for the parent's device list ("iPad", "iPhone", "Android tablet"). */
export function deviceLabel(userAgent: string, touchPoints = 0): string {
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) return 'iPad'
  if (/iPhone/.test(userAgent)) return 'iPhone'
  if (/Android/.test(userAgent)) return /Mobile/.test(userAgent) ? 'Android phone' : 'Android tablet'
  if (/CrOS/.test(userAgent)) return 'Chromebook'
  return 'Tablet'
}

/** Uppercase, drop spaces/dashes, and keep only characters the server can issue. */
export function normalizeCode(raw: string): string {
  return [...raw.toUpperCase()].filter((c) => PAIR_CODE_ALPHABET.includes(c)).join('').slice(0, PAIR_CODE_LENGTH)
}

export const CODE_FAILED = 'That code didn’t work. Codes last 15 minutes. Ask for a new one.'

export interface PairDeps {
  hasSession(): Promise<boolean>
  signInAnonymously(): Promise<Result<null>>
  readonly rpc: RpcFn
  readonly label?: string
}

/** Sign in anonymously if needed, then trade the code for a child id. */
export async function pairDevice(deps: PairDeps, rawCode: string): Promise<Result<string>> {
  const code = normalizeCode(rawCode)
  if (code.length !== PAIR_CODE_LENGTH) {
    return { ok: false, error: `Codes have ${PAIR_CODE_LENGTH} letters and numbers. Check it and try again.` }
  }
  if (!(await deps.hasSession())) {
    const signedIn = await deps.signInAnonymously()
    if (!signedIn.ok) return signedIn
  }
  const paired = await deps.rpc<string>('pair_device', { p_code: code, p_label: deps.label ?? 'Tablet' })
  if (!paired.ok) return paired
  return typeof paired.data === 'string' && paired.data
    ? { ok: true, data: paired.data }
    : { ok: false, error: CODE_FAILED }
}
