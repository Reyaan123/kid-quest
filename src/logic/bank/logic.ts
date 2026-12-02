/** Logic: shape patterns, number patterns, odd one out, grids, balances and if–then (PRODUCT 14.4). */
import type { Question, Rng, ShapeKind, ShapeTone, ShapeToken } from '../types'
import { DEDUCE } from './deduce'
import { numberItem, textItem } from './item'
import type { Generator, Level } from './math1'
import { int, mix, one, TIMES } from './util'

const SHAPES: readonly ShapeKind[] = ['circle', 'square', 'triangle', 'diamond', 'hexagon']
const TONES: readonly ShapeTone[] = ['math', 'words', 'reading', 'logic']
const TONE_WORD: Record<ShapeTone, string> = { math: 'blue', words: 'green', reading: 'orange', logic: 'purple', ink: 'black' }

/** Accessible name, e.g. "blue circle" or "blue outlined circle". Also the choice text. */
export function shapeName(t: ShapeToken): string {
  return `${TONE_WORD[t.tone]} ${t.filled ? '' : 'outlined '}${t.shape}`
}

const sameToken = (a: ShapeToken, b: ShapeToken): boolean => a.shape === b.shape && a.tone === b.tone && a.filled === b.filled

/** Question whose choices are shapes: `shapes` is index-aligned with `choices`. */
function shapeQuestion(rng: Rng, skill: string, prompt: string, answer: ShapeToken, wrong: ShapeToken[], explain: string, extra: Partial<Question>): Question {
  const unique: ShapeToken[] = [answer]
  for (const w of wrong) if (unique.length < 4 && !unique.some((u) => sameToken(u, w))) unique.push(w)
  const tokens = mix(rng, unique)
  return {
    prompt,
    answer: shapeName(answer),
    choices: tokens.map(shapeName),
    shapes: tokens,
    skill,
    explain,
    restate: shapeName(answer),
    ...extra,
  }
}

const PATTERNS: Record<Level, readonly string[]> = { 1: ['AB', 'AAB', 'ABB'], 2: ['ABC', 'AABB', 'ABB', 'AAB'], 3: ['ABCD', 'AABC', 'ABBC', 'AABBC'] }

function distinctTokens(rng: Rng, n: number): ShapeToken[] {
  const shapes = mix(rng, SHAPES)
  const tones = mix(rng, TONES)
  return Array.from({ length: n }, (_, i) => ({ shape: shapes[i % shapes.length] as ShapeKind, tone: tones[i % tones.length] as ShapeTone, filled: true }))
}

export const pattern: Generator = (rng, level) => {
  const unit = one(rng, PATTERNS[level])
  const letters = [...new Set(unit)]
  const tokens = distinctTokens(rng, letters.length)
  const at = (k: number): ShapeToken => tokens[letters.indexOf(unit[k % unit.length] as string)] as ShapeToken
  const shown = level === 1 ? 5 + int(rng, 0, 1) : 6 + int(rng, 0, 2)
  const items = Array.from({ length: shown }, (_, k) => at(k))
  const answer = at(shown)
  const lookalike: ShapeToken = { ...answer, tone: (TONES.find((t) => t !== answer.tone && !tokens.some((x) => x.tone === t)) ?? 'ink') as ShapeTone }
  const wrong = [...tokens.filter((t) => !sameToken(t, answer)), lookalike, { ...answer, filled: false }]
  return shapeQuestion(rng, 'logic.pattern', 'What comes next?', answer, wrong, `The pattern repeats ${unit.split('').join(' ')}. Next comes the ${shapeName(answer)}.`, {
    visual: { kind: 'shapes', items: [...items, answer], blank: shown },
    level,
  })
}

interface Seq {
  readonly terms: number[]
  readonly next: number
  readonly rule: string
  readonly wrong: number[]
}

function arithmetic(rng: Rng, steps: readonly number[], down: boolean): Seq {
  const step = one(rng, steps)
  const start = down ? int(rng, 4 * step + 1, 4 * step + 30) : int(rng, 0, 20)
  const d = down ? -step : step
  const terms = [0, 1, 2, 3].map((k) => start + k * d)
  const last = terms[3] as number
  const next = last + d
  const rule = down ? `${step} less` : `${step} more`
  return { terms, next, rule: `Each number is ${rule} than the one before: ${last} ${down ? '−' : '+'} ${step} = ${next}.`, wrong: [next + 1, next - 1, last - d, last + 2 * d] }
}

function alternating(rng: Rng): Seq {
  const a = int(rng, 1, 5)
  const b = int(rng, a + 1, 10)
  const start = int(rng, 1, 15)
  const terms = [start, start + a, start + a + b, start + 2 * a + b, start + 2 * a + 2 * b]
  const next = start + 3 * a + 2 * b
  const last = terms[4] as number
  return { terms, next, rule: `The steps go +${a}, +${b}, +${a}, +${b}. Next is +${a}: ${last} + ${a} = ${next}.`, wrong: [last + b, last + a + b, next + 1] }
}

function geometric(rng: Rng): Seq {
  if (rng() < 0.35) {
    const s = int(rng, 1, 4)
    const terms = [s, s + 1, s + 2, s + 3].map((n) => n * n)
    const n = s + 4
    const last = terms[3] as number
    return { terms, next: n * n, rule: `These are square numbers: ${n} ${TIMES} ${n} = ${n * n}.`, wrong: [last + (last - (terms[2] as number)), n * n + 1, n * n - n] }
  }
  const r = one(rng, [2, 3])
  const s = int(rng, 1, r === 2 ? 6 : 3)
  const terms = [0, 1, 2, 3].map((k) => s * r ** k)
  const last = terms[3] as number
  const diff = last - (terms[2] as number)
  return { terms, next: last * r, rule: `Each number is ${r} times the one before: ${last} ${TIMES} ${r} = ${last * r}.`, wrong: [last + diff, last + r, last * r + r] }
}

