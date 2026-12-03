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
  /**
   * The anonymous user that paired this device (BACKEND-TODO item 9). A `not_paired` from a session of a
   * different user means the session was replaced, not that a grown-up unlinked the device. Null for
   * pairings made by older builds (filled in after the next good sync) and in the demo.
   */
  readonly userId: string | null
}

export const DEFAULT_DEVICE: DeviceConfig = { mode: 'standalone', childId: null, pinHash: null, avatar: 'blue', seenIntro: false, userId: null }

const USER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const asUserId = (raw: unknown): string | null => (typeof raw === 'string' && USER_ID_RE.test(raw) ? raw.toLowerCase() : null)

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
      userId: raw.mode === 'paired' ? asUserId(raw.userId) : null,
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
  /** The signed-in user's id, or null when there is no session. */
  sessionUser(): Promise<string | null>
  signInAnonymously(): Promise<Result<null>>
  readonly rpc: RpcFn
  readonly label?: string
}

export interface Paired {
  readonly childId: string
  /** The anonymous user the pairing belongs to (null if the session couldn't be read back). */
  readonly userId: string | null
}

let ensuring: Promise<Result<null>> | null = null
let pairing: { readonly code: string; readonly result: Promise<Result<Paired>> } | null = null

/**
 * One session check-and-sign-in at a time, and no sign-in when a session already exists (BACKEND-TODO
 * item 9): a second `signInAnonymously()` would replace the session being paired with another user.
 */
function ensureSession(deps: PairDeps): Promise<Result<null>> {
  ensuring ??= (async (): Promise<Result<null>> => {
    if ((await deps.sessionUser()) !== null) return { ok: true, data: null }
    return deps.signInAnonymously()
  })().finally(() => {
    ensuring = null
  })
  return ensuring
}

async function pairOnce(deps: PairDeps, code: string): Promise<Result<Paired>> {
  const signedIn = await ensureSession(deps)
  if (!signedIn.ok) return signedIn
  const paired = await deps.rpc<string>('pair_device', { p_code: code, p_label: deps.label ?? 'Tablet' })
  if (!paired.ok) return paired
  if (typeof paired.data !== 'string' || !paired.data) return { ok: false, error: CODE_FAILED }
  let userId: string | null = null
  try {
    userId = asUserId(await deps.sessionUser())
  } catch {
    userId = null
  }
  return { ok: true, data: { childId: paired.data, userId } }
}

/**
 * Sign in anonymously if needed, then trade the code for a child id. Single-flight: overlapping calls
 * (an auto-submit racing a tap) share one attempt for the same code; a different code waits its turn.
 */
export function pairDevice(deps: PairDeps, rawCode: string): Promise<Result<Paired>> {
  const code = normalizeCode(rawCode)
  if (code.length !== PAIR_CODE_LENGTH) {
    return Promise.resolve({ ok: false, error: `Codes have ${PAIR_CODE_LENGTH} letters and numbers. Check it and try again.` })
  }
  if (pairing && pairing.code === code) return pairing.result
  const before = pairing?.result ?? Promise.resolve(null)
  const result = before.then(
    () => pairOnce(deps, code),
    () => pairOnce(deps, code),
  )
  const mine = { code, result }
  pairing = mine
  const clear = () => {
    if (pairing === mine) pairing = null
  }
  result.then(clear, clear)
  return result
}
