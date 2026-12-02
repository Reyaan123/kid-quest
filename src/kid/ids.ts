/** Random ids that work even where `crypto.randomUUID` is missing (plain-http LAN pages, old WebViews). */
const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'))

function randomBytes(count: number): Uint8Array {
  const bytes = new Uint8Array(count)
  const source = (globalThis as { crypto?: Crypto }).crypto
  if (source?.getRandomValues) {
    source.getRandomValues(bytes)
    return bytes
  }
  for (let i = 0; i < count; i++) bytes[i] = Math.floor(Math.random() * 256)
  return bytes
}

/** An RFC 4122 version-4 id, as a lowercase string. */
export function newId(): string {
  const source = (globalThis as { crypto?: Crypto }).crypto
  if (typeof source?.randomUUID === 'function') {
    try {
      return source.randomUUID()
    } catch {
      /* fall through to the manual generator */
    }
  }
  const b = randomBytes(16)
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80
  const h = (i: number) => HEX[b[i] ?? 0] ?? '00'
  return `${h(0)}${h(1)}${h(2)}${h(3)}-${h(4)}${h(5)}-${h(6)}${h(7)}-${h(8)}${h(9)}-${h(10)}${h(11)}${h(12)}${h(13)}${h(14)}${h(15)}`
}
