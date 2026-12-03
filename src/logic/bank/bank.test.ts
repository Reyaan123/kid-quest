import { describe, expect, test } from 'vitest'
import { seededRng } from '../testing'
import type { Question, Subject } from '../types'
import { DEDUCE } from './deduce'
import { MEANING_1 } from './meaning1'
import { MEANING_2 } from './meaning2'
import { MEANING_3 } from './meaning3'
import { PASSAGES } from './reading'
import { generatorsFor, makeSet, nextLevel, planSkills, questionKey, recordAnswers, weakestSkill, type Band } from './select'
import { SKILL_HINTS, SKILL_NAMES, skillName } from './skills'
import { spokenMath } from './speech'
import { SPELLING_1 } from './spelling1'
import { SPELLING_2 } from './spelling2'
import { SPELLING_3 } from './spelling3'
import { WORD_1, WORD_2 } from './wordProblems'
import { listMisspellings } from './wordList'
import { REAL_WORDS } from './words'

const BANDS: Band[] = [1, 2, 3]
const LEVELS = [1, 2, 3] as const
const NO_ANGLES = /[<>]/

function checkQuestion(q: Question, where: string): void {
  expect(q.choices, where).toContain(q.answer)
  expect(new Set(q.choices).size, `${where}: distinct choices ${q.choices.join(' | ')}`).toBe(q.choices.length)
  expect(q.choices.length, `${where}: choice count`).toBeGreaterThanOrEqual(3)
  expect(q.choices.length).toBeLessThanOrEqual(4)
  expect(q.skill && SKILL_NAMES[q.skill], `${where}: skill ${q.skill}`).toBeTruthy()
  expect(q.explain, `${where}: explain`).toBeTruthy()
  expect((q.explain ?? '').length, `${where}: explain length "${q.explain}"`).toBeLessThanOrEqual(120)
  expect(q.prompt.length, `${where}: prompt length`).toBeLessThanOrEqual(170)
  for (const text of [q.prompt, q.answer, q.explain ?? '', q.sentence ?? '', ...q.choices]) {
    expect(NO_ANGLES.test(text), `${where}: angle bracket in "${text}"`).toBe(false)
    expect(text, where).not.toMatch(/NaN|undefined|Infinity/)
  }
  if (q.choices.every((c) => /^\d+$/.test(c))) expect(q.choices.every((c) => Number(c) >= 0)).toBe(true)
  if (q.shapes) expect(q.shapes).toHaveLength(q.choices.length)
}

/** Recompute "a op b = ?" prompts. */
function solve(prompt: string): number | null {
  const m = /^(\d+) ([+−×÷]) (\d+) = \?$/.exec(prompt)
  if (!m) return null
  const a = Number(m[1])
  const b = Number(m[3])
  return m[2] === '+' ? a + b : m[2] === '−' ? a - b : m[2] === '×' ? a * b : a / b
}

describe('generators', () => {
  const subjects: Subject[] = ['math', 'spelling', 'patterns']
  for (const subject of subjects)
    for (const band of BANDS)
      for (const [skill, gen] of Object.entries(generatorsFor(subject, band)))
        test(`${skill} (band ${band}) is well formed at every level`, () => {
          for (const level of LEVELS) {
            const rng = seededRng(band * 100 + level)
            for (let i = 0; i < 150; i++) {
              const q = gen(rng, level)
              checkQuestion(q, `${skill} L${level}`)
              expect(q.skill).toBe(skill === 'words.spell' ? 'words.spell' : skill)
              const expected = solve(q.prompt)
              if (expected !== null) expect(Number(q.answer), q.prompt).toBe(expected)
            }
          }
        })
})

describe('catalogue', () => {
  test('every skill has a parent name and an at-home hint of at most 120 characters', () => {
    for (const id of Object.keys(SKILL_NAMES)) {
      expect(SKILL_HINTS[id], id).toBeTruthy()
      expect((SKILL_HINTS[id] ?? '').length, id).toBeLessThanOrEqual(120)
    }
    expect(skillName('nope')).toBe('Other practice')
  })
  test('each band has a generator for every catalogue math skill of that band', () => {
    expect(Object.keys(generatorsFor('math', 1))).toHaveLength(8)
    expect(Object.keys(generatorsFor('math', 2))).toHaveLength(12)
    expect(Object.keys(generatorsFor('math', 3))).toHaveLength(9)
  })
})

