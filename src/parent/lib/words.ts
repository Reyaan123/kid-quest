/**
 * Spelling word list (PRODUCT P10.1, critique M7). Real school lists arrive as "Week 14 spelling
 * words:" followed by "1. because" lines: numbering and headings are dropped, not reported as
 * errors. Servers with the features 'word_case' and 'word_multiword' (API.md 14.4) keep capitals
 * ("Wednesday") and two-word items ("ice cream"); older ones store lowercase single words, so there
 * capitals are folded and two-word items are listed as "not added yet". Pure.
 */
export const MAX_WORDS = 30
const WORD_RE = /^[a-z][a-z'-]{1,19}$/
/** API.md 14.4: one or two words, letters with ' and - inside, starting and ending with a letter, 2..30 characters. */
const PART = "[A-Za-z](?:[A-Za-z'-]*[A-Za-z])?"
const WORD_RE_2 = new RegExp(`^${PART}(?: ${PART})?$`)

export interface WordRules {
  /** Capitals are kept (feature 'word_case'). */
  readonly caps: boolean
  /** Two-word items are allowed (feature 'word_multiword'). */
  readonly multi: boolean
}

export const OLD_WORD_RULES: WordRules = { caps: false, multi: false }

export const wordRulesFor = (features: readonly string[]): WordRules => ({ caps: features.includes('word_case'), multi: features.includes('word_multiword') })

export interface ParsedWords {
  /** Lowercased, trimmed, deduplicated, valid, at most 30 (in typed order). */
  readonly words: readonly string[]
  /** What can't be saved (as typed, deduplicated): symbols, digits, single letters. */
  readonly invalid: readonly string[]
  /** Two-word items ("ice cream") the database can't store yet. */
  readonly multi: readonly string[]
  /** Numbering and headings that were skipped ("1.", "Week 14 spelling words:"). */
  readonly skipped: number
  /** Lines that read as sentences ("Test on Friday!"), left out whole instead of split into words (critique M13). */
  readonly sentences: readonly string[]
  /** Valid words beyond the 30-word limit. */
  readonly overflow: number
}

const MARKER = /^\s*(?:\d+\s*[.)\]:-]|[-•*–·])\s*/
const HEADING = /:\s*$|\bspelling\b|\bweek\s*\d+\b|\bwords?\s*(?:for|list)\b/i

/** Little words that make a line a sentence rather than a list of spelling words. */
const GLUE = new Set(['a', 'an', 'the', 'on', 'in', 'at', 'to', 'for', 'of', 'is', 'are', 'and', 'or', 'by', 'be', 'will', 'your', 'this', 'next', 'please', 'study', 'test', 'quiz', 'due'])

/**
 * A line of three or more words is a note, not words, when it has sentence punctuation or reads
 * like a sentence ("Test on Friday!", "Study these for the quiz"). A plain run of words ("cat dog
 * fish") is still a list (critique M13).
 */
export function isSentence(line: string): boolean {
  const words = line.trim().split(/\s+/)
  if (words.length < 3) return false
  if (/^[A-Z].*[.!?]$/.test(line.trim())) return true
  const glue = words.filter((w) => GLUE.has(w.toLowerCase().replace(/[^a-z]/g, ''))).length
  // All glue ("the and to", "a to in") is a sight-word list, not a note.
  return glue >= 1 && glue < words.length && glue / words.length >= 0.25
}

/** Splits on new lines, commas and semicolons; a line of 3+ space-separated words is split too, unless it is a sentence. */
function items(text: string): { items: string[]; skipped: number; sentences: string[] } {
  let skipped = 0
  const sentences: string[] = []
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
    const body = line.replace(MARKER, '').trim()
    if (!line.includes(',') && isSentence(body)) {
      sentences.push(body)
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
  return { items: out, skipped, sentences }
}

function validWord(w: string, rules: WordRules): boolean {
  if (!rules.caps && !rules.multi) return WORD_RE.test(w)
  return w.length >= 2 && w.length <= 30 && WORD_RE_2.test(w) && (rules.multi || !w.includes(' ')) && (rules.caps || w === w.toLowerCase())
}

export function parseWords(text: string, rules: WordRules = OLD_WORD_RULES): ParsedWords {
  const parsed = items(text)
  const words: string[] = []
  const invalid: string[] = []
  const multi: string[] = []
  let overflow = 0
  for (const item of parsed.items) {
    const raw = item.replace(/\s+/g, ' ')
    if (raw.includes(' ') && !rules.multi) {
      if (!multi.includes(raw)) multi.push(raw)
      continue
    }
    const w = rules.caps ? raw : raw.toLowerCase()
    if (!validWord(w, rules)) {
      if (!invalid.includes(raw)) invalid.push(raw)
      continue
    }
    // Distinct ignoring case, like the database: "Friend" and "friend" are one word.
    if (words.some((x) => x.toLowerCase() === w.toLowerCase())) continue
    if (words.length >= MAX_WORDS) overflow++
    else words.push(w)
  }
  return { words, invalid, multi, skipped: parsed.skipped, sentences: parsed.sentences, overflow }
}

/** DESIGN 3.2: These weren't added: "don't!", "x". Use letters only. */
export function invalidLine(invalid: readonly string[], rules: WordRules = OLD_WORD_RULES): string {
  const list = invalid
    .slice(0, 6)
    .map((w) => `“${w.slice(0, 24)}”`)
    .join(', ')
  const more = invalid.length > 6 ? ` and ${invalid.length - 6} more` : ''
  const how = rules.multi ? 'Use letters only: one or two words, 2 to 30 letters.' : 'Use letters only, 2 to 20 of them.'
  return `These weren’t added: ${list}${more}. ${how}`
}

export function multiLine(multi: readonly string[]): string {
  const list = multi.slice(0, 4).map((w) => `“${w}”`).join(', ')
  return `Two-word items can’t be practiced yet, so ${list} ${multi.length === 1 ? 'wasn’t' : 'weren’t'} added. Add the words one by one if you like.`
}

/** True when the list as saved differs from what was typed (so the preview is worth showing). */
export function differsFromTyped(text: string, p: ParsedWords): boolean {
  const typed = text
    .split(/[\n,;]+/)
    .map((t) => t.trim())
    .filter(Boolean)
  return p.invalid.length > 0 || p.multi.length > 0 || p.skipped > 0 || p.sentences.length > 0 || typed.length !== p.words.length || typed.some((t, i) => t !== p.words[i])
}

export const sameWords = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((w, i) => w === b[i])
