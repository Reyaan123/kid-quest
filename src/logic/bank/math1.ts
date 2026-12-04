/**
 * Math, band 1 (K–1, CCSS K.CC, K.OA, 1.OA, 1.NBT, K.G). Every generator takes a level 1–3 inside
 * the band. Wrong answers are slips a 5- to 7-year-old really makes; never an absurd number.
 */
import type { Question, Rng, ShapeKind } from '../types'
import { byLevel, numberItem, textItem } from './item'
import { int, isAre, MINUS, mix, one, plural, verbS } from './util'

export type Level = 1 | 2 | 3
export type Generator = (rng: Rng, level: Level) => Question

const countOn = (from: number, steps: number, dir: 1 | -1): string =>
  Array.from({ length: steps }, (_, i) => from + dir * (i + 1)).join(', ')

export const count: Generator = (rng, level) => {
  const n = byLevel(level, [int(rng, 3, 7), int(rng, 6, 12), int(rng, 11, 20)] as const)
  const groups = n > 10 ? [10, n - 10] : [n]
  const explain = n > 10 ? `A full row of 10 and ${n - 10} more makes ${n}.` : `Touch each dot once as you count. There are ${n}.`
  return numberItem(rng, {
    skill: 'math.count',
    prompt: 'How many dots?',
    answer: n,
    wrong: [n + 1, n - 1, n + 2, n - 2],
    explain,
    visual: { kind: 'dots', groups },
    restate: plural(n, 'dot'),
    level,
  })
}

/**
 * Addition wrong answers: counting slips (±1), the wrong operation only when it gives a real
 * number (never 0 for a double, never 1 for a near double), and tens confusion only from level 3.
 */
function addWrongs(a: number, b: number, sum: number, level: Level): number[] {
  const out = [sum + 1, sum - 1]
  if (Math.abs(a - b) >= 2) out.push(Math.abs(a - b))
  // tens confusion (8 + 5 → 18) only makes sense once the sum passes 10
  if (level === 3 && sum > 10 && Math.max(a, b) < 10) out.push(Math.max(a, b) + 10)
  out.push(sum + 2, sum - 2)
  return out.filter((n) => n > 0)
}

export const add10: Generator = (rng, level) => {
  const max = byLevel(level, [5, 8, 10] as const)
  // Pick the sum first so every answer from 2 to the top is equally likely.
  const sum = int(rng, 2, max)
  const a = int(rng, 1, sum - 1)
  const b = sum - a
  const big = Math.max(a, b)
  const small = Math.min(a, b)
  return numberItem(rng, {
    skill: 'math.add10',
    prompt: `${a} + ${b} = ?`,
    answer: sum,
    wrong: addWrongs(a, b, sum, level),
    explain: `Start at ${big} and count on ${small}: ${countOn(big, small, 1)}.`,
    visual: level < 3 ? { kind: 'dots', groups: [a, b] } : undefined,
    restate: `${a} + ${b} = ${sum}`,
    level,
  })
}

export const sub10: Generator = (rng, level) => {
  const top = byLevel(level, [5, 8, 10] as const)
  const a = int(rng, 3, top)
  const b = int(rng, 1, Math.min(level === 1 ? 2 : 4, a - 1))
  const diff = a - b
  return numberItem(rng, {
    skill: 'math.sub10',
    prompt: `${a} ${MINUS} ${b} = ?`,
    answer: diff,
    // added instead, counted one too many or too few, or did not take any away
    wrong: [a + b, diff + 1, diff - 1, a].filter((n) => n > 0),
    explain: `Start at ${a} and count back ${b}: ${countOn(a, b, -1)}.`,
    // `taken` dots are drawn crossed out, so the picture shows the take-away, not the start.
    visual: level < 3 ? { kind: 'dots', groups: [a], taken: b } : undefined,
    restate: `${a} ${MINUS} ${b} = ${diff}`,
    level,
  })
}

export const make10: Generator = (rng, level) => {
  const a = int(rng, level === 1 ? 5 : 1, 9)
  const missing = 10 - a
  const visual = level < 3
  return numberItem(rng, {
    skill: 'math.make10',
    prompt: `${a} + ? = 10`,
    answer: missing,
    wrong: [missing + 1, missing - 1, a, 10],
    max: 10,
    explain: visual
      ? `${plural(a, 'space')} ${isAre(a)} full. ${missing} more ${verbS(missing, 'fill')} the ten-frame: ${a} + ${missing} = 10.`
      : `Count on from ${a} to 10: ${countOn(a, missing, 1)}. That is ${missing} more.`,
    visual: visual ? { kind: 'tenframe', filled: a } : undefined,
    restate: `${a} + ${missing} = 10`,
    level,
  })
}

