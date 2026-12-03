/** Misspellings for the parent's word list (PRODUCT 10, 14.4): real error types, never a real bank word. */
import type { Rng } from '../types'
import { isListWord } from '../listWord'
import { isBlocked } from './language'
import { int, mix, one } from './util'

const VOWELS = 'aeiou'

function rawMisspell(rng: Rng, word: string, i: number): string {
  const kind = int(rng, 0, 3)
  // Never swap the first two letters ("epncil"): children keep the first letter right.
  if (kind === 0 && i > 0 && i < word.length - 1) return word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2)
  if (kind === 1 && i > 0 && word.length > 3) return word.slice(0, i) + word.slice(i + 1)
  if (kind === 2) return word.slice(0, i + 1) + word[i] + word.slice(i + 1)
  const vowelAt = [...word].findIndex((c, idx) => idx >= i && VOWELS.includes(c))
  if (vowelAt === -1) return word + 'e'
  const current = word[vowelAt] as string
  const swapped = one(rng, [...VOWELS].filter((v) => v !== current))
  return word.slice(0, vowelAt) + swapped + word.slice(vowelAt + 1)
}

/** One plausible misspelling: swap, drop, double or vowel-swap a letter. Never returns `word`. */
export function misspell(rng: Rng, word: string): string {
  const i = int(rng, 0, word.length - 1)
  const attempt = rawMisspell(rng, word, i)
  // Swapping a double letter ("zz") changes nothing; doubling always does.
  return attempt === word ? word.slice(0, i + 1) + word[i] + word.slice(i + 1) : attempt
}

/** Spelling-pattern swaps children really make, tried before random slips. */
const RULES: readonly (readonly [RegExp, string])[] = [
  [/ai/, 'ay'],
  [/ay/, 'ai'],
  [/ee/, 'ea'],
  [/ea/, 'ee'],
  [/ie/, 'ei'],
  [/ei/, 'ie'],
  [/ou/, 'ow'],
  [/ow/, 'ou'],
  [/oa/, 'o'],
  [/^kn/, 'n'],
  [/^wr/, 'r'],
  [/mb$/, 'm'],
  [/igh/, 'ite'],
  [/tion$/, 'shun'],
  [/tion$/, 'sion'],
  [/sion$/, 'tion'],
  [/ph/, 'f'],
  [/ck/, 'k'],
  [/c([ei])/, 's$1'],
  [/([bcdfglmnprst])\1/, '$1'],
  [/([aeiou])([bdgmnpt])(e[rd]|y|le)$/, '$1$2$2$3'],
  [/le$/, 'el'],
  [/y$/, 'ey'],
  [/er$/, 'ur'],
]

export function ruleMisspellings(word: string): string[] {
  const out: string[] = []
  for (const [re, to] of RULES) {
    if (!re.test(word)) continue
    const next = word.replace(re, to)
    if (next !== word && !out.includes(next)) out.push(next)
  }
  return out
}

/** Three misspellings of one lowercase word (pattern swaps first, then single-letter slips). */
function wordMisspellings(rng: Rng, word: string, realWords: ReadonlySet<string>): string[] {
  const ok = (w: string, taken: readonly string[]): boolean =>
    w !== word && w.length >= 2 && !realWords.has(w) && !isBlocked(w) && !taken.includes(w) && /^[a-z'-]+$/.test(w)
  const out: string[] = []
  for (const w of mix(rng, ruleMisspellings(word))) if (out.length < 2 && ok(w, out)) out.push(w)
  for (let guard = 0; out.length < 3 && guard < 80; guard++) {
    const w = misspell(rng, word)
    if (ok(w, out)) out.push(w)
  }
  for (let n = 1; out.length < 3 && n <= 8; n++) {
    const w = `${word}${'e'.repeat(n)}`
    if (ok(w, out)) out.push(w)
  }
  return out
}

/**
 * Give a lowercase misspelling the capitals of the word as typed. All caps stays all caps; otherwise the
 * letters that line up with the typed word from the front or the back take its case ("Wednesday" ->
 * "Wensday", "McKenzie" -> "MKenzie"), and anything in between stays lowercase.
 */
export function matchCase(typed: string, wrong: string): string {
  if (typed.length > 1 && typed === typed.toUpperCase() && /[A-Z]/.test(typed)) return wrong.toUpperCase()
  const lower = typed.toLowerCase()
  let front = 0
  while (front < wrong.length && front < typed.length && wrong[front] === lower[front]) front++
  let back = 0
  while (back < wrong.length - front && back < typed.length - front && wrong[wrong.length - 1 - back] === lower[typed.length - 1 - back]) back++
  const capital = typed[0] !== undefined && typed[0] !== lower[0]
  return [...wrong]
    .map((c, i) => {
      // A capital first letter stays capital even when the slip changed that letter ("Knife" -> "Nife").
      if (i === 0 && capital) return c.toUpperCase()
      if (i < front) return typed[i] as string
      if (i >= wrong.length - back) return typed[typed.length - (wrong.length - i)] as string
      return c
    })
    .join('')
}

/**
 * Three misspellings of a word-list entry (API 14.4: capitals kept, one or two words). Pattern swaps
 * first (vowel teams, silent letters, doubles), then single-letter slips; anything in `realWords` is
 * skipped so a wrong choice is never a real word. A two-word entry ("ice cream") misspells the longer
 * word and keeps the other as typed; when both words are long enough, one choice misspells the other
 * word instead. Each choice keeps the typed capitals, so case never gives the answer away, and no
 * choice equals the word ignoring case.
 */
export function listMisspellings(rng: Rng, word: string, realWords: ReadonlySet<string>): string[] {
  const parts = word.trim().split(/\s+/)
  const swap = (at: number, wrong: string): string => parts.map((p, i) => (i === at ? matchCase(p, wrong) : p)).join(' ')
  if (parts.length < 2) return wordMisspellings(rng, word.trim().toLowerCase(), realWords).map((w) => matchCase(word.trim(), w))
  const [a = '', b = ''] = parts
  const main = b.length > a.length ? 1 : 0
  const other = 1 - main
  const out = wordMisspellings(rng, (parts[main] as string).toLowerCase(), realWords).map((w) => swap(main, w))
  if ((parts[other] as string).length >= 3) {
    const alt = wordMisspellings(rng, (parts[other] as string).toLowerCase(), realWords)[0]
    if (alt && out.length === 3) out[2] = swap(other, alt)
  }
  return out
}

/** The parent's list as typed (capitals and two-word items kept), deduplicated ignoring case, limited to valid entries. */
export function usableListWords(list: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of list) {
    const w = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : ''
    if (!isListWord(w) || seen.has(w.toLowerCase())) continue
    seen.add(w.toLowerCase())
    out.push(w)
  }
  return out
}

/** "friend" → "f-r-i-e-n-d", "ice cream" → "i-c-e, c-r-e-a-m" for the explanation line. */
export const spelledOut = (word: string): string =>
  word
    .trim()
    .split(/\s+/)
    .map((w) => [...w].join('-'))
    .join(', ')