describe('minimum bank sizes (PRODUCT 14.3)', () => {
  test('spelling words', () => {
    expect(SPELLING_1.length).toBeGreaterThanOrEqual(100)
    expect(SPELLING_2.length).toBeGreaterThanOrEqual(150)
    expect(SPELLING_3.length).toBeGreaterThanOrEqual(150)
  })
  test('meaning items', () => {
    expect(MEANING_1.length).toBeGreaterThanOrEqual(30)
    expect(MEANING_2.length).toBeGreaterThanOrEqual(80)
    expect(MEANING_3.length).toBeGreaterThanOrEqual(80)
  })
  test('passages', () => {
    expect(PASSAGES[1]).toHaveLength(24)
    expect(PASSAGES[2]).toHaveLength(24)
    expect(PASSAGES[3]).toHaveLength(24)
    expect(PASSAGES[1].every((p) => p.questions.length === 2)).toBe(true)
    expect(PASSAGES[2].every((p) => p.questions.length === 3)).toBe(true)
    expect(PASSAGES[3].every((p) => p.questions.length === 3)).toBe(true)
    expect(PASSAGES[3].filter((p) => p.kind === 'nonfiction').length).toBeGreaterThanOrEqual(12)
  })
  test('word problems and if-then items', () => {
    expect(WORD_1.length).toBeGreaterThanOrEqual(30)
    expect(WORD_2.length).toBeGreaterThanOrEqual(30)
    expect(DEDUCE.length).toBeGreaterThanOrEqual(40)
  })
})

describe('content rules', () => {
  test('spelling entries: distinct, the sentence uses the word, misspellings are not other bank words', () => {
    const all = [...SPELLING_1, ...SPELLING_2, ...SPELLING_3]
    expect(new Set(all.map((e) => e.word)).size).toBe(all.length)
    const bankWords = new Set(all.map((e) => e.word))
    for (const e of all) {
      expect(new RegExp(`\\b${e.word}\\b`, 'i').test(e.sentence), e.word).toBe(true)
      expect(new Set([e.word, ...e.wrong]).size, e.word).toBe(4)
    }
    for (const e of [...SPELLING_2, ...SPELLING_3]) for (const w of e.wrong) expect(bankWords.has(w), `${e.word}: ${w}`).toBe(false)
  })
  test('reading ids are unique and choices distinct', () => {
    const ids = BANDS.flatMap((b) => PASSAGES[b].map((p) => p.id))
    expect(new Set(ids).size).toBe(ids.length)
    for (const p of BANDS.flatMap((b) => PASSAGES[b]))
      for (const q of p.questions) {
        expect(new Set([q.answer, ...q.wrong].map((x) => x.toLowerCase())).size, `${p.id}: ${q.prompt}`).toBe(4)
        expect(q.explain.length).toBeLessThanOrEqual(120)
        expect(NO_ANGLES.test(p.text + q.prompt + q.answer + q.wrong.join(''))).toBe(false)
      }
  })
  test('deduce items have four distinct options', () => {
    for (const d of DEDUCE) expect(new Set([d.answer, ...d.wrong]).size, d.prompt).toBe(4)
  })
  test('word-list misspellings are never the word or a real bank word', () => {
    const rng = seededRng(3)
    for (const word of ['friend', 'knife', 'station', 'rain', 'happy', 'little', 'believe', "don't", 'x-ray']) {
      const wrong = listMisspellings(rng, word, REAL_WORDS)
      expect(wrong).toHaveLength(3)
      expect(new Set(wrong).size).toBe(3)
      for (const w of wrong) {
        expect(w).not.toBe(word)
        expect(REAL_WORDS.has(w)).toBe(false)
      }
    }
  })
})

