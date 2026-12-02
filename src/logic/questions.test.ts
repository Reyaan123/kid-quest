import { describe, expect, test } from 'vitest'
import { makeQuest, misspell, numberChoices, pick, shuffle } from './questions'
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

describe('misspell', () => {
  test('always returns a different word', () => {
    const rng = seededRng(9)
    for (let i = 0; i < 500; i++) {
      const word = ['apple', 'tiger', 'rhythm', 'pizza'][i % 4] as string
      expect(misspell(rng, word)).not.toBe(word)
    }
  })
})

describe('makeQuest', () => {
  test.each(SUBJECTS.flatMap((s) => LEVELS.map((l) => [s, l] as const)))('%s band %i has the requested length and valid questions', (subject, band) => {
    const quest = makeQuest(subject, 7, band, seededRng(5 + band))
    expect(quest).toHaveLength(7)
    quest.forEach(expectWellFormed)
    quest.forEach((q) => expect(q.skill).toBeTruthy())
  })

  test('reading quests keep a passage’s questions together', () => {
    const quest = makeQuest('reading', 5, 2, seededRng(8))
    expect(quest[0]?.passageId).toBe(quest[1]?.passageId)
    expect(quest.every((q) => q.passage)).toBe(true)
  })
})
