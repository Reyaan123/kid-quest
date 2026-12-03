/** Misspellings for the parent's word list (PRODUCT 10, 14.4): real error types, never a real bank word. */
import type { Rng } from '../types'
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

/**
 * Three misspellings of `word`: pattern swaps first (vowel teams, silent letters, doubles),
 * then single-letter slips. Anything in `realWords` is skipped so a wrong choice is never a real word.
 */
export function listMisspellings(rng: Rng, word: string, realWords: ReadonlySet<string>): string[] {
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

/** Word-list entries the misspelling rules can handle: lowercase letters, apostrophe or hyphen, 2–20 long. */
export const LIST_WORD = /^[a-z][a-z'-]{1,19}$/

/** The parent's list, lowercased, deduplicated and limited to words the generator can handle. */
export function usableListWords(list: readonly string[]): string[] {
  return [...new Set(list.map((w) => (typeof w === 'string' ? w.trim().toLowerCase() : '')).filter((w) => LIST_WORD.test(w)))]
}

/** "friend" → "f-r-i-e-n-d" for the explanation line. */
export const spelledOut = (word: string): string => [...word].join('-')
