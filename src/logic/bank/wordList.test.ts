/** Word lists with capitals and two-word items (API 14.4, BACKEND-TODO item 4). */
import { describe, expect, test } from 'vitest'
import { isListWord, sameListWord } from '../listWord'
import { seededRng } from '../testing'
import { makeSet } from './select'
import { listMisspellings, matchCase, spelledOut, usableListWords } from './wordList'
import { listQuestion, REAL_WORDS } from './words'

describe('the list-word rule (mirrors valid_word_list)', () => {
  test('accepts capitals, two words, apostrophes and hyphens inside', () => {
    for (const w of ['Wednesday', 'ice cream', 'New York', "don't", 'x-ray', 'USA', 'go', 'a lot', 'Mother-in-law']) expect(isListWord(w), w).toBe(true)
  })
  test('still accepts everything the old rule did', () => {
    for (const w of ['friend', "can't", 'well-'] ) expect(isListWord(w), w).toBe(true)
  })
  test('refuses three words, double spaces, space next to punctuation, digits, edges and length', () => {
    for (const w of ['ice cream cone', 'ice  cream', "rock 'n", 'ice -cream', 'Room 101', ' ice', 'ice ', '-ice', 'a', 'x'.repeat(31), '', 42])
      expect(isListWord(w), String(w)).toBe(false)
  })
  test('compares ignoring case', () => {
    expect(sameListWord('Wednesday', 'wednesday')).toBe(true)
    expect(sameListWord('ice cream', 'Ice Cream')).toBe(true)
    expect(sameListWord('ice cream', 'icecream')).toBe(false)
  })
})

describe('usableListWords', () => {
  test('keeps the word as typed and drops a case-only duplicate', () => {
    expect(usableListWords(['Wednesday', 'wednesday', 'ice cream', 'Ice Cream', 'ice cream cone', '  New   York '])).toEqual(['Wednesday', 'ice cream', 'New York'])
  })
})

describe('misspellings of list words', () => {
  const rng = seededRng(7)
  test('keep the typed capitals and never equal the word ignoring case', () => {
    for (let round = 0; round < 40; round++)
      for (const word of ['Wednesday', 'February', 'Knife', 'Paris', 'USA', 'McKenzie']) {
        const wrong = listMisspellings(rng, word, REAL_WORDS)
        expect(wrong, word).toHaveLength(3)
        expect(new Set(wrong.map((w) => w.toLowerCase())).size, word).toBe(3)
        for (const w of wrong) {
          expect(w.toLowerCase(), `${word} -> ${w}`).not.toBe(word.toLowerCase())
          // Case never gives the answer away: a capitalised word only gets capitalised misspellings.
          expect(w[0], `${word} -> ${w}`).toBe(w[0]?.toUpperCase())
          if (word === 'USA') expect(w).toBe(w.toUpperCase())
        }
      }
  })
  test('of a two-word item change one word and keep the other as typed', () => {
    for (let round = 0; round < 40; round++)
      for (const word of ['ice cream', 'New York', 'a lot', 'hot dog']) {
        const wrong = listMisspellings(rng, word, REAL_WORDS)
        expect(wrong, word).toHaveLength(3)
        expect(new Set(wrong.map((w) => w.toLowerCase())).size, word).toBe(3)
        const [a, b] = word.split(' ')
        for (const w of wrong) {
          const parts = w.split(' ')
          expect(parts, `${word} -> ${w}`).toHaveLength(2)
          expect(parts[0] === a || parts[1] === b, `${word} -> ${w}`).toBe(true)
          expect(w.toLowerCase()).not.toBe(word.toLowerCase())
        }
      }
  })
  test('matchCase lines the letters up from both ends', () => {
    expect(matchCase('Wednesday', 'wensday')).toBe('Wensday')
    expect(matchCase('McKenzie', 'mkenzie')).toBe('MKenzie')
    expect(matchCase('Knife', 'nife')).toBe('Nife')
    expect(matchCase('USA', 'usaa')).toBe('USAA')
    expect(matchCase('ice', 'ise')).toBe('ise')
  })
  test('spelledOut separates the words', () => {
    expect(spelledOut('ice cream')).toBe('i-c-e, c-r-e-a-m')
    expect(spelledOut('Paris')).toBe('P-a-r-i-s')
  })
})

describe('list questions', () => {
  test('show and speak the word as typed', () => {
    const q = listQuestion(seededRng(2), 'ice cream', 2)
    expect(q.answer).toBe('ice cream')
    expect(q.choices).toContain('ice cream')
    expect(q.choices).toHaveLength(4)
    expect(q.speak).toBe('ice cream. ice cream.')
    expect(q.explain).toBe('‘ice cream’ is spelled i-c-e, c-r-e-a-m.')
    expect(q.choices.indexOf(q.answer)).toBeGreaterThanOrEqual(0)
  })
  test('a Words set uses capitalised and two-word list items', () => {
    const set = makeSet({ subject: 'spelling', band: 2, count: 5, rng: seededRng(4), wordList: ['Wednesday', 'ice cream', 'wednesday'] })
    const list = set.filter((q) => q.fromList).map((q) => q.answer)
    expect(list.sort()).toEqual(['Wednesday', 'ice cream'])
  })
})
