// POST { material_id } with the author's JWT: chunk, embed and store a material's text.
import { authenticate } from '../_shared/auth.ts'
import { chunkText } from '../_shared/chunking.ts'
import { json, preflight, readBody } from '../_shared/cors.ts'
import { embed, toVectorLiteral } from '../_shared/embed.ts'
import { isUuid } from '../_shared/validate.ts'

Deno.serve(async (req) => {
  const early = preflight(req)
  if (early) return early

  const auth = await authenticate(req)
  if (!auth.ok) return json(req, auth.status, { error: auth.error })
  const { client } = auth.caller

  const { data: allowed, error: rateError } = await client.rpc('consume_rate', {
    p_bucket: 'ingest-material',
    p_limit: 20,
    p_window: '1 hour',
  })
  if (rateError) return json(req, 500, { error: 'rate_check_failed' })
  if (!allowed) return json(req, 429, { error: 'rate_limited' })

  const body = await readBody(req)
  if (!body || !isUuid(body.material_id)) return json(req, 400, { error: 'invalid_input' })

  // RLS limits this to the caller's own materials.
  const { data: material, error: readError } = await client
    .from('materials')
    .select('id, title, content')
    .eq('id', body.material_id)
    .maybeSingle()
  if (readError) return json(req, 500, { error: 'read_failed' })
  if (!material) return json(req, 404, { error: 'not_found' })

  const pieces = chunkText(`${material.title}. ${material.content}`)
  if (pieces.length === 0) return json(req, 400, { error: 'empty_material' })

  try {
    const rows = []
    for (const [index, content] of pieces.entries()) {
      rows.push({ chunk_index: index, content, embedding: toVectorLiteral(await embed(content)) })
    }
    // One transaction: the old chunks are only removed when every new chunk is stored.
    const { data: stored, error } = await client.rpc('replace_material_chunks', {
      p_material: material.id,
      p_chunks: rows,
    })
    if (error) throw new Error(error.message)
    return json(req, 200, { chunks: stored ?? rows.length })
  } catch (err) {
    console.error('ingest-material failed', err instanceof Error ? err.message : err)
    return json(req, 500, { error: 'ingest_failed' })
  }
})
