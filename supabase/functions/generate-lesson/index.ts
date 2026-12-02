// POST { topic, count?, material_ids? }: retrieve the author's material chunks (RAG), then either hand them
// back for the free offline generator (503 ai_not_configured) or ask Claude for a draft lesson.
import Anthropic from 'npm:@anthropic-ai/sdk'
import { authenticate } from '../_shared/auth.ts'
import { json, preflight, readBody } from '../_shared/cors.ts'
import { buildUserPrompt, LESSON_SCHEMA, parseModelLesson, sourcesFrom, SYSTEM_PROMPT, type ContextChunk } from '../_shared/lesson.ts'
import { searchChunks } from '../_shared/retrieve.ts'
import { clampCount, isUuid, LIMITS } from '../_shared/validate.ts'

const CONTEXT_CHUNKS = 6
const RETRIEVE_CHUNKS = 20

function aiConfigured(): boolean {
  return Deno.env.get('AI_ENABLED') === 'true' && Boolean(Deno.env.get('ANTHROPIC_API_KEY'))
}

function envLimit(name: string, fallback: number): number {
  const parsed = Number.parseInt(Deno.env.get(name) ?? '', 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback
}

async function askClaude(topic: string, count: number, context: readonly ContextChunk[]) {
  const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })
  return await client.beta.messages.create({
    model: 'claude-opus-5-5',
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: LESSON_SCHEMA } },
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserPrompt(topic, count, context) }],
    // deno-lint-ignore no-explicit-any
  } as any)
}

Deno.serve(async (req) => {
  const early = preflight(req)
  if (early) return early

  const auth = await authenticate(req)
  if (!auth.ok) return json(req, auth.status, { error: auth.error })
  const { client } = auth.caller

  const body = await readBody(req)
  const topic = typeof body?.topic === 'string' ? body.topic.trim() : ''
  if (!topic || topic.length > LIMITS.topic) return json(req, 400, { error: 'invalid_input' })
  const count = clampCount(body?.count, 1, 10, 5)
  const materialIds = Array.isArray(body?.material_ids) ? body.material_ids : []
  if (materialIds.length > 20 || !materialIds.every(isUuid)) return json(req, 400, { error: 'invalid_input' })

  let context: ContextChunk[]
  try {
    const found = await searchChunks(client, topic, RETRIEVE_CHUNKS)
    const allowed = materialIds.length > 0 ? new Set<string>(materialIds) : null
    context = found.filter((c) => !allowed || allowed.has(c.material_id)).slice(0, CONTEXT_CHUNKS)
  } catch (err) {
    console.error('generate-lesson retrieval failed', err instanceof Error ? err.message : err)
    return json(req, 500, { error: 'search_failed' })
  }

  if (!aiConfigured()) return json(req, 503, { error: 'ai_not_configured', context })
  if (context.length === 0) return json(req, 422, { error: 'no_material_context', context })

  const { data: allowedCall, error: usageError } = await client.rpc('consume_ai_call', {
    p_limit: envLimit('AI_DAILY_LIMIT', 20),
    p_global_limit: envLimit('AI_GLOBAL_DAILY_LIMIT', 200),
  })
  if (usageError) return json(req, 500, { error: 'usage_check_failed' })
  if (!allowedCall) return json(req, 429, { error: 'ai_daily_limit' })

  try {
    const message = await askClaude(topic, count, context)
    if (message.stop_reason === 'refusal') return json(req, 422, { error: 'ai_refused' })
    const block = message.content.find((b: { type: string }) => b.type === 'text') as { text?: string } | undefined
    const draft = block?.text ? parseModelLesson(block.text, count) : null
    if (!draft) return json(req, 502, { error: 'ai_bad_output' })
    return json(req, 200, { title: draft.title, text: draft.text, questions: draft.questions, sources: sourcesFrom(context) })
  } catch (err) {
    console.error('generate-lesson model call failed', err instanceof Error ? err.message : err)
    return json(req, 502, { error: 'ai_failed' })
  }
})
