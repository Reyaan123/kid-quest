/** Misspellings for the parent's word list (PRODUCT 10, 14.4): real error types, never a real bank word. */
import type { Rng } from '../types'
import { isListWord } from '../listWord'
import { COMMON_WORDS } from './commonWords'
import { isBlocked } from './language'
import { mix, one } from './util'

const VOWELS = 'aeiou'
/** Consonants English really doubles, and only after a short vowel. */
const DOUBLED = 'bdfglmnprstz'
/** Vowels a child swaps for the one it sounds like (never the first letter of the word). */
const VOWEL_NEIGHBOURS: Readonly<Record<string, string>> = { a: 'eo', e: 'ai', i: 'ey', o: 'ua', u: 'oa', y: 'ie' }
/** Sound-alike consonant swaps: c/k/s and f/ph. */
const SOUND_SWAPS: readonly (readonly [RegExp, string])[] = [
  [/c(?=[aou])/, 'k'],
  [/k(?=[ie])/, 'c'],
  [/c(?=[ei])/, 's'],
  [/s(?=e)/, 'c'],
  [/ph/, 'f'],
  [/f/, 'ph'],
  [/z/, 's'],
]

/** Spelling-pattern swaps children really make, tried before letter slips. */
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
  [/([bcdfglmnprst])/, '$1'],
  [/([aeiou])([bdgmnpt])(e[rd]|y|le)$/, '$1$2$2$3'],
  [/le$/, 'el'],
  [/y$/, 'ey'],
  [/er$/, 'ur'],
  [/e$/, ''],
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

/** Letters English never doubles (or never at the start), so a doubled one is a free elimination. */
function hasImpossibleDouble(word: string, typed: string): boolean {
  if (word[0] === word[1] && typed[0] !== typed[1]) return true
  for (let i = 1; i < word.length; i++) {
    if (word[i] !== word[i - 1]) continue
    const pair = (word[i] as string) + (word[i] as string)
    if (typed.includes(pair)) continue
    if (!DOUBLED.includes(word[i] as string)) return true
    if (i === word.length - 1 && !'lsfz'.includes(word[i] as string)) return true
    if (word[i + 1] === word[i]) return true
  }
  return false
}

/** Plausible single-letter slips: dropped or added double, dropped silent e, vowel and c/k/s swaps. */
function slipMisspellings(word: string): string[] {
  const out: string[] = []
  const add = (w: string): void => {
    if (w !== word && !out.includes(w)) out.push(w)
  }
  for (let i = 1; i < word.length; i++) {
    const c = word[i] as string
    // Add a double after a vowel, inside the word ("plannet", "lessen").
    if (DOUBLED.includes(c) && VOWELS.includes(word[i - 1] as string) && VOWELS.includes(word[i + 1] ?? '')) add(word.slice(0, i + 1) + c + word.slice(i + 1))
    // Drop one of a vowel pair.
    if (VOWELS.includes(c) && word[i - 1] === c) add(word.slice(0, i) + word.slice(i + 1))
    // Swap a vowel for one it sounds like.
    if (VOWELS.includes(c) || c === 'y') for (const v of VOWEL_NEIGHBOURS[c] ?? '') add(word.slice(0, i) + v + word.slice(i + 1))
  }
  for (const [re, to] of SOUND_SWAPS) if (re.test(word.slice(1))) add(word[0] + word.slice(1).replace(re, to))
  if (word.length > 4 && word.endsWith('e')) add(word.slice(0, -1))
  return out
}

/** Last resort for very short words: vary the last vowel, then add a letter English can end on. */
function emergencyVowels(word: string): string[] {
  const out: string[] = []
  for (let i = word.length - 1; i > 0; i--) if (VOWELS.includes(word[i] as string)) for (const v of VOWELS) out.push(word.slice(0, i) + v + word.slice(i + 1))
  return out
}
const EMERGENCY_TAILS: readonly string[] = ['e', 'y', 'h', 'a', 'er']

/** One plausible misspelling of `word`, or `word` itself when no safe slip exists. */
export function misspell(rng: Rng, word: string): string {
  const slips = slipMisspellings(word).filter((w) => !hasImpossibleDouble(w, word))
  return slips.length > 0 ? one(rng, slips) : word
}

/** Three misspellings of one lowercase word (pattern swaps first, then plausible letter slips). */
function wordMisspellings(rng: Rng, word: string, realWords: ReadonlySet<string>, avoid: ReadonlySet<string>): string[] {
  const ok = (w: string, taken: readonly string[]): boolean =>
    w !== word &&
    w.length >= 2 &&
    /^[a-z'-]+$/.test(w) &&
    /[aeiouy]/.test(w) &&
    !realWords.has(w) &&
    !COMMON_WORDS.has(w) &&
    !avoid.has(w) &&
    !isBlocked(w) &&
    !taken.includes(w) &&
    !hasImpossibleDouble(w, word)
  const out: string[] = []
  const take = (candidates: readonly string[], limit: number): void => {
    for (const w of mix(rng, candidates)) if (out.length < limit && ok(w, out)) out.push(w)
  }
  take(ruleMisspellings(word), 2)
  take(slipMisspellings(word), 3)
  take(ruleMisspellings(word), 3)
  take(emergencyVowels(word), 3)
  take(EMERGENCY_TAILS.map((t) => word + t), 3)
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
export function listMisspellings(rng: Rng, word: string, realWords: ReadonlySet<string>, avoid: ReadonlySet<string> = new Set()): string[] {
  const parts = word.trim().split(/\s+/)
  const swap = (at: number, wrong: string): string => parts.map((p, i) => (i === at ? matchCase(p, wrong) : p)).join(' ')
  if (parts.length < 2) return wordMisspellings(rng, word.trim().toLowerCase(), realWords, avoid).map((w) => matchCase(word.trim(), w))
  const [a = '', b = ''] = parts
  const main = b.length > a.length ? 1 : 0
  const other = 1 - main
  const out = wordMisspellings(rng, (parts[main] as string).toLowerCase(), realWords, avoid).map((w) => swap(main, w))
  if ((parts[other] as string).length >= 3) {
    const alt = wordMisspellings(rng, (parts[other] as string).toLowerCase(), realWords, avoid)[0]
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
