/**
 * Sanitizers for teacher lessons read from storage or the network. Kept apart from lessons.ts so
 * that importing them (store.ts, the kid app's state) does not pull the question generator and
 * word banks into the first download. No imports from ./bank or ./questions here.
 */
import { cleanText, isRecord } from './sanitize'
import type { Lesson, Question } from './types'

export const LIMITS = {
  title: 60,
  teacher: 40,
  text: 5000,
  prompt: 300,
  choice: 80,
  questions: 20,
  lessons: 30,
} as const

export function sanitizeQuestion(raw: unknown): Question | null {
  if (!isRecord(raw) || !Array.isArray(raw.choices)) return null
  const prompt = cleanText(raw.prompt, LIMITS.prompt)
  const choices = [...new Set(raw.choices.map((c) => cleanText(c, LIMITS.choice)).filter(Boolean))].slice(0, 4)
  const answer = cleanText(raw.answer, LIMITS.choice)
  if (!prompt || choices.length < 2 || !choices.includes(answer)) return null
  return { prompt, choices, answer }
}

export function sanitizeLesson(raw: unknown, fallbackId: string): Lesson | null {
  if (!isRecord(raw)) return null
  const title = cleanText(raw.title, LIMITS.title)
  const questions = (Array.isArray(raw.questions) ? raw.questions : [])
    .map(sanitizeQuestion)
    .filter((q): q is Question => q !== null)
    .slice(0, LIMITS.questions)
  if (!title || questions.length === 0) return null
  const id = typeof raw.id === 'string' && /^[a-z0-9-]{1,40}$/.test(raw.id) ? raw.id : fallbackId
  return {
    id,
    title,
    teacher: cleanText(raw.teacher, LIMITS.teacher),
    text: cleanText(raw.text, LIMITS.text, true),
    questions,
  }
}

export function sanitizeLessons(raw: unknown): Lesson[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: Lesson[] = []
  raw.forEach((item, i) => {
    const lesson = sanitizeLesson(item, `lesson-${i}`)
    if (!lesson || seen.has(lesson.id) || out.length >= LIMITS.lessons) return
    seen.add(lesson.id)
    out.push(lesson)
  })
  return out
}
