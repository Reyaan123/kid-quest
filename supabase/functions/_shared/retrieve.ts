import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { embed, toVectorLiteral } from './embed.ts'
import type { ContextChunk } from './lesson.ts'

/** Vector search over the caller's own material chunks (RLS + security-invoker RPC). */
export async function searchChunks(client: SupabaseClient, query: string, count: number): Promise<ContextChunk[]> {
  const vector = await embed(query)
  const { data, error } = await client.rpc('match_material_chunks', {
    p_query: toVectorLiteral(vector),
    p_count: count,
  })
  if (error) throw new Error(error.message)
  return (data ?? []) as ContextChunk[]
}
