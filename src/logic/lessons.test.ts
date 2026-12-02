import { describe, expect, test } from 'vitest'
import { BLANK, LIMITS, generateLessonQuestions, isKeyword, newLessonId, sanitizeLesson, sanitizeLessons, sanitizeQuestion, splitSentences, upsertLesson } from './lessons'
import { decodeLesson, encodeLesson, extractCode, lessonLink } from './share'
import { defaultState, sanitizeState } from './store'
import { seededRng } from './testing'
import type { Lesson } from './types'

const LESSON = `Plants make their own food using sunlight. This process is called photosynthesis.
Leaves contain chlorophyll, which gives them their green color. Roots take in water from the soil.
The Sun gives plants the energy they need to grow. A sunflower can grow up to 3 metres tall.
Bees carry pollen from one flower to another flower.`

const sample = (): Lesson => ({
  id: 'l-test',
  title: 'Plants',
  teacher: 'Ms. Rivera',
  text: LESSON,
  questions: generateLessonQuestions(LESSON, 6, seededRng(1)),
})

describe('splitSentences', () => {
  test('splits on sentence ends and drops tiny fragments', () => {
    expect(splitSentences('Hi. Plants make their own food. Ok! Roots drink water from the soil.')).toEqual([
      'Plants make their own food.',
      'Roots drink water from the soil.',
    ])
  })
})

describe('isKeyword', () => {
  test('keeps content words and numbers, drops short and stop words', () => {
    expect(isKeyword('photosynthesis')).toBe(true)
    expect(isKeyword('42')).toBe(true)
    expect(isKeyword('the')).toBe(false)
    expect(isKeyword('their')).toBe(false)
  })
})

describe('generateLessonQuestions', () => {
  test('makes valid fill-in-the-blank questions from the lesson', () => {
    const qs = generateLessonQuestions(LESSON, 10, seededRng(4))
    expect(qs.length).toBeGreaterThanOrEqual(4)
    for (const q of qs) {
      expect(q.prompt).toContain(BLANK)
      expect(q.choices).toContain(q.answer)
      expect(new Set(q.choices.map((c) => c.toLowerCase())).size).toBe(q.choices.length)
      expect(q.choices.length).toBeGreaterThanOrEqual(3)
      // Filling the blank must give back a real sentence from the lesson.
      expect(LESSON.replace(/\s+/g, ' ')).toContain(q.prompt.replace(BLANK, q.answer))
      // No wrong choice may also fit the sentence by appearing in it.
      for (const wrong of q.choices.filter((c) => c !== q.answer)) expect(q.prompt.toLowerCase()).not.toContain(wrong.toLowerCase())
    }
  })

  test('never reuses the same answer and respects the max', () => {
    const qs = generateLessonQuestions(LESSON, 3, seededRng(2))
    expect(qs).toHaveLength(3)
    expect(new Set(qs.map((q) => q.answer.toLowerCase())).size).toBe(3)
  })

  test('number answers get number choices', () => {
    const qs = generateLessonQuestions('The tallest sunflower ever grown was 9 metres high in the garden.', 5, seededRng(3))
    const numeric = qs.find((q) => /^\d+$/.test(q.answer))
    expect(numeric?.choices.every((c) => /^\d+$/.test(c))).toBe(true)
  })

  test('returns nothing for text that is too short to quiz', () => {
    expect(generateLessonQuestions('Hello there.', 5, seededRng(1))).toEqual([])
  })
})

describe('sanitizing lessons', () => {
  test('sanitizeQuestion rejects answers missing from the choices', () => {
    expect(sanitizeQuestion({ prompt: 'Q', choices: ['a', 'b'], answer: 'c' })).toBeNull()
    expect(sanitizeQuestion({ prompt: 'Q', choices: ['a', 'a', 'b'], answer: 'a' })).toEqual({ prompt: 'Q', choices: ['a', 'b'], answer: 'a' })
    expect(sanitizeQuestion('junk')).toBeNull()
  })

  test('sanitizeLesson strips control characters, caps text and needs a question', () => {
    const lesson = sanitizeLesson({ title: 'T\u0007itle', text: 'x'.repeat(9000), questions: [{ prompt: 'Q', choices: ['a', 'b'], answer: 'a' }] }, 'fallback')
    expect(lesson?.title).toBe('Title')
    expect(lesson?.id).toBe('fallback')
    expect(lesson?.text).toHaveLength(LIMITS.text)
    expect(sanitizeLesson({ title: 'No questions', questions: [] }, 'x')).toBeNull()
    expect(sanitizeLesson(null, 'x')).toBeNull()
  })

  test('sanitizeLessons drops duplicates and junk; state keeps lessons', () => {
    const l = sample()
    expect(sanitizeLessons([l, l, 'junk'])).toHaveLength(1)
    expect(sanitizeLessons('nope')).toEqual([])
    expect(sanitizeState({ ...defaultState(), lessons: [l] }).lessons).toEqual([l])
  })

  test('upsertLesson replaces by id and puts newest first', () => {
    const a = sample()
    const b = { ...sample(), id: 'l-b', title: 'B' }
    const list = upsertLesson(upsertLesson([], a), b)
    expect(list.map((l) => l.id)).toEqual(['l-b', 'l-test'])
    expect(upsertLesson(list, { ...a, title: 'New' }).map((l) => l.title)).toEqual(['New', 'B'])
  })

  test('newLessonId is a safe id', () => {
    expect(newLessonId(new Date(0), seededRng(1))).toMatch(/^[a-z0-9-]{1,40}$/)
  })
})

describe('sharing', () => {
  test('a lesson survives encode then decode', async () => {
    const lesson = sample()
    const code = await encodeLesson(lesson)
    expect(code.startsWith('KQ1.')).toBe(true)
    const back = await decodeLesson(code, 'l-new')
    expect(back).toEqual({ ...lesson, id: 'l-new' })
  })

  test('extractCode finds the code in a link or pasted text', async () => {
    const code = await encodeLesson(sample())
    expect(extractCode(lessonLink('https://app.example/kid/#old', code))).toBe(code)
    expect(extractCode(`here you go: ${code} `)).toBe(code)
    expect(extractCode('nothing here')).toBeNull()
  })

  test('bad codes give friendly errors', async () => {
    await expect(decodeLesson('hello', 'x')).rejects.toThrow('isn’t a Kid Quest lesson')
    await expect(decodeLesson('KQ1.!!!!', 'x')).rejects.toThrow('damaged')
    const code = await encodeLesson(sample())
    await expect(decodeLesson(code.slice(0, 30), 'x')).rejects.toThrow('damaged')
  })
})
