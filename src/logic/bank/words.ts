/** Words: sight words, spelling in context, word meaning, and the parent's word list (PRODUCT 14.4). */
import type { Question, Rng } from '../types'
import { textItem } from './item'
import type { Generator, Level } from './math1'
import { MEANING_1 } from './meaning1'
import { MEANING_2 } from './meaning2'
import { MEANING_3 } from './meaning3'
import { SPELLING_1 } from './spelling1'
import { SPELLING_2 } from './spelling2'
import { SPELLING_3 } from './spelling3'
import type { MeaningItem, MeaningSkill, SpellingEntry } from './types'
import { isBlocked, soundsSame } from './language'
import { listMisspellings, spelledOut } from './wordList'
import { one } from './util'

export const BLANK = '___'

/** Every word the banks know, so generated misspellings are never real words. */
export const REAL_WORDS: ReadonlySet<string> = new Set([
  ...[SPELLING_1, SPELLING_2, SPELLING_3].flatMap((list) => list.map((e) => e.word)),
  ...[...MEANING_1, ...MEANING_2, ...MEANING_3].flatMap((m) => [m.answer, ...m.wrong]).filter((w) => /^[a-z]+$/.test(w)),
  ...SPELLING_1.flatMap((e) => e.wrong),
])

/** Replace the first whole-word use of `word` with a blank. */
export function blankOut(sentence: string, word: string): string {
  const re = new RegExp(`(^|[^A-Za-z])${word.replace(/[^a-z'-]/gi, '')}(?![A-Za-z])`, 'i')
  return re.test(sentence) ? sentence.replace(re, `$1${BLANK}`) : sentence
}

/** Short words at level 1, longer words as the level rises. */
function entryFor(rng: Rng, list: readonly SpellingEntry[], level: Level): SpellingEntry {
  const sorted = [...list].sort((a, b) => a.word.length - b.word.length || a.word.localeCompare(b.word))
  const third = Math.ceil(sorted.length / 3)
  const from = level === 1 ? 0 : level === 2 ? third : 2 * third
  return one(rng, sorted.slice(from, Math.min(sorted.length, from + third + Math.floor(third / 2))))
}

const quoted = (w: string): string => `‘${w}’`

function spellingQuestion(rng: Rng, e: SpellingEntry, skill: string, prompt: string, explain: string, level: Level): Question {
  // The word is heard, so a sound-alike (son for sun) or an unsafe word is never a wrong choice.
  const wrong = e.wrong.filter((w) => !soundsSame(w, e.word) && !isBlocked(w))
  return {
    ...textItem(rng, {
      skill,
      prompt,
      answer: e.word,
      wrong,
      explain,
      sentence: blankOut(e.sentence, e.word),
      speak: `${e.word}. ${e.sentence} ${e.word}.`,
      restate: quoted(e.word),
      level,
    }),
    autoSpeak: true,
  }
}

export const sight: Generator = (rng, level) => {
  const e = entryFor(rng, SPELLING_1, level)
  return spellingQuestion(rng, e, 'words.sight', 'Tap the word you hear.', `This word is ${quoted(e.word)}, spelled ${spelledOut(e.word)}.`, level)
}

const spell =
  (list: readonly SpellingEntry[]): Generator =>
  (rng, level) => {
    const e = entryFor(rng, list, level)
    return spellingQuestion(rng, e, 'words.spell', 'Which spelling is right?', `${quoted(e.word)} is spelled ${spelledOut(e.word)}.`, level)
  }

function meaningQuestion(rng: Rng, m: MeaningItem, level: Level): Question {
  return textItem(rng, {
    skill: m.skill,
    prompt: m.prompt,
    answer: m.answer,
    wrong: [...m.wrong],
    explain: m.explain,
    sentence: m.sentence,
    speak: m.sentence ? `${m.prompt} ${m.sentence.replace(BLANK, 'blank')}` : m.prompt,
    restate: /^[a-z]/.test(m.answer) ? quoted(m.answer) : m.answer,
    level,
  })
}

const meaning =
  (items: readonly MeaningItem[], skill: MeaningSkill): Generator =>
  (rng, level) =>
    meaningQuestion(rng, one(rng, items.filter((m) => m.skill === skill)), level)

/** A word from the parent's list as a spelling choice (labelled "From your word list"). */
export function listQuestion(rng: Rng, word: string, level: Level, otherListWords: ReadonlySet<string> = new Set()): Question {
  const wrong = listMisspellings(rng, word, REAL_WORDS, otherListWords)
  return {
    ...textItem(rng, {
      skill: 'words.list',
      prompt: 'Which spelling is right?',
      answer: word,
      wrong,
      explain: `${quoted(word)} is spelled ${spelledOut(word)}.`,
      speak: `${word}. ${word}.`,
      restate: quoted(word),
      level,
    }),
    autoSpeak: true,
    fromList: true,
  }
}

export const WORDS: Readonly<Record<1 | 2 | 3, Readonly<Record<string, Generator>>>> = {
  1: { 'words.sight': sight, 'words.rhyme': meaning(MEANING_1, 'words.rhyme') },
  2: {
    'words.spell': spell(SPELLING_2),
    'words.plural': meaning(MEANING_2, 'words.plural'),
    'words.synonym': meaning(MEANING_2, 'words.synonym'),
    'words.antonym': meaning(MEANING_2, 'words.antonym'),
    'words.homophone': meaning(MEANING_2, 'words.homophone'),
  },
  3: {
    'words.spell': spell(SPELLING_3),
    'words.synonym': meaning(MEANING_3, 'words.synonym'),
    'words.antonym': meaning(MEANING_3, 'words.antonym'),
    'words.homophone': meaning(MEANING_3, 'words.homophone'),
    'words.prefix': meaning(MEANING_3, 'words.prefix'),
    'words.context': meaning(MEANING_3, 'words.context'),
  },
}
