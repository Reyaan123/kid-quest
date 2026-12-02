/** Pure helpers for the teaching-materials library and search results. */
import { cleanText } from '../logic/sanitize'

export const MATERIAL_MAX_CHARS = 50_000
export const MATERIAL_TITLE_MAX = 120

export function cleanMaterial(title: string, content: string): { title: string; content: string } {
  return {
    title: cleanText(title, MATERIAL_TITLE_MAX),
    content: cleanText(content, MATERIAL_MAX_CHARS, true),
  }
}

/** A friendly error message, or null when the material can be saved. */
export function validateMaterial(title: string, content: string): string | null {
  if (!cleanText(title, MATERIAL_TITLE_MAX)) return 'Give the material a title.'
  const body = content.trim()
  if (body.length < 20) return 'Add some text first (at least a sentence or two).'
  if (body.length > MATERIAL_MAX_CHARS) return `That is too long. The limit is ${MATERIAL_MAX_CHARS.toLocaleString()} characters.`
  return null
}

export const isTextFile = (name: string): boolean => /\.(txt|md|markdown)$/i.test(name)

export function titleFromFileName(name: string): string {
  return cleanText(name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), MATERIAL_TITLE_MAX)
}

export interface Passage {
  readonly materialId: string
  readonly title: string
  readonly content: string
  readonly similarity: number
}

/** search-materials may answer with an array or {results|matches|chunks}. */
export function normalizeMatches(raw: unknown): Passage[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'object' && raw !== null
      ? ((raw as Record<string, unknown>).results ?? (raw as Record<string, unknown>).matches ?? (raw as Record<string, unknown>).chunks)
      : null
  if (!Array.isArray(list)) return []
  const out: Passage[] = []
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue
    const r = item as Record<string, unknown>
    const content = typeof r.content === 'string' ? r.content.trim() : ''
    if (!content) continue
    const sim = typeof r.similarity === 'number' && Number.isFinite(r.similarity) ? r.similarity : 0
    out.push({
      materialId: typeof r.material_id === 'string' ? r.material_id : '',
      title: cleanText(r.title, MATERIAL_TITLE_MAX) || 'Material',
      content,
      similarity: Math.min(1, Math.max(0, sim)),
    })
  }
  return out
}

export const similarityLabel = (similarity: number): string => `${Math.round(similarity * 100)}% match`

/** Keep only passages from the chosen materials (all of them when none are chosen). */
export function passagesFor(matches: readonly Passage[], selectedIds: readonly string[]): string[] {
  const chosen = new Set(selectedIds)
  return matches.filter((m) => chosen.size === 0 || chosen.has(m.materialId)).map((m) => m.content)
}

export function excerpt(text: string, max = 260): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`
}
