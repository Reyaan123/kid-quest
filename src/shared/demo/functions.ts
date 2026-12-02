/**
 * `client.functions.invoke` for the demo: keyword search instead of vectors, no AI (503 ai_not_configured with the
 * retrieved context, as the real function answers when AI is off), and delete-account resets the demo.
 */
import { isGrownupSession, type Ctx } from './access'
import { isUuid } from './ids'
import type { Exec } from './query'
import type { DemoStore } from './store'
import { DbError } from './types'

export interface ContextChunk {
  readonly material_id: string
  readonly title: string
  readonly content: string
  readonly similarity: number
}

const CHUNK_SIZE = 800
const CONTEXT_CHUNKS = 6

/** Sentence-aware chunks of about 800 characters (the real ingest uses the same size). */
export function chunk(text: string): string[] {
  // No lookbehind: Safari before 16.4 cannot even parse it.
  const sentences = text.replace(/\s+/g, ' ').trim().replace(/([.!?]) /g, '$1\n').split('\n').filter(Boolean)
  const out: string[] = []
  let cur = ''
  for (const s of sentences) {
    if (cur && cur.length + s.length + 1 > CHUNK_SIZE) {
      out.push(cur)
      cur = ''
    }
    cur = cur ? `${cur} ${s}` : s.slice(0, CHUNK_SIZE)
  }
  if (cur) out.push(cur)
  return out.slice(0, 120)
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9']{3,}/g) ?? [])

/** The caller's own chunks ranked by the share of query words they contain. */
export function keywordSearch(ctx: Ctx, query: string, count: number): ContextChunk[] {
  const q = words(query)
  if (q.size === 0) return []
  const t = ctx.doc.tables
  return t.material_chunks
    .filter((c) => c.author_id === ctx.uid)
    .map((c) => {
      const w = words(c.content)
      const hits = [...q].filter((x) => w.has(x)).length
      return { material_id: c.material_id, title: t.materials.find((m) => m.id === c.material_id)?.title ?? '', content: c.content, similarity: hits / q.size }
    })
    .filter((c) => c.similarity > 0)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, Math.min(Math.max(count, 1), 20))
}

export interface FunctionsError {
  readonly name: 'FunctionsHttpError'
  readonly message: string
  readonly context: Response | { status: number; clone(): { json(): Promise<unknown> }; json(): Promise<unknown> }
}

function response(status: number, body: unknown) {
  if (typeof Response === 'function') return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const make = () => ({ status, json: async () => body, clone: make })
  return make()
}

type Outcome = { readonly status: number; readonly body: Record<string, unknown> }

export function createDemoFunctions(store: DemoStore, exec: Exec, onDeleteAccount: () => void) {
  const handlers: Record<string, (body: Record<string, unknown>) => Outcome> = {
    'search-materials': (body) => exec((ctx) => {
      if (!isGrownupSession(ctx)) return { status: 401, body: { error: 'unauthorized' } }
      const query = typeof body.query === 'string' ? body.query.trim() : ''
      if (!query || query.length > 500) return { status: 400, body: { error: 'invalid_input' } }
      return { status: 200, body: { results: keywordSearch(ctx, query, Number(body.count) || 6) } }
    }),
    'ingest-material': (body) => exec((ctx) => {
      if (!isGrownupSession(ctx)) return { status: 401, body: { error: 'unauthorized' } }
      if (!isUuid(body.material_id)) return { status: 400, body: { error: 'invalid_input' } }
      const t = ctx.doc.tables
      const material = t.materials.find((m) => m.id === body.material_id && m.author_id === ctx.uid)
      if (!material) return { status: 404, body: { error: 'not_found' } }
      const pieces = chunk(material.content)
      if (pieces.length === 0) return { status: 400, body: { error: 'empty_material' } }
      t.material_chunks = t.material_chunks.filter((c) => c.material_id !== material.id)
      for (const [i, content] of pieces.entries()) {
        ctx.doc.seq.material_chunks += 1
        t.material_chunks.push({ id: ctx.doc.seq.material_chunks, material_id: material.id, author_id: material.author_id, chunk_index: i, content })
      }
      return { status: 200, body: { chunks: pieces.length } }
    }),
    'generate-lesson': (body) => exec((ctx) => {
      if (!isGrownupSession(ctx)) return { status: 401, body: { error: 'unauthorized' } }
      const topic = typeof body.topic === 'string' ? body.topic.trim() : ''
      if (!topic || topic.length > 200) return { status: 400, body: { error: 'invalid_input' } }
      const ids = Array.isArray(body.material_ids) ? body.material_ids : []
      if (ids.length > 20 || !ids.every(isUuid)) return { status: 400, body: { error: 'invalid_input' } }
      const allowed = ids.length > 0 ? new Set<unknown>(ids) : null
      const context = keywordSearch(ctx, topic, 20).filter((c) => !allowed || allowed.has(c.material_id)).slice(0, CONTEXT_CHUNKS)
      return { status: 503, body: { error: 'ai_not_configured', context } }
    }),
    'delete-account': () => {
      const ok = exec((ctx) => isGrownupSession(ctx))
      if (!ok) return { status: 403, body: { error: 'not_owner' } }
      store.reset({ notifySelf: false })
      onDeleteAccount()
      return { status: 200, body: { ok: true } }
    },
  }

  return {
    async invoke(name: string, options: { body?: unknown } = {}) {
      const handler = handlers[name]
      const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<string, unknown>
      let outcome: Outcome
      try {
        outcome = handler ? handler(body) : { status: 404, body: { error: 'not_found' } }
      } catch (err) {
        outcome = { status: 500, body: { error: err instanceof DbError ? err.message : 'server_error' } }
      }
      if (outcome.status >= 200 && outcome.status < 300) return { data: outcome.body, error: null }
      const error: FunctionsError = { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', context: response(outcome.status, outcome.body) }
      return { data: null, error }
    },
    setAuth() {},
  }
}
