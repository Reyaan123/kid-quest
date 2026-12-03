/**
 * Shapes of the curated practice banks (PRODUCT 14). Pure data, no DOM.
 * Every wrong answer is one a real child would give; every item explains itself in one line.
 */
export type Band = 1 | 2 | 3

/** Three hand-picked wrong answers. */
export type Wrong3 = readonly [string, string, string]

/**
 * A spelling word. `wrong` holds three hand-written misspellings from real error types
 * (vowel teams, silent letters, doubled consonants, schwa, -tion/-sion, ie/ei).
 * For band 1 sight words `wrong` holds visually similar real-or-near words (was: saw, wos, waz).
 * `sentence` uses the word once, in lowercase as written (≤ 10 words), for context and read-aloud.
 */
export interface SpellingEntry {
  readonly word: string
  readonly wrong: Wrong3
  readonly sentence: string
}

export type MeaningSkill =
  | 'words.rhyme'
  | 'words.plural'
  | 'words.synonym'
  | 'words.antonym'
  | 'words.homophone'
  | 'words.prefix'
  | 'words.context'

/** A word-meaning item. `sentence` (optional) is shown under the prompt as an example in context. */
export interface MeaningItem {
  readonly skill: MeaningSkill
  readonly prompt: string
  readonly sentence?: string
  readonly answer: string
  readonly wrong: Wrong3
  /** One concrete line, ≤ 120 characters. */
  readonly explain: string
}

export type ReadingSkill = 'read.detail' | 'read.sequence' | 'read.feel' | 'read.infer' | 'read.vocab' | 'read.main' | 'read.fact'

export interface ReadingQuestion {
  readonly skill: ReadingSkill
  readonly prompt: string
  readonly answer: string
  readonly wrong: Wrong3
  /** Points back to the text, ≤ 120 characters. */
  readonly explain: string
}

export interface Passage {
  /** Stable id, e.g. "r2-beans". A passage does not come back until the rest of the band has been read. */
  readonly id: string
  readonly title: string
  readonly kind: 'story' | 'nonfiction'
  readonly text: string
  readonly questions: readonly ReadingQuestion[]
}

/** If-then reasoning (band 3). */
export interface DeduceItem {
  readonly prompt: string
  readonly answer: string
  readonly wrong: Wrong3
  readonly explain: string
  /** Lowest level (inside band 3) that gets this item. */
  readonly level: 1 | 2 | 3
}

/** A generated word problem. Numbers only; the caller builds choices from `wrong`. */
export interface WordProblem {
  readonly prompt: string
  readonly answer: number
  /** Misconception answers: wrong operation, only the first step, a number from the story. */
  readonly wrong: readonly number[]
  readonly explain: string
  /** The final equation for the "Right: …" line, e.g. "45 − 12 = 33". */
  readonly restate: string
}
