import { describe, expect, test } from 'vitest'
import { makeMath, makePattern, makeQuest, makeSpelling, misspell, numberChoices, pick, shuffle } from './questions'
import { seededRng } from './testing'
import type { Difficulty, Question, Subject } from './types'

const SUBJECTS: Subject[] = ['math', 'spelling', 'reading', 'patterns']
const LEVELS: Difficulty[] = [1, 2, 3]

function expectWellFormed(q: Question) {
  expect(q.prompt.length).toBeGreaterThan(0)
  expect(q.choices).toContain(q.answer)
  expect(new Set(q.choices).size).toBe(q.choices.length)
  expect(q.choices.length).toBeGreaterThanOrEqual(3)
}

describe('shuffle and pick', () => {
  test('shuffle keeps every item and leaves the input untouched', () => {
    const input = [1, 2, 3, 4, 5]
    const out = shuffle(seededRng(1), input)
    expect(input).toEqual([1, 2, 3, 4, 5])
    expect([...out].sort()).toEqual(input)
  })

  test('pick throws on an empty list', () => {
    expect(() => pick(seededRng(1), [])).toThrow('empty')
  })
})

describe('numberChoices', () => {
  test('never offers negative numbers and always includes the answer', () => {
    for (let answer = 0; answer < 30; answer++) {
      const choices = numberChoices(seededRng(answer), answer).map(Number)
      expect(choices).toContain(answer)
      expect(choices.every((n) => n >= 0)).toBe(true)
      expect(new Set(choices).size).toBe(4)
    }
  })
})

describe('makeMath', () => {
  test.each(LEVELS)('level %i questions have the correct answer', (level) => {
    const rng = seededRng(level * 7)
    for (let i = 0; i < 200; i++) {
      const q = makeMath(rng, level)
      expectWellFormed(q)
      const [a, op, b] = q.prompt.replace(' = ?', '').split(' ')
      const x = Number(a)
      const y = Number(b)
      const expected = op === '+' ? x + y : op === '−' ? x - y : x * y
      expect(Number(q.answer)).toBe(expected)
      expect(expected).toBeGreaterThanOrEqual(0)
    }
  })

  test('level 1 sums stay within 10 and show apples', () => {
    const rng = seededRng(3)
    for (let i = 0; i < 100; i++) {
      const q = makeMath(rng, 1)
      expect(Number(q.answer)).toBeLessThanOrEqual(10)
      expect(q.visual).toBeDefined()
    }
  })
})

describe('spelling', () => {
  test('misspell always returns a different word', () => {
    const rng = seededRng(9)
    for (let i = 0; i < 500; i++) {
      const word = ['apple', 'tiger', 'rhythm', 'pizza'][i % 4] as string
      expect(misspell(rng, word)).not.toBe(word)
    }
  })

  test('makeSpelling offers the real word plus three misspellings', () => {
    const rng = seededRng(11)
    for (let i = 0; i < 200; i++) {
      const q = makeSpelling(rng)
      expectWellFormed(q)
      expect(q.choices).toHaveLength(4)
    }
  })
})

describe('makePattern', () => {
  test.each(LEVELS)('level %i patterns are well formed', (level) => {
    const rng = seededRng(level * 13)
    for (let i = 0; i < 200; i++) expectWellFormed(makePattern(rng, level))
  })

  test('number patterns step evenly', () => {
    const rng = seededRng(21)
    let checked = 0
    for (let i = 0; i < 200; i++) {
      const q = makePattern(rng, 3)
      if (!q.prompt.includes('number')) continue
      const nums = (q.visual ?? '').split(/\s+/).filter((t) => /^\d+$/.test(t)).map(Number)
      const step = (nums[1] as number) - (nums[0] as number)
      expect(Number(q.answer)).toBe((nums[3] as number) + step)
      checked++
    }
    expect(checked).toBeGreaterThan(0)
  })
})

describe('makeQuest', () => {
  test.each(SUBJECTS)('%s quest has the requested length and valid questions', (subject) => {
    const quest = makeQuest(subject, 7, 2, seededRng(5))
    expect(quest).toHaveLength(7)
    quest.forEach(expectWellFormed)
  })

  test('reading quests use different passages', () => {
    const quest = makeQuest('reading', 5, 1, seededRng(8))
    expect(new Set(quest.map((q) => q.passage)).size).toBe(5)
  })
})
