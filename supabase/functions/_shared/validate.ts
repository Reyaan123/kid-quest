// Dependency-free validation, mirrored from src/logic/lessons.ts (sanitizeQuestion) and the DB checks.

export const LIMITS = {
  title: 60,
  text: 5000,
  prompt: 300,
  choice: 80,
  questions: 20,
  query: 500,
  topic: 200,
} as const

export interface Question {
  readonly prompt: string
  readonly choices: readonly string[]
  readonly answer: string
}

export interface DraftLesson {
  readonly title: string
  readonly text: string
  readonly questions: readonly Question[]
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Plain text only: strips control characters (keeps newlines when asked) and trims. */
export function cleanText(value: unknown, keepNewlines = false): string {
  if (typeof value !== 'string') return ''
  const pattern = keepNewlines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g
  return value.replace(pattern, '').trim()
}

/** Returns a clean question, or null when it breaks any rule (nothing is silently truncated). */
export function validateQuestion(raw: unknown): Question | null {
  if (!isRecord(raw) || !Array.isArray(raw.choices)) return null
  const prompt = cleanText(raw.prompt)
  const answer = cleanText(raw.answer)
  if (!prompt || prompt.length > LIMITS.prompt || !answer) return null
  const cleaned = raw.choices.map((c) => cleanText(c))
  if (cleaned.length < 2 || cleaned.length > 4) return null
  if (cleaned.some((c) => !c || c.length > LIMITS.choice)) return null
  if (new Set(cleaned.map((c) => c.toLowerCase())).size !== cleaned.length) return null
  if (!cleaned.includes(answer)) return null
  return { prompt, choices: cleaned, answer }
}

export function validateQuestions(raw: unknown, max: number = LIMITS.questions): Question[] {
  if (!Array.isArray(raw)) return []
  const out: Question[] = []
  for (const item of raw) {
    const q = validateQuestion(item)
    if (q) out.push(q)
    if (out.length >= max) break
  }
  return out
}

const UNSAFE_PATTERNS: readonly RegExp[] = [
  /https?:|ftp:|www\./i, // links
  /[a-z0-9-]+\.(?:com|net|org|io|co|edu|gov|info|biz|me|ly|xyz|app|dev|ru|cn|tk)(?![a-z])/i, // bare domains
  /[^\s@]+@[^\s@]+\.[a-z]{2,}/i, // emails
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}/, // phone numbers
  /(?<!\d)\d{10,}(?!\d)/, // long digit runs
  /<\/?[a-z!][^>]*>?/i, // HTML tags
]

/** True when text contains a URL, email, phone number or HTML tag (never allowed in AI drafts). */
export function hasUnsafeContent(value: string): boolean {
  return UNSAFE_PATTERNS.some((re) => re.test(value))
}

function questionIsSafe(q: Question): boolean {
  return ![q.prompt, q.answer, ...q.choices].some(hasUnsafeContent)
}

/**
 * Validates a model-produced lesson. Title/text are trimmed to the limits; bad questions are dropped.
 * Drafts whose title or text hold links, emails, phone numbers or HTML are rejected; such questions are dropped.
 */
export function validateDraftLesson(raw: unknown, maxQuestions: number = LIMITS.questions): DraftLesson | null {
  if (!isRecord(raw)) return null
  const title = cleanText(raw.title).slice(0, LIMITS.title).trim()
  const text = cleanText(raw.text, true).slice(0, LIMITS.text).trim()
  if (hasUnsafeContent(title) || hasUnsafeContent(text)) return null
  const questions = validateQuestions(raw.questions, LIMITS.questions).filter(questionIsSafe).slice(0, maxQuestions)
  if (!title || !text || questions.length === 0) return null
  return { title, text, questions }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v)

export function clampCount(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}
