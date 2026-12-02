import { describe, expect, it } from 'vitest'
import { LIMITS } from '../logic/lessons'
import {
  addChoice, addQuestion, blankQuestion, buildFallbackDraft, draftFromRow, emptyDraft, isAiOff, parseGenerated,
  removeChoice, removeQuestion, replaceQuestions, setChoice, setCorrect, setPrompt, setText, setTitle, toPayload,
  validateDraft, type Draft,
} from './draft'

const good: Draft = {
  id: null, title: 'Plants', text: 'Plants need light.',
  questions: [{ prompt: 'Plants need _____ to grow.', choices: ['light', 'candy'], correct: 0 }],
}

const TEXT = `Plants make food from sunlight in their green leaves. Roots drink water from the soil and hold the plant firmly.
Flowers make seeds that grow into brand new plants. Bees carry pollen between flowers while they collect nectar.`

describe('draft editing', () => {
  it('sets and clamps title and text without mutating', () => {
    const d = emptyDraft()
    expect(setTitle(d, 'x'.repeat(100)).title).toHaveLength(LIMITS.title)
    expect(setText(d, 'y'.repeat(9000)).text).toHaveLength(LIMITS.text)
    expect(d.title).toBe('')
  })

  it('edits questions by index and ignores bad indexes', () => {
    let d = addQuestion(emptyDraft())
    d = setPrompt(d, 0, 'The sky is _____.')
    d = setChoice(d, 0, 0, 'blue')
    d = setChoice(d, 0, 1, 'green')
    expect(d.questions[0]).toEqual({ prompt: 'The sky is _____.', choices: ['blue', 'green'], correct: 0 })
    expect(setPrompt(d, 5, 'x')).toBe(d)
    expect(setCorrect(d, 0, 9)).toEqual(d)
    expect(setCorrect(d, 0, 1).questions[0]?.correct).toBe(1)
  })

  it('keeps 2 to 4 choices and fixes the correct index on removal', () => {
    let d: Draft = { ...emptyDraft(), questions: [{ prompt: 'p', choices: ['a', 'b', 'c'], correct: 2 }] }
    d = removeChoice(d, 0, 0)
    expect(d.questions[0]).toMatchObject({ choices: ['b', 'c'], correct: 1 })
    expect(removeChoice(d, 0, 0)).toEqual(d)
    d = addChoice(addChoice(addChoice(d, 0), 0), 0)
    expect(d.questions[0]?.choices).toHaveLength(4)
    d = setCorrect(d, 0, 3)
    expect(removeChoice(d, 0, 3).questions[0]?.correct).toBe(0)
  })

  it('adds up to the question limit and removes questions', () => {
    let d = emptyDraft()
    for (let i = 0; i < LIMITS.questions + 3; i++) d = addQuestion(d)
    expect(d.questions).toHaveLength(LIMITS.questions)
    expect(removeQuestion(d, 0).questions).toHaveLength(LIMITS.questions - 1)
    expect(blankQuestion().choices).toHaveLength(2)
  })
})

describe('validation', () => {
  it('accepts a good draft and returns clean questions', () => {
    const v = validateDraft(good, true)
    expect(v.errors).toEqual([])
    expect(v.questions[0]).toMatchObject({ answer: 'light', choices: ['light', 'candy'] })
  })

  it('flags missing title, empty questions and broken questions', () => {
    expect(validateDraft(emptyDraft(), true).errors).toEqual(['Give the lesson a title.', 'Add at least one question before publishing.'])
    expect(validateDraft({ ...emptyDraft(), title: 'T' }, false).errors).toEqual([])
    const bad: Draft = { ...good, questions: [{ prompt: 'x', choices: ['same', 'same'], correct: 0 }, blankQuestion()] }
    const v = validateDraft(bad, false)
    expect(v.errors).toHaveLength(2)
    expect(v.errors[0]).toContain('Question 1')
    expect(v.errors[1]).toContain('Question 2')
  })

  it('rejects a correct answer that is blank', () => {
    const d: Draft = { ...good, questions: [{ prompt: 'p', choices: ['', 'b'], correct: 0 }] }
    expect(validateDraft(d, false).errors).toHaveLength(1)
  })

  it('builds a payload with trimmed text', () => {
    const p = toPayload({ ...good, title: '  Plants ' }, validateDraft(good, true).questions, 'draft')
    expect(p).toMatchObject({ title: 'Plants', status: 'draft' })
  })
})

describe('generation helpers', () => {
  it('round-trips rows and replaces questions', () => {
    const d = draftFromRow({ id: 'l1', title: 'T', text: 'x', questions: [{ prompt: 'q', choices: ['a', 'b'], answer: 'b' }, 'junk'] })
    expect(d).toMatchObject({ id: 'l1', questions: [{ correct: 1 }] })
    expect(draftFromRow({ id: 'l', title: 'T', text: '', questions: null }).questions).toEqual([])
    expect(replaceQuestions(d, [{ prompt: 'z', choices: ['a', 'b'], answer: 'a' }]).questions).toHaveLength(1)
  })

  it('falls back to passages, then to typed text', () => {
    const rng = () => 0.3
    const fromPassages = buildFallbackDraft({ topic: 'Plants', typedText: 'ignored', passages: [TEXT] }, 3, rng)
    expect(fromPassages.title).toBe('Plants')
    expect(fromPassages.text).toContain('Roots drink water')
    expect(fromPassages.questions.length).toBeGreaterThan(0)
    const fromTyped = buildFallbackDraft({ topic: 'Plants', typedText: TEXT, passages: [] }, 3, rng)
    expect(fromTyped.text).toBe(TEXT.trim())
    expect(buildFallbackDraft({ topic: 'x', typedText: '', passages: [] }, 3, rng).questions).toEqual([])
  })

  it('parses generated lessons defensively', () => {
    const ok = parseGenerated({ title: '', text: 'T', questions: [{ prompt: 'q', choices: ['a', 'b'], answer: 'a' }] }, 'Topic')
    expect(ok).toMatchObject({ title: 'Topic', text: 'T' })
    expect(parseGenerated({ questions: [] }, 'x')).toBeNull()
    expect(parseGenerated(null, 'x')).toBeNull()
  })

  it('detects AI switched off', () => {
    expect(isAiOff({ ok: false, status: 503 })).toBe(true)
    expect(isAiOff({ ok: false, error: 'AI question writing is turned off. Using the free question maker instead.' })).toBe(true)
    expect(isAiOff({ ok: false, status: 500, error: 'boom' })).toBe(false)
    expect(isAiOff({ ok: true })).toBe(false)
  })
})
