/**
 * Logic: shape patterns, number patterns, odd one out, grids, balances and if–then (PRODUCT 14.4).
 * Every generator respects the grade band, not just the level inside it:
 * - K–1: AB, AAB and ABB patterns; counting on by 1, 2, 5 or 10 with small numbers; odd one out
 *   by shape, color or fill.
 * - 2–3: ABC and AABB patterns; steps up to 25, counting back, alternating steps; even/odd; grids
 *   and simple balances.
 * - 4–5: patterns that change two things at once; doubling, squares, growing steps and sums;
 *   multiples and primes; Latin-square grids; two-step balances; if–then reasoning.
 * Odd-one-out sets are checked so that exactly one item can be argued to be the odd one.
 */
import type { Question, Rng, ShapeKind, ShapeTone, ShapeToken } from '../types'
import { DEDUCE } from './deduce'
import { numberItem, textItem } from './item'
import type { Generator, Level } from './math1'
import { int, mix, one, TIMES } from './util'

/** Grade band: 1 = K–1, 2 = grades 2–3, 3 = grades 4–5. */
export type Band = 1 | 2 | 3

const SHAPES: readonly ShapeKind[] = ['circle', 'square', 'triangle', 'diamond', 'hexagon']
const CORNERED: readonly ShapeKind[] = ['square', 'triangle', 'diamond', 'hexagon']
const TONES: readonly ShapeTone[] = ['math', 'words', 'reading', 'logic']
/** Color words for the four subject tones. The UI must draw `reading` as a clear orange (not brown). */
export const TONE_WORD: Readonly<Record<ShapeTone, string>> = { math: 'blue', words: 'green', reading: 'orange', logic: 'purple', ink: 'black' }

/** Accessible name, e.g. "blue circle" or "blue outlined circle". Also the choice text. */
export function shapeName(t: ShapeToken): string {
  return `${TONE_WORD[t.tone]} ${t.filled ? '' : 'outlined '}${t.shape}`
}

/** "a blue circle", "an orange hexagon", "an outlined square". */
export function withArticle(phrase: string): string {
  return `${/^[aeiou]/i.test(phrase) ? 'an' : 'a'} ${phrase}`
}

const sameToken = (a: ShapeToken, b: ShapeToken): boolean => a.shape === b.shape && a.tone === b.tone && a.filled === b.filled

/** Question whose choices are shapes: `shapes` is index-aligned with `choices`. */
function shapeQuestion(rng: Rng, skill: string, prompt: string, answer: ShapeToken, wrong: readonly ShapeToken[], explain: string, extra: Pick<Question, 'visual' | 'level'>): Question {
  const unique: ShapeToken[] = [answer]
  for (const w of wrong) if (unique.length < 4 && !unique.some((u) => sameToken(u, w))) unique.push(w)
  const tokens = mix(rng, unique)
  return { prompt, answer: shapeName(answer), choices: tokens.map(shapeName), shapes: tokens, skill, explain, restate: shapeName(answer), ...extra }
}

// ---------------------------------------------------------------- shape patterns

const PATTERNS: Readonly<Record<Band, Readonly<Record<Level, readonly string[]>>>> = {
  1: { 1: ['AB'], 2: ['AB', 'ABB', 'AAB'], 3: ['ABB', 'AAB', 'ABC'] },
  2: { 1: ['ABC', 'AABB'], 2: ['AABB', 'ABBC', 'AABC'], 3: ['ABCD', 'ABBC', 'AABBC'] },
  3: { 1: ['ABCD', 'AABBC'], 2: ['ABCD', 'ABBCC'], 3: ['ABCD'] },
}

function distinctTokens(rng: Rng, n: number): ShapeToken[] {
  const shapes = mix(rng, SHAPES)
  const tones = mix(rng, TONES)
  return Array.from({ length: n }, (_, i) => ({ shape: shapes[i % shapes.length] as ShapeKind, tone: tones[i % tones.length] as ShapeTone, filled: true }))
}

