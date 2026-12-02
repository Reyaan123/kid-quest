/** Spelling word list (PRODUCT P10.1). Pure. */
export const MAX_WORDS = 30
const WORD_RE = /^[a-z][a-z'-]{1,19}$/

export interface ParsedWords {
  /** Lowercased, trimmed, deduplicated, valid, at most 30 (in typed order). */
  readonly words: readonly string[]
  /** What was typed but can't be saved (as typed, deduplicated). */
  readonly invalid: readonly string[]
  /** Valid words beyond the 30-word limit. */
  readonly overflow: number
}

/** Splits on commas, spaces and new lines; curly apostrophes become straight ones. */
export function parseWords(text: string): ParsedWords {
  const tokens = text
    .replace(/[‘’]/g, "'")
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean)
  const words: string[] = []
  const invalid: string[] = []
  let overflow = 0
  for (const raw of tokens) {
    const w = raw.toLowerCase()
    if (!WORD_RE.test(w)) {
      if (!invalid.includes(raw)) invalid.push(raw)
      continue
    }
    if (words.includes(w)) continue
    if (words.length >= MAX_WORDS) overflow++
    else words.push(w)
  }
  return { words, invalid, overflow }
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

export const sameWords = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((w, i) => w === b[i])
