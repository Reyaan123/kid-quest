// POST { request_id }: sends the "Maya asks for 10 more minutes" Web Push to every grown-up in the family.
// Called by the database (trigger time_requests_push via pg_net), not by browsers, so it runs without a user JWT
// (verify_jwt = false). The x-push-secret header must match PUSH_HOOK_SECRET (the same value is in app_config
// push_hook_secret, which the trigger sends); without the secret configured the function refuses every call. On top of
// that, public.claim_push hands out each request at most once, only while it is pending and under 2 minutes old.
//
// Secrets: VAPID_KEYS_JWK (JSON { publicKey, privateKey } JWKs), PUSH_HOOK_SECRET, optional VAPID_SUBJECT
// (mailto: or https: contact). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { ApplicationServer, importVapidKeys, PushMessageError, Urgency } from 'jsr:@negrel/webpush@0.5.0'
import { isGoneStatus, notificationPayload, parseClaim, secretMatches } from '../_shared/push.ts'
import { isUuid } from '../_shared/validate.ts'

const TTL_SECONDS = 600
const SEND_TIMEOUT_MS = 8000
const MAX_BODY_BYTES = 1024
const DEFAULT_SUBJECT = 'https://reyaan123.github.io/kid-quest/'

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

let appServer: Promise<ApplicationServer> | null = null

function getAppServer(): Promise<ApplicationServer> {
  if (!appServer) {
    appServer = (async () => {
      const raw = Deno.env.get('VAPID_KEYS_JWK')
      if (!raw) throw new Error('VAPID_KEYS_JWK missing')
      const vapidKeys = await importVapidKeys(JSON.parse(raw))
      const subject = Deno.env.get('VAPID_SUBJECT') || DEFAULT_SUBJECT
      return await ApplicationServer.new({ contactInformation: subject, vapidKeys })
    })()
    appServer.catch(() => {
      appServer = null
    })
  }
  return appServer
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms)
    p.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}

/** Reads at most MAX_BODY_BYTES; a bigger body is refused without being read in full. */
async function readCapped(req: Request): Promise<string | null> {
  const declared = Number(req.headers.get('content-length') ?? '0')
  if (!Number.isFinite(declared) || declared > MAX_BODY_BYTES) return null
  if (!req.body) return ''
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  const all = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    all.set(c, at)
    at += c.byteLength
  }
  return new TextDecoder().decode(all)
}

async function readRequestId(req: Request): Promise<string | null> {
  const text = await readCapped(req)
  if (text === null) return null
  try {
    const body = JSON.parse(text)
    return isUuid(body?.request_id) ? body.request_id : null
  } catch {
    return null
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' })

  const hookSecret = Deno.env.get('PUSH_HOOK_SECRET')
  if (!hookSecret) return reply(500, { error: 'server_misconfigured' })
  if (!(await secretMatches(req.headers.get('x-push-secret') ?? '', hookSecret))) {
    return reply(401, { error: 'unauthorized' })
  }

  const requestId = await readRequestId(req)
  if (!requestId) return reply(400, { error: 'invalid_input' })

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return reply(500, { error: 'server_misconfigured' })
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  const { data, error } = await admin.rpc('claim_push', { p_request: requestId })
  if (error) {
    console.error('send-push: claim failed', error.message)
    return reply(500, { error: 'claim_failed' })
  }
  const claim = parseClaim(data)
  if (!claim) return reply(200, { sent: 0, skipped: true })
  if (claim.targets.length === 0) return reply(200, { sent: 0 })

  let server: ApplicationServer
  try {
    server = await getAppServer()
  } catch {
    // Fixed text only: a JSON parse error could echo part of the private key.
    console.error('send-push: VAPID keys unusable')
    return reply(500, { error: 'server_misconfigured' })
  }

  const payload = notificationPayload(claim)
  const results = await Promise.allSettled(
    claim.targets.map((target) =>
      withTimeout(server.subscribe(target).pushTextMessage(payload, { ttl: TTL_SECONDS, urgency: Urgency.High }), SEND_TIMEOUT_MS)
    ),
  )

  let sent = 0
  let dropped = 0
  for (let i = 0; i < results.length; i++) {
    const r = results[i]
    if (r.status === 'fulfilled') {
      sent++
      continue
    }
    const err = r.reason
    if (err instanceof PushMessageError) await err.response.body?.cancel().catch(() => {})
    if (err instanceof PushMessageError && isGoneStatus(err.response.status)) {
      const { error: dropError } = await admin.rpc('drop_push_endpoint', { p_endpoint: claim.targets[i].endpoint })
      if (!dropError) dropped++
    } else {
      // Never log the endpoint (it is a capability URL) or the payload.
      const status = err instanceof PushMessageError ? err.response.status : 'network'
      console.warn('send-push: delivery failed', status)
    }
  }
  return reply(200, { sent, dropped, failed: results.length - sent - dropped })
})