export const numseq: Generator = (rng, level) => {
  const seq =
    level === 1
      ? arithmetic(rng, [1, 2, 5, 10], rng() < 0.25)
      : level === 2
        ? rng() < 0.5
          ? arithmetic(rng, [3, 4, 5, 10, 25], rng() < 0.3)
          : alternating(rng)
        : rng() < 0.4
          ? alternating(rng)
          : geometric(rng)
  return numberItem(rng, {
    skill: 'logic.numseq',
    prompt: `What number comes next? ${seq.terms.join(', ')}, ?`,
    answer: seq.next,
    wrong: seq.wrong,
    explain: seq.rule,
    restate: String(seq.next),
    level,
  })
}

function oddShapes(rng: Rng): Question {
  const [base, other] = mix(rng, SHAPES) as [ShapeKind, ShapeKind]
  const tones = mix(rng, TONES)
  const by = one(rng, ['shape', 'colour', 'fill'] as const)
  const fill = rng() < 0.5
  let members: ShapeToken[]
  let odd: ShapeToken
  let reason: string
  if (by === 'shape') {
    members = tones.slice(0, 3).map((tone) => ({ shape: base, tone, filled: true }))
    odd = { shape: other, tone: tones[3] as ShapeTone, filled: true }
    reason = `The other three are ${base}s. The ${shapeName(odd)} is not.`
  } else if (by === 'colour') {
    const tone = tones[0] as ShapeTone
    members = mix(rng, SHAPES).slice(0, 3).map((shape) => ({ shape, tone, filled: true }))
    odd = { shape: base, tone: tones[1] as ShapeTone, filled: true }
    reason = `The other three are all ${TONE_WORD[tone]}. This one is ${TONE_WORD[odd.tone]}.`
  } else {
    members = mix(rng, SHAPES).slice(0, 3).map((shape, i) => ({ shape, tone: tones[i] as ShapeTone, filled: fill }))
    odd = { shape: base, tone: tones[3] as ShapeTone, filled: !fill }
    reason = `The other three are ${fill ? 'filled in' : 'outlines'}. This one is ${fill ? 'an outline' : 'filled in'}.`
  }
  return shapeQuestion(rng, 'logic.odd', 'Which one does not belong?', odd, members, reason, {})
}

function oddNumbers(rng: Rng, level: Level): Question {
  const rule = level === 1 ? one(rng, ['even', 'odd'] as const) : one(rng, ['even', 'odd', 'ten'] as const)
  const start = rule === 'ten' ? 10 * int(rng, 1, 5) : 2 * int(rng, 1, 10) + (rule === 'odd' ? 1 : 0)
  const step = rule === 'ten' ? 10 : 2
  const members = [start, start + step, start + step * int(rng, 2, 4)]
  const outlier = rule === 'even' || rule === 'ten' ? start + 2 * int(rng, 1, 5) + 1 : start + 2 * int(rng, 0, 4) + 1
  const word = rule === 'even' ? 'even numbers' : rule === 'odd' ? 'odd numbers' : 'in the 10 times table'
  return textItem(rng, {
    skill: 'logic.odd',
    prompt: 'Which number does not belong?',
    answer: String(outlier),
    wrong: members.map(String),
    explain: `The others are all ${word}. ${outlier} is not.`,
    level,
  })
}

export const odd: Generator = (rng, level) => {
  const q = level > 1 && rng() < 0.4 ? oddNumbers(rng, level) : oddShapes(rng)
  return { ...q, level }
}

export const grid: Generator = (rng, level) => {
  const shapes = mix(rng, SHAPES).slice(0, 3) as ShapeKind[]
  const tones = mix(rng, TONES).slice(0, 3) as ShapeTone[]
  const cells: ShapeToken[] = []
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cells.push({ shape: shapes[r] as ShapeKind, tone: tones[(c + (level === 3 ? r : 0)) % 3] as ShapeTone, filled: true })
  const gap = int(rng, 0, 8)
  const answer = cells[gap] as ShapeToken
  const wrong: ShapeToken[] = [
    { ...answer, tone: tones.find((t) => t !== answer.tone) as ShapeTone },
    { ...answer, shape: shapes.find((s) => s !== answer.shape) as ShapeKind },
    { ...answer, filled: false },
  ]
  const explain =
    level === 3
      ? `Each row has one shape, and each colour appears once in every row and column: ${shapeName(answer)}.`
      : `Each row has one shape. Each column has one colour. The gap needs a ${shapeName(answer)}.`
  return shapeQuestion(rng, 'logic.grid', 'Which one fills the gap?', answer, wrong, explain, {
    visual: { kind: 'grid', size: 3, cells: cells.map((c, i) => (i === gap ? null : c)) },
    level,
  })
}

export const balance: Generator = (rng, level) => {
  const [light, heavy] = mix(rng, ['circle', 'triangle', 'square', 'hexagon'] as const) as [string, string]
  const a = int(rng, 2, level === 3 ? 5 : 3)
  const k = int(rng, 2, level === 3 ? 6 : 4)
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

export const deduce: Generator = (rng, level) => {
  const item = one(rng, DEDUCE)
  return textItem(rng, { skill: 'logic.deduce', prompt: item.prompt, answer: item.answer, wrong: [...item.wrong], explain: item.explain, level })
}

export const LOGIC: Readonly<Record<string, Generator>> = {
  'logic.pattern': pattern,
  'logic.numseq': numseq,
  'logic.odd': odd,
  'logic.grid': grid,
  'logic.balance': balance,
  'logic.deduce': deduce,
}