describe('sets', () => {
  test('Words draws 60% from the word list when there is one, labelled as such', () => {
    const set = makeSet({ subject: 'spelling', band: 2, count: 5, rng: seededRng(4), wordList: ['planet', 'orbit', 'comet', 'gravity'] })
    expect(set).toHaveLength(5)
    expect(set.filter((q) => q.fromList)).toHaveLength(3)
    set.forEach((q, i) => checkQuestion(q, `list set ${i}`))
  })
  test('a short list never repeats a word', () => {
    const set = makeSet({ subject: 'spelling', band: 1, count: 8, rng: seededRng(4), wordList: ['cat'] })
    expect(set.filter((q) => q.fromList)).toHaveLength(1)
  })
  test('no repeats inside a set', () => {
    for (const band of BANDS)
      for (const subject of ['math', 'spelling', 'patterns', 'reading'] as Subject[]) {
        const set = makeSet({ subject, band, count: 10, rng: seededRng(band), level: 2 })
        // Two shape patterns with the same answer but different pictures are different questions.
        const keys = set.map((q) => `${q.prompt}|${q.sentence ?? ''}|${q.answer}|${JSON.stringify(q.visual ?? null)}`)
        expect(new Set(keys).size, `${subject} ${band}`).toBe(keys.length)
      }
  })
  test('a week of math sets rarely repeats a question when the seen keys are passed on', () => {
    // K–1 facts are a small space (there are only so many sums within 10), so check bands 2 and 3.
    for (const band of [2, 3] as const) {
      const rng = seededRng(77)
      const counts = new Map<string, number>()
      const seenKeys: string[] = []
      for (let set = 0; set < 21; set++)
        for (const q of makeSet({ subject: 'math', band, count: 5, rng, level: 2, seenKeys: seenKeys.slice(-150) })) {
          const key = questionKey(q)
          seenKeys.push(key)
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
      const repeats = [...counts.values()].filter((n) => n > 1).length
      expect(repeats / counts.size, `band ${band}`).toBeLessThan(0.05)
    }
  })
  test('reading avoids recent passages while fresh ones remain', () => {
    const recent = PASSAGES[2].slice(0, 20).map((p) => p.id)
    const set = makeSet({ subject: 'reading', band: 2, count: 6, rng: seededRng(2), recentPassages: recent })
    for (const q of set) expect(recent).not.toContain(q.passageId)
  })
  test('the weakest skill gets 40% of the slots', () => {
    const plan = planSkills(seededRng(1), ['a', 'b', 'c'], 5, 'b')
    expect(plan.filter((s) => s === 'b')).toHaveLength(2)
    expect(weakestSkill([{ skill: 'a', ok: false }, { skill: 'a', ok: true }, { skill: 'b', ok: false }], ['a', 'b'])).toBe('a')
    expect(weakestSkill([], ['a'])).toBeNull()
  })
  test('history keeps the last 20 answers; levels move with the score', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ skill: 'x', ok: i % 2 === 0 }))
    expect(recordAnswers([], many)).toHaveLength(20)
    expect(nextLevel(1, 5, 5)).toBe(2)
    expect(nextLevel(3, 5, 5)).toBe(3)
    expect(nextLevel(2, 2, 5)).toBe(1)
    expect(nextLevel(1, 1, 5)).toBe(1)
    expect(nextLevel(2, 4, 5)).toBe(2)
  })
})

describe('spokenMath', () => {
  test('spells operators and blanks', () => {
    expect(spokenMath('52 − 17 = ?')).toBe('52 minus 17 equals what?')
    expect(spokenMath('6 × 7 = ?')).toBe('6 times 7 equals what?')
    expect(spokenMath('56 ÷ 8 = ?')).toBe('56 divided by 8 equals what?')
    expect(spokenMath('7 + ? = 10')).toBe('7 plus what equals 10')
    expect(spokenMath('Which fraction is equal to 1/2?')).toBe('Which fraction is equal to 1 half?')
    expect(spokenMath('3/4')).toBe('3 fourths')
  })
})