/** One repeating unit, shown at least twice in full, then a blank. */
function repeatingPattern(rng: Rng, band: Band, level: Level): Question {
  const unit = one(rng, PATTERNS[band][level])
  const letters = [...new Set(unit)]
  const tokens = distinctTokens(rng, letters.length)
  const at = (k: number): ShapeToken => tokens[letters.indexOf(unit[k % unit.length] as string)] as ShapeToken
  const shown = 2 * unit.length + int(rng, 0, unit.length - 1)
  const items = Array.from({ length: shown }, (_, k) => at(k))
  const answer = at(shown)
  const lookalike: ShapeToken = { ...answer, tone: (TONES.find((t) => !tokens.some((x) => x.tone === t)) ?? 'ink') as ShapeTone }
  const wrong = [...tokens.filter((t) => !sameToken(t, answer)), lookalike, { ...answer, filled: false }]
  // Name the items, not "A B": a child hears "blue circle, green square", never letters.
  const unitNames = [...unit].map((c) => shapeName(tokens[letters.indexOf(c)] as ShapeToken)).join(', ')
  const explain = `The pattern repeats ${unitNames}. Next comes ${withArticle(shapeName(answer))}.`
  const short = `The pattern keeps repeating the same shapes in order. Next comes ${withArticle(shapeName(answer))}.`
  return shapeQuestion(rng, 'logic.pattern', 'What comes next?', answer, wrong, explain.length <= 120 ? explain : short, {
    visual: { kind: 'shapes', items: [...items, answer], blank: shown },
    level,
  })
}

/** Grades 4–5: the shape repeats every 2 and the color every 3, so the child tracks both. */
function twoRulePattern(rng: Rng, level: Level): Question {
  const shapes = mix(rng, SHAPES).slice(0, 2) as ShapeKind[]
  const tones = mix(rng, TONES).slice(0, 3) as ShapeTone[]
  const at = (k: number): ShapeToken => ({ shape: shapes[k % 2] as ShapeKind, tone: tones[k % 3] as ShapeTone, filled: true })
  const shown = 7 + int(rng, 0, level === 3 ? 4 : 2)
  const items = Array.from({ length: shown }, (_, k) => at(k))
  const answer = at(shown)
  const wrong: ShapeToken[] = [
    { ...answer, shape: shapes[(shown + 1) % 2] as ShapeKind },
    ...tones.filter((t) => t !== answer.tone).map((tone) => ({ ...answer, tone })),
    { ...at(shown + 1) },
  ]
  return shapeQuestion(
    rng,
    'logic.pattern',
    'What comes next?',
    answer,
    wrong,
    `Shapes go ${shapes.join(', ')}. Colors go ${tones.map((t) => TONE_WORD[t]).join(', ')}. Next: ${withArticle(shapeName(answer))}.`,
    { visual: { kind: 'shapes', items: [...items, answer], blank: shown }, level },
  )
}

const pattern =
  (band: Band): Generator =>
  (rng, level) =>
    band === 3 && level > 1 && rng() < 0.6 ? twoRulePattern(rng, level) : repeatingPattern(rng, band, level)

// ---------------------------------------------------------------- number patterns

interface Seq {
  readonly terms: number[]
  readonly next: number
  readonly rule: string
  readonly wrong: number[]
}

function arithmetic(step: number, start: number, down: boolean, length = 4): Seq {
  const d = down ? -step : step
  const terms = Array.from({ length }, (_, k) => start + k * d)
  const last = terms[length - 1] as number
  const next = last + d
  return {
    terms,
    next,
    rule: `Each number is ${step} ${down ? 'less' : 'more'} than the one before: ${last} ${down ? '−' : '+'} ${step} = ${next}.`,
    // counted by one instead, repeated the last number, or skipped a step
    wrong: [next + (down ? -1 : 1), next + (down ? 1 : -1), last + 2 * d, down ? last + step : last - step, last + (down ? -1 : 1)],
  }
}

