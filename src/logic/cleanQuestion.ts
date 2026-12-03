/**
 * Rebuilds a Question from untrusted JSON (localStorage carry-over). Only known fields survive,
 * every string is plain text with a length cap, every number is clamped to what the renderers
 * draw, and enum fields must be one of their values. Anything else drops the whole question.
 * The kid app renders visuals through innerHTML, so nothing unchecked may reach it.
 */
import { SKILL_NAMES } from './bank/skills'
import { cleanText, isRecord } from './sanitize'
import type { Question, ShapeKind, ShapeTone, ShapeToken, Visual } from './types'

const SHAPE_KINDS: readonly ShapeKind[] = ['circle', 'square', 'triangle', 'diamond', 'hexagon']
const SHAPE_TONES: readonly ShapeTone[] = ['math', 'words', 'reading', 'logic', 'ink']
const RECT_UNITS = ['cm', 'm', 'in', 'ft'] as const
const MAX_CHOICES = 6

/** An integer in [min, max], or null (no rounding of bad input into something valid). */
function int(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null
}

function token(raw: unknown): ShapeToken | null {
  if (!isRecord(raw) || !SHAPE_KINDS.includes(raw.shape as ShapeKind) || !SHAPE_TONES.includes(raw.tone as ShapeTone) || typeof raw.filled !== 'boolean') return null
  return { shape: raw.shape as ShapeKind, tone: raw.tone as ShapeTone, filled: raw.filled }
}

function tokens(raw: unknown, max: number, allowNull = false): (ShapeToken | null)[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > max) return null
  const out = raw.map((t) => (allowNull && t === null ? null : token(t)))
  return out.every((t, i) => t !== null || (allowNull && raw[i] === null)) ? out : null
}

const all = (...xs: (number | null)[]): boolean => xs.every((x) => x !== null)

export function cleanVisual(raw: unknown): Visual | null {
  if (!isRecord(raw)) return null
  switch (raw.kind) {
    case 'dots': {
      const groups = Array.isArray(raw.groups) ? raw.groups.map((g) => int(g, 0, 20)) : []
      const taken = raw.taken === undefined ? undefined : int(raw.taken, 0, 20)
      if (groups.length === 0 || groups.length > 2 || !all(...groups) || taken === null) return null
      return taken === undefined ? { kind: 'dots', groups: groups as number[] } : { kind: 'dots', groups: groups as number[], taken }
    }
    case 'tenframe': {
      const filled = int(raw.filled, 0, 10)
      return filled === null ? null : { kind: 'tenframe', filled }
    }
    case 'clock': {
      const h = int(raw.h, 1, 12)
      const m = int(raw.m, 0, 59)
      return h === null || m === null ? null : { kind: 'clock', h, m }
    }
    case 'fraction': {
      const parts = int(raw.parts, 2, 12)
      const shaded = int(raw.shaded, 0, 12)
      if (parts === null || shaded === null || shaded > parts || (raw.shape !== 'bar' && raw.shape !== 'circle')) return null
      return { kind: 'fraction', shape: raw.shape, parts, shaded }
    }
    case 'array': {
      const rows = int(raw.rows, 1, 12)
      const cols = int(raw.cols, 1, 12)
      return rows === null || cols === null ? null : { kind: 'array', rows, cols }
    }
    case 'numberline': {
      const from = int(raw.from, 0, 1000)
      const to = int(raw.to, 0, 1000)
      const step = int(raw.step, 1, 100)
      const mark = raw.mark === undefined ? undefined : int(raw.mark, 0, 1000)
      if (from === null || to === null || step === null || mark === null || to <= from || (to - from) / step > 20) return null
      return mark === undefined ? { kind: 'numberline', from, to, step } : { kind: 'numberline', from, to, step, mark }
    }
    case 'shapes': {
      const items = tokens(raw.items, 16)
      const blank = raw.blank === undefined ? undefined : int(raw.blank, 0, 15)
      if (!items || blank === null) return null
      return blank === undefined ? { kind: 'shapes', items: items as ShapeToken[] } : { kind: 'shapes', items: items as ShapeToken[], blank }
    }
    case 'grid': {
      const cells = tokens(raw.cells, 9, true)
      return cells && cells.length === 9 && raw.size === 3 ? { kind: 'grid', size: 3, cells } : null
    }
    case 'rect': {
      const w = int(raw.w, 1, 20)
      const h = int(raw.h, 1, 20)
      const unit = RECT_UNITS.find((u) => u === raw.unit)
      return w === null || h === null || !unit ? null : { kind: 'rect', w, h, unit }
    }
    case 'balance': {
      const side = (s: unknown): string | null => (typeof s === 'string' && /^(circle|triangle|square|hexagon):\d{1,2}$/.test(s) ? s : null)
      const left = side(raw.left)
      const right = side(raw.right)
      return left && right ? { kind: 'balance', left, right } : null
    }
    default:
      return null
  }
}

/** Plain text, or undefined when absent; null when present but not a usable string. */
function optText(v: unknown, max: number, keepNewlines = false): string | undefined | null {
  if (v === undefined) return undefined
  if (typeof v !== 'string') return null
  return cleanText(v, max, keepNewlines)
}

export function cleanQuestion(raw: unknown): Question | null {
  if (!isRecord(raw) || !Array.isArray(raw.choices) || raw.choices.length < 2 || raw.choices.length > MAX_CHOICES) return null
  const prompt = cleanText(raw.prompt, 300)
  const answer = cleanText(raw.answer, 80)
  const choices = raw.choices.map((c) => cleanText(c, 80))
  if (!prompt || !answer || choices.some((c) => !c) || new Set(choices).size !== choices.length || !choices.includes(answer)) return null
  const skill = typeof raw.skill === 'string' && raw.skill in SKILL_NAMES ? raw.skill : undefined
  const texts = {
    explain: optText(raw.explain, 120),
    passage: optText(raw.passage, 2000, true),
    passageId: optText(raw.passageId, 40),
    passageTitle: optText(raw.passageTitle, 80),
    sentence: optText(raw.sentence, 200),
    speak: optText(raw.speak, 2000),
    restate: optText(raw.restate, 120),
  }
  if (Object.values(texts).some((t) => t === null)) return null
  const visual = raw.visual === undefined ? undefined : cleanVisual(raw.visual)
  if (visual === null) return null
  const shapes = raw.shapes === undefined ? undefined : tokens(raw.shapes, MAX_CHOICES)
  if (shapes === null || (shapes && shapes.length !== choices.length)) return null
  const level = raw.level === 1 || raw.level === 2 || raw.level === 3 ? raw.level : undefined
  const q: Question = {
    prompt,
    answer,
    choices,
    ...(skill ? { skill } : {}),
    ...Object.fromEntries(Object.entries(texts).filter(([, v]) => v !== undefined)),
    ...(visual ? { visual } : {}),
    ...(shapes ? { shapes: shapes as ShapeToken[] } : {}),
    ...(raw.autoSpeak === true ? { autoSpeak: true } : {}),
    ...(raw.fromList === true ? { fromList: true } : {}),
    ...(level ? { level } : {}),
  }
  return q
}
