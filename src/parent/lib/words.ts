/**
 * Spelling word list (PRODUCT P10.1, critique M7). Real school lists arrive as "Week 14 spelling
 * words:" followed by "1. because" lines: numbering and headings are dropped, not reported as
 * errors. The database stores lowercase single words (BACKEND-TODO 4), so capitals are folded
 * and two-word items are listed as "not added yet". Pure.
 */
export const MAX_WORDS = 30
const WORD_RE = /^[a-z][a-z'-]{1,19}$/

/** Flip when the database accepts capitals / two-word items (docs/overhaul/BACKEND-TODO.md 4). */
export const CASE_SUPPORTED = false
export const MULTIWORD_SUPPORTED = false

export interface ParsedWords {
  /** Lowercased, trimmed, deduplicated, valid, at most 30 (in typed order). */
  readonly words: readonly string[]
  /** What can't be saved (as typed, deduplicated): symbols, digits, single letters. */
  readonly invalid: readonly string[]
  /** Two-word items ("ice cream") the database can't store yet. */
  readonly multi: readonly string[]
  /** Numbering and headings that were skipped ("1.", "Week 14 spelling words:"). */
  readonly skipped: number
  /** Valid words beyond the 30-word limit. */
  readonly overflow: number
}

const MARKER = /^\s*(?:\d+\s*[.)\]:-]|[-•*–·])\s*/
const HEADING = /:\s*$|\bspelling\b|\bweek\s*\d+\b|\bwords?\s*(?:for|list)\b/i

/** Splits on new lines, commas and semicolons; a line of 3+ space-separated words is split too. */
function items(text: string): { items: string[]; skipped: number } {
  let skipped = 0
  const out: string[] = []
  for (const rawLine of text.replace(/[‘’]/g, "'").split(/\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    // A heading has a trailing colon or several words ("Week 14 spelling words"); "spelling" alone is a word.
    const words = line.replace(MARKER, '').trim().split(/\s+/).length
    if (HEADING.test(line) && !line.includes(',') && (/:\s*$/.test(line) || words >= 2)) {
      skipped++
      continue
    }
    for (const part of line.split(/[,;\t]+/)) {
      const cleaned = part.replace(MARKER, '').trim()
      if (cleaned !== part.trim()) skipped += cleaned ? 0 : 1
      if (!cleaned) continue
      const words = cleaned.split(/\s+/)
      if (words.length >= 3) out.push(...words)
      else out.push(cleaned)
    }
  }
  return { items: out, skipped }
}

export function parseWords(text: string): ParsedWords {
  const parsed = items(text)
  const words: string[] = []
  const invalid: string[] = []
  const multi: string[] = []
  let overflow = 0
  for (const raw of parsed.items) {
    if (/\s/.test(raw)) {
      if (!multi.includes(raw)) multi.push(raw)
      continue
    }
    const w = raw.toLowerCase()
    if (!WORD_RE.test(w)) {
      if (!invalid.includes(raw)) invalid.push(raw)
      continue
    }
    if (words.includes(w)) continue
    if (words.length >= MAX_WORDS) overflow++
    else words.push(w)
  }
  return { words, invalid, multi, skipped: parsed.skipped, overflow }
}

/** DESIGN 3.2: These weren't added: "don't!", "x". Use letters only. */
export function invalidLine(invalid: readonly string[]): string {
  const list = invalid
    .slice(0, 6)
    .map((w) => `“${w.slice(0, 24)}”`)
    .join(', ')
  const more = invalid.length > 6 ? ` and ${invalid.length - 6} more` : ''
  return `These weren’t added: ${list}${more}. Use letters only, 2 to 20 of them.`
}

export function multiLine(multi: readonly string[]): string {
  const list = multi.slice(0, 4).map((w) => `“${w}”`).join(', ')
  return `Two-word items can’t be practised yet, so ${list} ${multi.length === 1 ? 'wasn’t' : 'weren’t'} added. Add the words one by one if you like.`
}

/** True when the list as saved differs from what was typed (so the preview is worth showing). */
export function differsFromTyped(text: string, p: ParsedWords): boolean {
  const typed = text
    .split(/[\n,;]+/)
    .map((t) => t.trim())
    .filter(Boolean)
  return p.invalid.length > 0 || p.multi.length > 0 || p.skipped > 0 || typed.length !== p.words.length || typed.some((t, i) => t !== p.words[i])
}

export const sameWords = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((w, i) => w === b[i])