export const compare: Generator = (rng, level) => {
  const max = byLevel(level, [10, 20, 50] as const)
  const biggest = rng() < 0.5
  const picks = new Set<number>()
  const anchor = int(rng, 4, max)
  picks.add(anchor)
  for (const d of mix(rng, [1, 2, 3, 5, 10])) if (picks.size < 4 && anchor - d >= 1) picks.add(anchor - d)
  for (let n = 1; picks.size < 4; n++) picks.add(n)
  const nums = [...picks]
  const answer = biggest ? Math.max(...nums) : Math.min(...nums)
  const others = nums.filter((n) => n !== answer).sort((x, y) => x - y)
  const word = biggest ? 'biggest' : 'smallest'
  const relation = biggest ? 'more' : 'less'
  return textItem(rng, {
    skill: 'math.compare',
    prompt: `Which number is the ${word}?`,
    answer: String(answer),
    wrong: others.map(String),
    explain: `${answer} is ${relation} than ${others.join(', ')}.`,
    level,
  })
}

export const beforeAfter: Generator = (rng, level) => {
  const n = int(rng, byLevel(level, [2, 8, 20] as const), byLevel(level, [9, 19, 99] as const))
  const after = rng() < 0.5
  const answer = after ? n + 1 : n - 1
  return numberItem(rng, {
    skill: 'math.beforeafter',
    prompt: `What number comes just ${after ? 'after' : 'before'} ${n}?`,
    answer,
    wrong: [n, after ? n - 1 : n + 1, after ? n + 2 : n - 2],
    explain: after ? `Count up: ${n}, ${n + 1}. ${n + 1} comes just after ${n}.` : `Count up: ${n - 1}, ${n}. ${n - 1} comes just before ${n}.`,
    level,
  })
}

function add20Pair(rng: Rng, level: Level): [number, number] {
  if (level === 1) return rng() < 0.5 ? [10, int(rng, 1, 9)] : [int(rng, 1, 9), 10]
  if (level === 2) {
    const d = int(rng, 5, 9)
    return rng() < 0.5 ? [d, d] : [d, d + 1]
  }
  const a = int(rng, 7, 9)
  return [a, int(rng, 11 - a, 9)]
}

export const add20: Generator = (rng, level) => {
  const [a, b] = add20Pair(rng, level)
  const sum = a + b
  const big = Math.max(a, b)
  const small = Math.min(a, b)
  const toTen = 10 - big
  const explain =
    big === 10
      ? `10 and ${small} more makes ${sum}.`
      : a === b
        ? `${a} + ${a} is a double: ${sum}.`
        : Math.abs(a - b) === 1
          ? `${small} + ${small} = ${2 * small}, and 1 more is ${sum}.`
          : `${big} + ${toTen} makes 10, then ${small - toTen} more: ${sum}.`
  return numberItem(rng, {
    skill: 'math.add20',
    prompt: `${a} + ${b} = ?`,
    answer: sum,
    wrong: addWrongs(a, b, sum, level),
    explain,
    restate: `${a} + ${b} = ${sum}`,
    level,
  })
}

/** K.G.2 shapes only (no rhombus in K–1). Rectangle is never a wrong answer for a square: a square is one. */
type K1Shape = Extract<ShapeKind, 'circle' | 'triangle' | 'square' | 'hexagon'>

const SHAPE_FACTS: Record<K1Shape, { name: string; sides: number; fact: string; clue: string }> = {
  circle: { name: 'circle', sides: 0, fact: 'A circle is round. It has no sides and no corners.', clue: 'is round and has no corners' },
  triangle: { name: 'triangle', sides: 3, fact: 'A triangle has 3 sides and 3 corners.', clue: 'has 3 sides and 3 corners' },
  square: { name: 'square', sides: 4, fact: 'A square has 4 sides, all the same length, and 4 square corners.', clue: 'has 4 equal sides and 4 square corners' },
  hexagon: { name: 'hexagon', sides: 6, fact: 'A hexagon has 6 sides and 6 corners.', clue: 'has 6 sides and 6 corners' },
}

const K1_SHAPES: readonly K1Shape[] = ['circle', 'triangle', 'square', 'hexagon']

export const shapes: Generator = (rng, level) => {
  const pool: readonly K1Shape[] = level === 1 ? ['circle', 'triangle', 'square'] : K1_SHAPES
  const shape = one(rng, pool)
  const fact = SHAPE_FACTS[shape]
  const names = K1_SHAPES.filter((s) => s !== shape).map((s) => SHAPE_FACTS[s].name)
  const visual = { kind: 'shapes' as const, items: [{ shape, tone: 'math' as const, filled: false }] }
  if (level === 1)
    return textItem(rng, { skill: 'math.shapes', prompt: 'What is this shape called?', answer: fact.name, wrong: names, explain: fact.fact, visual, level })
  if (level === 3)
    return textItem(rng, { skill: 'math.shapes', prompt: `Which shape ${fact.clue}?`, answer: fact.name, wrong: names, explain: fact.fact, level })
  return numberItem(rng, {
    skill: 'math.shapes',
    prompt: shape === 'circle' ? 'How many corners does a circle have?' : `How many sides does this ${fact.name} have?`,
    answer: fact.sides,
    wrong: [fact.sides + 1, fact.sides - 1, fact.sides + 2, 4],
    explain: fact.fact,
    visual,
    level,
  })
}

export const MATH_1: Readonly<Record<string, Generator>> = {
  'math.count': count,
  'math.add10': add10,
  'math.sub10': sub10,
  'math.make10': make10,
  'math.compare': compare,
  'math.beforeafter': beforeAfter,
  'math.add20': add20,
  'math.shapes': shapes,
}
