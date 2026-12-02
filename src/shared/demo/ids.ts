/** Ids for the demo backend: deterministic ones for the seed, random ones at run time. */

export type Rng = () => number

/** mulberry32: small, fast, good enough for sample data. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hex = (n: number) => n.toString(16).padStart(2, '0')

function uuidFromBytes(bytes: Uint8Array): string {
  const b = Uint8Array.from(bytes)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, hex).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function uuidFrom(rng: Rng): string {
  return uuidFromBytes(Uint8Array.from({ length: 16 }, () => Math.floor(rng() * 256)))
}

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n)
  try {
    globalThis.crypto.getRandomValues(out)
  } catch {
    for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256)
  }
  return out
}

export function randomUuid(): string {
  try {
    return globalThis.crypto.randomUUID()
  } catch {
    return uuidFromBytes(randomBytes(16))
  }
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** `gen_code()`: 8 characters from the unambiguous 32-symbol alphabet. */
export function genCode(rng?: Rng): string {
  const bytes = rng ? Uint8Array.from({ length: 8 }, () => Math.floor(rng() * 256)) : randomBytes(8)
  return Array.from(bytes, (b) => CODE_ALPHABET[b % 32]).join('')
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v)
