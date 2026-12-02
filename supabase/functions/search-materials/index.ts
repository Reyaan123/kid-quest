// POST { query, count? }: semantic search over the caller's own materials. Free (built-in embeddings).
import { authenticate } from '../_shared/auth.ts'
import { json, preflight, readBody } from '../_shared/cors.ts'
import { searchChunks } from '../_shared/retrieve.ts'
import { clampCount, LIMITS } from '../_shared/validate.ts'

Deno.serve(async (req) => {
  const early = preflight(req)
  if (early) return early

  const auth = await authenticate(req)
  if (!auth.ok) return json(req, auth.status, { error: auth.error })

  const { data: allowed, error: rateError } = await auth.caller.client.rpc('consume_rate', {
    p_bucket: 'search-materials',
    p_limit: 120,
    p_window: '1 hour',
  })
  if (rateError) return json(req, 500, { error: 'rate_check_failed' })
  if (!allowed) return json(req, 429, { error: 'rate_limited' })

  const body = await readBody(req)
  const query = typeof body?.query === 'string' ? body.query.trim() : ''
  if (!query || query.length > LIMITS.query) return json(req, 400, { error: 'invalid_input' })
  const count = clampCount(body?.count, 1, 20, 6)

  try {
    const results = await searchChunks(auth.caller.client, query, count)
    return json(req, 200, { results })
  } catch (err) {
    console.error('search-materials failed', err instanceof Error ? err.message : err)
    return json(req, 500, { error: 'search_failed' })
  }
})
