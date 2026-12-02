const DEFAULT_ORIGINS = 'http://localhost:5179,http://127.0.0.1:5179'

/** Parses a comma separated origin list (falls back to the local dev origins). */
export function parseOrigins(raw: string | null | undefined): string[] {
  const list = (raw && raw.trim() ? raw : DEFAULT_ORIGINS)
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)
  return list
}

/** The request origin when it is allowed, otherwise null (never a wildcard). */
export function pickOrigin(origin: string | null | undefined, allowed: readonly string[]): string | null {
  return origin && allowed.includes(origin) ? origin : null
}

export function corsHeadersFor(origin: string | null | undefined, rawAllowed?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
  const allowedOrigin = pickOrigin(origin, parseOrigins(rawAllowed))
  if (allowedOrigin) headers['Access-Control-Allow-Origin'] = allowedOrigin
  return headers
}

function corsHeaders(req: Request): Record<string, string> {
  return corsHeadersFor(req.headers.get('Origin'), Deno.env.get('ALLOWED_ORIGINS'))
}

export function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
  })
}

/** Returns a response for preflight requests and non-POST methods, or null to continue. */
export function preflight(req: Request): Response | null {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'method_not_allowed' })
  return null
}

/** Parses a JSON object body; returns null when it is missing or malformed. */
export async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json()
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}
