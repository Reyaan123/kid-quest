// Dependency-free text chunking (also unit-tested under Node).

export const CHUNK_SIZE = 800
export const CHUNK_OVERLAP = 150
export const MAX_CHUNKS = 120

/** Break one over-long run of text into pieces of at most `size` characters, preferring spaces. */
function hardSplit(text: string, size: number): string[] {
  const out: string[] = []
  let rest = text
  while (rest.length > size) {
    let cut = rest.lastIndexOf(' ', size)
    if (cut < size / 2) cut = size
    out.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest) out.push(rest)
  return out.filter(Boolean)
}

export function splitIntoSentences(text: string, size: number): string[] {
  const normalized = text.replace(/\r\n?/g, '\n').replace(/[ \t\f\v]+/g, ' ').replace(/\n{2,}/g, '\n\n').trim()
  if (!normalized) return []
  const parts = normalized.split(/(?<=[.!?])\s+|\n{2,}/)
  return parts.flatMap((p) => {
    const clean = p.replace(/\s*\n\s*/g, ' ').trim()
    if (!clean) return []
    return clean.length > size ? hardSplit(clean, size) : [clean]
  })
}

/**
 * Sentence-aware chunks of about `size` characters; each chunk starts with up to
 * `overlap` characters of the previous chunk's trailing sentences.
 */
export function chunkText(text: string, size = CHUNK_SIZE, overlap = CHUNK_OVERLAP, maxChunks = MAX_CHUNKS): string[] {
  const sentences = splitIntoSentences(text, size)
  const chunks: string[] = []
  let current: string[] = []
  let length = 0

  const flush = () => {
    if (current.length === 0) return
    chunks.push(current.join(' '))
    // Carry a tail of whole sentences, always leaving at least one sentence behind so we progress.
    const tail: string[] = []
    let tailLength = 0
    for (let i = current.length - 1; i > 0; i--) {
      const next = tailLength + current[i].length + (tail.length ? 1 : 0)
      if (next > overlap) break
      tail.unshift(current[i])
      tailLength = next
    }
    current = tail
    length = tailLength
  }

  for (const sentence of sentences) {
    const added = sentence.length + (current.length ? 1 : 0)
    if (current.length > 0 && length + added > size) flush()
    if (current.length > 0 && length + sentence.length + 1 > size) {
      // The carried overlap plus this sentence is still too big: drop the overlap.
      current = []
      length = 0
    }
    current.push(sentence)
    length += sentence.length + (current.length > 1 ? 1 : 0)
    if (chunks.length >= maxChunks) break
  }
  if (current.length > 0 && chunks.length < maxChunks) {
    const joined = current.join(' ')
    // Skip a final chunk that is only overlap already present in the previous chunk.
    if (chunks.length === 0 || !chunks[chunks.length - 1].endsWith(joined)) chunks.push(joined)
  }
  return chunks.slice(0, maxChunks)
}
