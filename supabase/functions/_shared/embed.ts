// Free embeddings with Supabase's built-in gte-small model (384 dimensions).
// deno-lint-ignore no-explicit-any
declare const Supabase: any

export const EMBEDDING_DIMENSIONS = 384

let session: { run: (input: string, options: Record<string, unknown>) => Promise<ArrayLike<number>> } | null = null

export async function embed(text: string): Promise<number[]> {
  session ??= new Supabase.ai.Session('gte-small')
  const output = await session!.run(text, { mean_pool: true, normalize: true })
  const vector = Array.from(output)
  if (vector.length !== EMBEDDING_DIMENSIONS) throw new Error(`unexpected embedding size ${vector.length}`)
  return vector
}

/** pgvector text form, safe to pass as an RPC argument. */
export const toVectorLiteral = (vector: readonly number[]): string => `[${vector.join(',')}]`