function alternating(rng: Rng, big: boolean): Seq {
  const a = int(rng, big ? 2 : 1, big ? 9 : 4)
  const b = big ? -int(rng, 1, a - 1) : int(rng, a + 1, 9)
  const start = int(rng, big ? 10 : 1, big ? 30 : 15)
  const terms = [start, start + a, start + a + b, start + 2 * a + b, start + 2 * a + 2 * b]
  const next = start + 3 * a + 2 * b
  const last = terms[4] as number
  const s = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`)
  return { terms, next, rule: `The steps go ${s(a)}, ${s(b)}, ${s(a)}, ${s(b)}. Next is ${s(a)}: ${next}.`, wrong: [last + b, last + a + b, next + 1, next - 1] }
}

function band1Seq(rng: Rng, level: Level): Seq {
  if (level === 1) return arithmetic(one(rng, [1, 2]), int(rng, 0, 10), false)
  if (level === 2) return rng() < 0.3 ? arithmetic(1, int(rng, 8, 20), true) : arithmetic(one(rng, [5, 10]), 5 * int(rng, 0, 2), false)
  const step = one(rng, [2, 5, 10])
  return rng() < 0.3 ? arithmetic(2, 2 * int(rng, 5, 10), true) : arithmetic(step, int(rng, 1, step === 10 ? 9 : 4) + (step === 2 ? 0 : step), false)
}

function band2Seq(rng: Rng, level: Level): Seq {
  if (level === 1) {
    const step = one(rng, [2, 3, 5, 10])
    const down = rng() < 0.3
    return arithmetic(step, down ? int(rng, 5 * step, 5 * step + 40) : int(rng, 1, 40), down)
  }
  if (level === 2) {
    const step = one(rng, [4, 6, 15, 20, 25])
    const down = rng() < 0.3
    return arithmetic(step, down ? int(rng, 5 * step, 5 * step + 50) : int(rng, 1, 50), down)
  }
  return alternating(rng, rng() < 0.4)
}

function band3Seq(rng: Rng, level: Level): Seq {
  const kind = one(rng, level === 1 ? ['times', 'alt'] : level === 2 ? ['times', 'squares', 'growing'] : ['sum', 'doubleplus', 'triangle', 'halving', 'growing'])
  if (kind === 'alt') return alternating(rng, true)
  if (kind === 'times') {
    const r = one(rng, [2, 3])
    const s = int(rng, level === 1 ? 1 : 3, r === 2 ? 7 : 4)
    const terms = [0, 1, 2, 3].map((k) => s * r ** k)
    const last = terms[3] as number
    return { terms, next: last * r, rule: `Each number is ${r} times the one before: ${last} ${TIMES} ${r} = ${last * r}.`, wrong: [last + (last - (terms[2] as number)), last + r, last * r + r, last * (r + 1)] }
  }
  if (kind === 'squares') {
    const s = int(rng, 1, 5)
    const terms = [0, 1, 2, 3].map((k) => (s + k) * (s + k))
    const n = s + 4
    const last = terms[3] as number
    return { terms, next: n * n, rule: `These are square numbers: ${n} ${TIMES} ${n} = ${n * n}.`, wrong: [last + (last - (terms[2] as number)), n * n + 1, n * n - n, last + n] }
  }
  if (kind === 'growing') {
    const s = int(rng, 1, 20)
    const g = int(rng, 1, 3)
    const terms = [s]
    for (let k = 1; k < 5; k++) terms.push((terms[k - 1] as number) + g * k)
    const last = terms[4] as number
    const next = last + g * 5
    return { terms, next, rule: `The steps grow by ${g} each time: +${g * 4}, then +${g * 5}. ${last} + ${g * 5} = ${next}.`, wrong: [last + g * 4, next + g, next - 1, last + g * 6] }
  }
  if (kind === 'sum') {
    const a = int(rng, 1, 4)
    const b = int(rng, a, 6)
    const terms = [a, b]
    for (let k = 2; k < 6; k++) terms.push((terms[k - 1] as number) + (terms[k - 2] as number))
    const [p, q] = terms.slice(-2) as [number, number]
    return { terms, next: p + q, rule: `Each number is the sum of the two before it: ${p} + ${q} = ${p + q}.`, wrong: [q + (q - p), q * 2, p + q + 1, q + a] }
  }
  if (kind === 'doubleplus') {
    const s = int(rng, 1, 4)
    const terms = [s]
    for (let k = 1; k < 4; k++) terms.push(2 * (terms[k - 1] as number) + 1)
    const last = terms[3] as number
    return { terms, next: 2 * last + 1, rule: `Double the number, then add 1: ${last} ${TIMES} 2 + 1 = ${2 * last + 1}.`, wrong: [2 * last, last + (last - (terms[2] as number)), 2 * last + 2, 2 * last - 1] }
  }
  if (kind === 'triangle') {
    const s = int(rng, 1, 4)
    const tri = (n: number): number => (n * (n + 1)) / 2
    const terms = [0, 1, 2, 3, 4].map((k) => tri(s + k))
    const next = tri(s + 5)
    const last = terms[4] as number
    return { terms, next, rule: `The steps go up by one more each time: +${s + 4}, then +${s + 5}. ${last} + ${s + 5} = ${next}.`, wrong: [last + s + 4, next + 1, last + 2 * (s + 4), next - 1] }
  }
  const end = int(rng, 3, 7)
  const terms = [16, 8, 4, 2].map((k) => end * k)
  return { terms, next: end, rule: `Each number is half the one before: ${2 * end} ÷ 2 = ${end}.`, wrong: [end * 2 - end / 2, 0, end - 1, end * 4 - 2 * end + 1].filter((n) => Number.isInteger(n)) }
}

const SEQ_BY_BAND: Readonly<Record<Band, (rng: Rng, level: Level) => Seq>> = { 1: band1Seq, 2: band2Seq, 3: band3Seq }

const numseq =
  (band: Band): Generator =>
  (rng, level) => {
    const seq = SEQ_BY_BAND[band](rng, level)
    return numberItem(rng, {
      skill: 'logic.numseq',
      prompt: `What number comes next? ${seq.terms.join(', ')}, ?`,
      answer: seq.next,
      wrong: seq.wrong.filter((n) => n > 0),
      explain: seq.rule,
      restate: String(seq.next),
      level,
    })
  }

// ---------------------------------------------------------------- odd one out

type Attr<T> = (x: T) => string | number | boolean

const SHAPE_ATTRS: readonly Attr<ShapeToken>[] = [(t) => t.shape, (t) => t.tone, (t) => t.filled, (t) => t.shape === 'circle']

/**
 * True when `answer` is the only item that is "the odd one" on some attribute: no other item
 * differs from three others that all agree (so "the circle is the only round one" can't be argued).
 */
export function onlyOneOdd<T>(items: readonly T[], answer: T, attrs: readonly Attr<T>[]): boolean {
  const oddOnes = new Set<number>()
  for (const f of attrs)
    items.forEach((x, i) => {
      const rest = items.filter((_, j) => j !== i).map(f)
      if (rest.every((v) => v === rest[0]) && f(x) !== rest[0]) oddOnes.add(i)
    })
  const [only] = [...oddOnes]
  return oddOnes.size === 1 && only !== undefined && items[only] === answer
}

type ShapeRule = 'shape' | 'color' | 'fill'

function shapeOddSet(rng: Rng, rule: ShapeRule): { members: ShapeToken[]; odd: ShapeToken; reason: string } {
  const tones = mix(rng, TONES)
  if (rule === 'shape') {
    const base = one(rng, SHAPES)
    const other = one(rng, SHAPES.filter((s) => s !== base))
    // Four different colors: no color is shared by three, so color can't make a second odd one.
    const fill = rng() < 0.7
    return {
      members: [0, 1, 2].map((i) => ({ shape: base, tone: tones[i] as ShapeTone, filled: fill })),
      odd: { shape: other, tone: tones[3] as ShapeTone, filled: fill },
      reason: `The other three are ${base}s. This one is ${withArticle(other)}.`,
    }
  }
  // Color and fill rules use only shapes with corners, so no lone circle can be argued as odd.
  const shapes = mix(rng, CORNERED)
  if (rule === 'color') {
    const tone = tones[0] as ShapeTone
    return {
      members: shapes.slice(0, 3).map((shape) => ({ shape, tone, filled: true })),
      odd: { shape: shapes[3] as ShapeKind, tone: tones[1] as ShapeTone, filled: true },
      reason: `The other three are all ${TONE_WORD[tone]}. This one is ${TONE_WORD[tones[1] as ShapeTone]}.`,
    }
  }
  const fill = rng() < 0.5
  const tone = tones[0] as ShapeTone
  return {
    members: shapes.slice(0, 3).map((shape) => ({ shape, tone, filled: fill })),
    odd: { shape: shapes[3] as ShapeKind, tone, filled: !fill },
    reason: `The other three are ${fill ? 'filled in' : 'outlines'}. This one is ${fill ? 'an outline' : 'filled in'}.`,
  }
}

const SHAPE_RULES: Readonly<Record<Band, Readonly<Record<Level, readonly ShapeRule[]>>>> = {
  1: { 1: ['shape'], 2: ['shape', 'color'], 3: ['color', 'fill'] },
  2: { 1: ['shape', 'color'], 2: ['color', 'fill'], 3: ['fill', 'color'] },
  3: { 1: ['color', 'fill'], 2: ['fill'], 3: ['fill'] },
}

function oddShapes(rng: Rng, band: Band, level: Level): Question {
  for (let guard = 0; ; guard++) {
    const { members, odd, reason } = shapeOddSet(rng, one(rng, SHAPE_RULES[band][level]))
    if (guard < 50 && !onlyOneOdd([...members, odd], odd, SHAPE_ATTRS)) continue
    return shapeQuestion(rng, 'logic.odd', 'Which one does not belong?', odd, members, reason, { level })
  }
}

const isPrime = (n: number): boolean => n > 1 && Array.from({ length: Math.floor(Math.sqrt(n)) - 1 }, (_, i) => i + 2).every((d) => n % d !== 0)
const isSquare = (n: number): boolean => Number.isInteger(Math.sqrt(n))
const NUMBER_ATTRS: readonly Attr<number>[] = [
  (n) => n % 2,
  (n) => n % 3 === 0,
  (n) => n % 4 === 0,
  (n) => n % 5 === 0,
  (n) => n % 6 === 0,
  (n) => n % 7 === 0,
  (n) => n % 10 === 0,
  isPrime,
  isSquare,
  (n) => String(n).length,
]

interface NumberRule {
  readonly fits: (n: number) => boolean
  readonly words: string
  readonly min: number
  readonly max: number
}

type NumberRuleId = 'even' | 'odd' | 'five' | 'three' | 'four' | 'seven' | 'prime' | 'square'

const RULES: Readonly<Record<NumberRuleId, NumberRule>> = {
  even: { fits: (n) => n % 2 === 0, words: 'even numbers', min: 10, max: 98 },
  odd: { fits: (n) => n % 2 === 1, words: 'odd numbers', min: 11, max: 99 },
  five: { fits: (n) => n % 5 === 0, words: 'in the 5 times table', min: 10, max: 95 },
  three: { fits: (n) => n % 3 === 0, words: 'in the 3 times table', min: 12, max: 36 },
  four: { fits: (n) => n % 4 === 0, words: 'in the 4 times table', min: 12, max: 48 },
  seven: { fits: (n) => n % 7 === 0, words: 'in the 7 times table', min: 14, max: 84 },
  prime: { fits: isPrime, words: 'prime numbers', min: 11, max: 47 },
  square: { fits: isSquare, words: 'square numbers', min: 16, max: 81 },
}

const NUMBER_RULES: Readonly<Record<Band, readonly NumberRuleId[]>> = { 1: [], 2: ['even', 'odd', 'five'], 3: ['three', 'four', 'seven', 'prime', 'square'] }

function oddNumbers(rng: Rng, band: Band, level: Level): Question | null {
  const rule = RULES[one(rng, NUMBER_RULES[band])]
  const range = Array.from({ length: rule.max - rule.min + 1 }, (_, i) => i + rule.min)
  const fit = range.filter(rule.fits)
  const misfit = range.filter((n) => !rule.fits(n))
  for (let guard = 0; guard < 60; guard++) {
    const members = mix(rng, fit).slice(0, 3)
    const outlier = one(rng, misfit)
    if (!onlyOneOdd([...members, outlier], outlier, NUMBER_ATTRS)) continue
    return textItem(rng, {
      skill: 'logic.odd',
      prompt: 'Which number does not belong?',
      answer: String(outlier),
      wrong: members.map(String),
      explain: `The others are all ${rule.words}. ${outlier} is not.`,
      level,
    })
  }
  return null
}

const odd =
  (band: Band): Generator =>
  (rng, level) => {
    const numberShare = band === 1 ? 0 : band === 2 ? 0.4 : 0.7
    return (rng() < numberShare ? oddNumbers(rng, band, level) : null) ?? oddShapes(rng, band, level)
  }

// ---------------------------------------------------------------- grids

/**
 * 2–3: each row one shape and each column one color (level 3: colors shift along each row).
 * 4–5: shapes and colors both form Latin squares, so every row and column has each once.
 */
const grid =
  (band: Band): Generator =>
  (rng, level) => {
    const shapes = mix(rng, SHAPES).slice(0, 3) as ShapeKind[]
    const tones = mix(rng, TONES).slice(0, 3) as ShapeTone[]
    const latinShapes = band === 3 && level > 1
    const shiftTones = level === 3 || band === 3
    const cells: ShapeToken[] = []
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++)
        cells.push({ shape: shapes[latinShapes ? (r + c) % 3 : r] as ShapeKind, tone: tones[(c + (shiftTones ? (latinShapes ? 2 * r : r) : 0)) % 3] as ShapeTone, filled: true })
    const gap = int(rng, 0, 8)
    const answer = cells[gap] as ShapeToken
    const wrong: ShapeToken[] = [
      ...tones.filter((t) => t !== answer.tone).map((tone) => ({ ...answer, tone })),
      ...shapes.filter((s) => s !== answer.shape).map((shape) => ({ ...answer, shape })),
      { ...answer, filled: false },
    ]
    const explain = latinShapes
      ? `Each row and column has every shape and every color once. The gap needs ${withArticle(shapeName(answer))}.`
      : shiftTones
        ? `Each row has one shape, and each color appears once in every row and column: ${shapeName(answer)}.`
        : `Each row has one shape. Each column has one color. The gap needs ${withArticle(shapeName(answer))}.`
    return shapeQuestion(rng, 'logic.grid', 'Which one fills the gap?', answer, mix(rng, wrong), explain, {
      visual: { kind: 'grid', size: 3, cells: cells.map((c, i) => (i === gap ? null : c)) },
      level,
    })
  }

// ---------------------------------------------------------------- balances

const BALANCE_SHAPES = ['circle', 'triangle', 'square', 'hexagon'] as const

const balance =
  (band: Band): Generator =>
  (rng, level) => {
    const [light, mid, heavy] = mix(rng, BALANCE_SHAPES) as [string, string, string]
    if (band === 3 && level > 1) {
      const a = int(rng, 2, 4)
      const b = int(rng, 2, level === 3 ? 5 : 3)
      return numberItem(rng, {
        skill: 'logic.balance',
        prompt: `${a} ${light}s weigh the same as 1 ${mid}. ${b} ${mid}s weigh the same as 1 ${heavy}. How many ${light}s weigh the same as 1 ${heavy}?`,
        answer: a * b,
        wrong: [a + b, a, b, a * b + a],
        explain: `1 ${heavy} is ${b} ${mid}s, and each ${mid} is ${a} ${light}s: ${b} ${TIMES} ${a} = ${a * b}.`,
        level,
      })
    }
    const a = int(rng, 2, band === 3 || level === 3 ? 4 : 3)
    // k reaches 4 at every level so no single product (6) dominates level 1.
    const k = int(rng, 2, band === 3 ? 6 : 4)
    const answer = a * k
    return numberItem(rng, {
      skill: 'logic.balance',
      prompt: `${a} ${light}s weigh the same as 1 ${heavy}. How many ${light}s weigh the same as ${k} ${heavy}s?`,
      answer,
      wrong: [a + k, k, a, answer + a],
      explain: `Each ${heavy} is worth ${a} ${light}s, so ${k} ${heavy}s are ${k} ${TIMES} ${a} = ${answer}.`,
      visual: { kind: 'balance', left: `${light}:${a}`, right: `${heavy}:1` },
      level,
    })
  }

// ---------------------------------------------------------------- if–then (grades 4–5)

export const deduce: Generator = (rng, level) => {
  const item = one(
    rng,
    DEDUCE.filter((d) => d.level <= level),
  )
  return textItem(rng, { skill: 'logic.deduce', prompt: item.prompt, answer: item.answer, wrong: [...item.wrong], explain: item.explain, level })
}

function logicFor(band: Band): Readonly<Record<string, Generator>> {
  const base: Record<string, Generator> = { 'logic.pattern': pattern(band), 'logic.numseq': numseq(band), 'logic.odd': odd(band) }
  if (band === 1) return base
  const middle = { ...base, 'logic.grid': grid(band), 'logic.balance': balance(band) }
  return band === 2 ? middle : { ...middle, 'logic.deduce': deduce }
}

/** The logic generators for each grade band (K–1: pattern, numseq, odd; 2–3 adds grid and balance; 4–5 adds deduce). */
export const LOGIC_BY_BAND: Readonly<Record<Band, Readonly<Record<string, Generator>>>> = { 1: logicFor(1), 2: logicFor(2), 3: logicFor(3) }
