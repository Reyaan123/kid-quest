// Pure helpers for the send-push edge function (no Deno APIs, so vitest can cover them).

/** Push services we deliver to. Mirrors public.valid_push_endpoint in the round-2 migration. */
const ALLOWED_HOSTS: readonly RegExp[] = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
]

const MAX_ENDPOINT_LENGTH = 1000

/**
 * True only for an https URL on a known push service, with no user info and no port.
 * The database already checks this on save; the function checks again before it sends anything.
 */
export function isAllowedPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length > MAX_ENDPOINT_LENGTH) return false
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false
  const host = url.hostname.toLowerCase()
  return ALLOWED_HOSTS.some((re) => re.test(host))
}

export interface PushTarget {
  readonly endpoint: string
  readonly keys: { readonly p256dh: string; readonly auth: string }
}

export interface PushClaim {
  readonly title: string
  readonly body: string
  readonly url: string
  readonly tag: string
  readonly requestId: string
  readonly targets: readonly PushTarget[]
}

const KEY_RE = /^[A-Za-z0-9_-]+={0,2}$/

function str(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= 2000 ? v : null
}

/** Validates what public.claim_push returned. Null when there is nothing to send. Bad subscriptions are skipped. */
export function parseClaim(data: unknown): PushClaim | null {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return null
  const d = data as Record<string, unknown>
  const title = str(d.title)
  const body = str(d.body)
  const url = str(d.url)
  const tag = str(d.tag)
  const requestId = str(d.request_id)
  if (!title || !body || !url || !tag || !requestId) return null
  const subs = Array.isArray(d.subscriptions) ? d.subscriptions : []
  const targets: PushTarget[] = []
  for (const s of subs) {
    if (s === null || typeof s !== 'object') continue
    const { endpoint, p256dh, auth } = s as Record<string, unknown>
    if (!isAllowedPushEndpoint(endpoint)) continue
    if (typeof p256dh !== 'string' || !KEY_RE.test(p256dh) || typeof auth !== 'string' || !KEY_RE.test(auth)) continue
    targets.push({ endpoint, keys: { p256dh, auth } })
  }
  return { title, body, url, tag, requestId, targets }
}

/** The text the service worker receives (public/sw.js reads these keys). */
export function notificationPayload(claim: PushClaim): string {
  return JSON.stringify({ title: claim.title, body: claim.body, url: claim.url, tag: claim.tag, request_id: claim.requestId })
}

/** Constant-time comparison of two equal-length byte arrays (e.g. SHA-256 digests). */
export function bytesEqual(x: Uint8Array, y: Uint8Array): boolean {
  if (x.length !== y.length) return false
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}

/** Compares the hook secret by SHA-256 digest, so the time taken does not depend on either string. */
export async function secretMatches(given: string, expected: string): Promise<boolean> {
  const enc = new TextEncoder()
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(given)),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ])
  return expected.length > 0 && bytesEqual(new Uint8Array(a), new Uint8Array(b))
}

/** 404 and 410 mean the browser unsubscribed: the subscription should be dropped. */
export function isGoneStatus(status: number): boolean {
  return status === 404 || status === 410
}
