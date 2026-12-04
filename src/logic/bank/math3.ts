/**
 * Math, band 3 (grades 4–5, CCSS 4.OA, 4.NBT.3/5/6, 4.NF.1/2/6/7, 4.MD.3). Band 3 starts where
 * band 2 ends, and each level is harder than the one before. Distractors follow PRODUCT 14.4.
 */
import type { Rng } from '../types'
import { numberItem, textItem } from './item'
import type { Generator, Level } from './math1'
import { multItem, sameValue } from './math2'
import { word2Template } from './wordProblems'
import { DIVIDE, int, mix, one, plural, TIMES } from './util'

export const mult12: Generator = (rng, level) => {
  // Mix the facts: level 1 is ×11 and the easy ×12 facts, level 2 is ×12 and the 7-9 tables against 11 and 12.
  const a = level === 1 ? one(rng, [11, 12]) : level === 2 ? one(rng, [12, 12, 7, 8, 9]) : int(rng, 6, 12)
  const b = level === 1 ? (a === 11 ? int(rng, 2, 9) : int(rng, 2, 5)) : level === 2 ? (a === 12 ? int(rng, 2, 12) : one(rng, [11, 12])) : int(rng, 6, 12)
  return rng() < 0.5 ? multItem(rng, 'math.mult12', a, b, level) : multItem(rng, 'math.mult12', b, a, level)
}

function twoByOne(rng: Rng, level: Level): [number, number] {
  for (let guard = 0; guard < 40; guard++) {
    const a = int(rng, 12, level === 1 ? 44 : 89)
    const b = int(rng, 2, level === 1 ? 3 : 9)
    const carries = (a % 10) * b >= 10
    if (level === 1 ? !carries : carries) return [a, b]
  }
  return [23, 4]
}

export const mult2x1: Generator = (rng, level) => {
  if (level === 3) {
    // 3-digit × 1-digit with partial products (4.NBT.5)
    // nonzero tens and ones, so every partial product means something
    const a = int(rng, 1, 4) * 100 + int(rng, 1, 9) * 10 + int(rng, 1, 9)
    const b = int(rng, 3, 9)
    const h = Math.floor(a / 100) * 100
    const t = Math.floor((a % 100) / 10) * 10
    const o = a % 10
    const product = a * b
    return numberItem(rng, {
      skill: 'math.mult2x1',
      prompt: `${a} ${TIMES} ${b} = ?`,
      answer: product,
      // dropped the ones product, dropped the tens product, or slipped a ten
      wrong: [h * b + t * b, h * b + o * b, product + 10, product - 10, product + 100],
      explain: `${h} ${TIMES} ${b} = ${h * b}, ${t} ${TIMES} ${b} = ${t * b}, ${o} ${TIMES} ${b} = ${o * b}. Add them: ${product}.`,
      restate: `${a} ${TIMES} ${b} = ${product}`,
      level,
    })
  }
  const [a, b] = twoByOne(rng, level)
  const t = Math.floor(a / 10) * 10
  const o = a % 10
  const product = a * b
  return numberItem(rng, {
    skill: 'math.mult2x1',
    prompt: `${a} ${TIMES} ${b} = ?`,
    answer: product,
    // ones not multiplied (80 + 3), ones product dropped (80), products written side by side (812), ±10
    wrong: [t * b + o, t * b, Number(`${(t / 10) * b}${o * b}`), product + 10, product - 10],
    explain: `${t} ${TIMES} ${b} = ${t * b} and ${o} ${TIMES} ${b} = ${o * b}. ${t * b} + ${o * b} = ${product}.`,
    restate: `${a} ${TIMES} ${b} = ${product}`,
    level,
  })
}

export const div: Generator = (rng, level) => {
  const divisor = level === 1 ? one(rng, [3, 4, 6]) : int(rng, level === 2 ? 6 : 7, level === 2 ? 9 : 12)
  const answer = int(rng, level === 1 ? 3 : 4, level === 3 ? 12 : 10)
  const dividend = divisor * answer
  return numberItem(rng, {
    skill: 'math.div',
    prompt: `${dividend} ${DIVIDE} ${divisor} = ?`,
    answer,
    wrong: [answer + 1, answer - 1, dividend - divisor, answer + 2],
    explain: `Think: ${divisor} ${TIMES} what = ${dividend}? ${divisor} ${TIMES} ${answer} = ${dividend}, so the answer is ${answer}.`,
    restate: `${dividend} ${DIVIDE} ${divisor} = ${answer}`,
    level,
  })
}

const EQUIV_BASES: Readonly<Record<Level, readonly (readonly [number, number])[]>> = {
  1: [[1, 2], [1, 3], [1, 4]],
  2: [[2, 3], [3, 4], [2, 5], [1, 5]],
  3: [[3, 5], [5, 6], [3, 8], [4, 5], [2, 7]],
}

export const fracEquiv: Generator = (rng, level) => {
  const [n, d] = one(rng, EQUIV_BASES[level])
  const k = int(rng, 2, level === 3 ? 5 : 4)
  const answer = `${n * k}/${d * k}`
  // added instead of multiplied, multiplied only one part
  const wrong = [
    [n + k, d + k],
    [n * k, d],
    [n, d * k],
    [n * k, d * k + 1],
    [n + 1, d + 1],
  ]
    .filter(([a, b]) => (a as number) < (b as number) && !sameValue(a as number, b as number, n, d))
    .map(([a, b]) => `${a}/${b}`)
  return textItem(rng, {
    skill: 'math.fracequiv',
    prompt: `Which fraction is equal to ${n}/${d}?`,
    answer,
    wrong,
    explain: `Multiply the top and the bottom by ${k}: ${n}/${d} = ${answer}.`,
    level,
  })
}

type Frac = readonly [number, number]
const fracText = ([n, d]: Frac): string => `${n}/${d}`
const value = ([n, d]: Frac): number => n / d
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))

/** Two fractions plus "They are equal", for a "Which is bigger?" item. */
function comparePair(rng: Rng, level: Level, a: Frac, b: Frac, explain: string) {
  const big = value(a) > value(b) ? a : b
  return textItem(rng, {
    skill: 'math.fraccomp',
    prompt: `Which is bigger: ${fracText(a)} or ${fracText(b)}?`,
    answer: fracText(big),
    wrong: [fracText(big === a ? b : a), 'They are equal'],
    explain,
    level,
  })
}

/**
 * 4.NF.2. Level 1: same numerator, different denominators (the "bigger bottom means bigger"
 * trap). Level 2: unlike denominators where one is a multiple of the other (3/4 vs 5/8).
 * Level 3: compare each to 1/2 (5/8 vs 3/7), or use a common denominator (2/3 vs 3/4).
 */
export const fracComp: Generator = (rng, level) => {
  if (level === 1) {
    const n = int(rng, 1, 3)
    const dens = mix(rng, [3, 4, 5, 6, 8, 10, 12].filter((d) => d > n)).slice(0, 4)
    const small = Math.min(...dens)
    return textItem(rng, {
      skill: 'math.fraccomp',
      prompt: 'Which fraction is the biggest?',
      answer: `${n}/${small}`,
      wrong: dens.filter((x) => x !== small).map((x) => `${n}/${x}`),
      explain: `Same top number, so compare piece sizes. Cutting into ${small} makes the biggest pieces: ${n}/${small}.`,
      level,
    })
  }
  if (level === 2) {
    // Now and then the two fractions really are equal, so "They are equal" is never a free elimination.
    if (rng() < 0.15) {
      const d = one(rng, [2, 3, 4, 5])
      const m = one(rng, [2, 3])
      const a: Frac = [one(rng, [1, d - 1]), d]
      const b: Frac = [a[0] * m, d * m]
      const pair = rng() < 0.5 ? ([a, b] as const) : ([b, a] as const)
      return textItem(rng, {
        skill: 'math.fraccomp',
        prompt: `Which is bigger: ${fracText(pair[0])} or ${fracText(pair[1])}?`,
        answer: 'They are equal',
        wrong: [fracText(a), fracText(b)],
        explain: `Make the bottoms match: ${fracText(a)} = ${fracText(b)}. They are the same amount.`,
        level,
      })
    }
    for (let guard = 0; guard < 100; guard++) {
      const d = one(rng, [2, 3, 4, 5, 6])
      const m = one(rng, [2, 3])
      const D = d * m
      const a: Frac = [int(rng, 1, d - 1), d]
      const b: Frac = [int(rng, 1, D - 1), D]
      const scaled = a[0] * m
      if (scaled === b[0] || Math.abs(scaled - b[0]) > 3 || gcd(a[0], d) > 1 || gcd(b[0], D) > 1) continue
      const pair = rng() < 0.5 ? ([a, b] as const) : ([b, a] as const)
      const bigger = scaled > b[0] ? fracText(a) : fracText(b)
      return comparePair(rng, level, pair[0], pair[1], `Make the bottoms match: ${fracText(a)} = ${scaled}/${D}. Compare ${scaled}/${D} and ${fracText(b)}: ${bigger} is bigger.`)
    }
    return comparePair(rng, level, [3, 4], [5, 8], 'Make the bottoms match: 3/4 = 6/8. Compare 6/8 and 5/8: 3/4 is bigger.')
  }
  for (let guard = 0; guard < 200; guard++) {
    const a: Frac = [int(rng, 1, 11), int(rng, 3, 12)]
    const b: Frac = [int(rng, 1, 11), int(rng, 3, 12)]
    if (gcd(a[0], a[1]) > 1 || gcd(b[0], b[1]) > 1) continue
    if (a[0] >= a[1] || b[0] >= b[1] || a[1] === b[1] || value(a) === value(b) || a[1] % b[1] === 0 || b[1] % a[1] === 0) continue
    const half = (f: Frac): number => Math.sign(2 * f[0] - f[1])
    const [big, small] = value(a) > value(b) ? [a, b] : [b, a]
    if (half(big) > 0 && half(small) < 0)
      return comparePair(rng, level, a, b, `${fracText(big)} is more than 1/2 and ${fracText(small)} is less than 1/2, so ${fracText(big)} is bigger.`)
    const D = a[1] * b[1]
    if (D > 48) continue
    return comparePair(rng, level, a, b, `Use ${D} as the bottom: ${fracText(a)} = ${a[0] * b[1]}/${D} and ${fracText(b)} = ${b[0] * a[1]}/${D}. ${fracText(big)} is bigger.`)
  }
  return comparePair(rng, level, [2, 3], [3, 4], 'Use 12 as the bottom: 2/3 = 8/12 and 3/4 = 9/12. 3/4 is bigger.')
}

const dec = (n: number): string => String(Math.round(n * 1000) / 1000)

export const decimal: Generator = (rng, level) => {
  if (level === 1) {
    const t = int(rng, 1, 9)
    if (rng() < 0.5)
      return textItem(rng, {
        skill: 'math.decimal',
        prompt: `Which fraction is the same as ${dec(t / 10)}?`,
        answer: `${t}/10`,
        wrong: [`${t}/100`, `1/${t + 1}`, `${t + 1}/10`],
        explain: `${dec(t / 10)} has ${plural(t, 'tenth')}, so it is ${t}/10.`,
        level,
      })
    return textItem(rng, {
      skill: 'math.decimal',
      prompt: `How do you write ${plural(t, 'tenth')} as a decimal?`,
      answer: dec(t / 10),
      wrong: [dec(t / 100), `${t}.0`, dec(1 + t / 10)],
      explain: `Tenths are the first place after the point: ${plural(t, 'tenth')} is ${dec(t / 10)}.`,
      level,
    })
  }
  if (level === 2) {
    // never a whole number of tenths (30 hundredths is a tenths question)
    const h = rng() < 0.3 ? int(rng, 1, 9) : int(rng, 1, 9) * 10 + int(rng, 1, 9)
    return textItem(rng, {
      skill: 'math.decimal',
      prompt: `How do you write ${plural(h, 'hundredth')} as a decimal?`,
      answer: dec(h / 100),
      wrong: [dec(h / 10), dec(h / 1000), `${h}.00`],
      explain: `Hundredths fill two places after the point: ${plural(h, 'hundredth')} is ${(h / 100).toFixed(2)}.`,
      level,
    })
  }
  const t = int(rng, 2, 8)
  const answer = dec(t / 10)
  return textItem(rng, {
    skill: 'math.decimal',
    prompt: 'Which number is the biggest?',
    answer,
    wrong: [dec((t - 1) / 10 + int(rng, 1, 9) / 100), dec(t / 100), dec((t - 1) / 10)],
    explain: `Compare tenths first: ${answer} has ${t} tenths, more than the others. Longer doesn’t mean bigger.`,
    level,
  })
}

/**
 * 4.NBT.3. Level 1: 3-digit numbers to the nearest 10. Level 2: 3-digit numbers to the nearest
 * 100. Level 3: 4-digit numbers to the nearest 100 or 1000. Never a number that is already round.
 */
export const round: Generator = (rng, level) => {
  const unit = level === 1 ? 10 : level === 2 ? 100 : one(rng, [100, 1000])
  const raw = level === 3 ? int(rng, 1001, 9889) : int(rng, 101, 989)
  // never a number that is already round
  const n = raw % 10 === 0 ? raw + int(rng, 1, 9) : raw
  const down = Math.floor(n / unit) * unit
  const rem = n - down
  const up = rem >= unit / 2
  const answer = up ? down + unit : down
  const place = unit === 10 ? 'ones' : unit === 100 ? 'tens' : 'hundreds'
  const digit = Math.floor(rem / (unit / 10))
  const smaller = unit / 10
  return numberItem(rng, {
    skill: 'math.round',
    prompt: `Round ${n} to the nearest ${unit}.`,
    answer,
    // rounded the wrong way, or rounded to the wrong place
    wrong: [up ? down : down + unit, ...(smaller >= 10 ? [Math.round(n / smaller) * smaller] : []), answer + unit, Math.round(n / (unit * 10)) * unit * 10, answer - unit].filter((x) => x > 0 && x < 10000 && x % unit === 0),
    unit,
    explain: `${n} is between ${down} and ${down + unit}. The ${place} digit is ${digit}, so round ${up ? 'up' : 'down'} to ${answer}.`,
    level,
  })
}

export const area: Generator = (rng, level) => {
  const w = int(rng, 3, level === 1 ? 6 : 12)
  const h = int(rng, 2, level === 1 ? 5 : 9)
  const unit = level === 3 ? one(rng, ['m', 'ft'] as const) : 'cm'
  const unitWord = unit === 'cm' ? 'centimeters' : unit === 'm' ? 'meters' : 'feet'
  if (level === 3 && rng() < 0.4) {
    // missing side from the area (4.MD.3)
    return numberItem(rng, {
      skill: 'math.area',
      prompt: `A rectangle has an area of ${w * h} square ${unitWord}. One side is ${w} ${unitWord}. How long is the other side?`,
      answer: h,
      wrong: [w * h - w, h + 1, h - 1, w * h + w],
      explain: `Area is length ${TIMES} width, so ${w} ${TIMES} ? = ${w * h}. ${w * h} ${DIVIDE} ${w} = ${h}.`,
      level,
    })
  }
  if (level > 1 && rng() < 0.5) {
    const p = 2 * (w + h)
    return numberItem(rng, {
      skill: 'math.area',
      prompt: `What is the perimeter of this rectangle in ${unitWord}?`,
      answer: p,
      wrong: [w * h, w + h, 2 * w + h],
      explain: `Perimeter adds all four sides: ${w} + ${h} + ${w} + ${h} = ${p}.`,
      visual: { kind: 'rect', w, h, unit },
      level,
    })
  }
  return numberItem(rng, {
    skill: 'math.area',
    prompt: `What is the area of this rectangle in square ${unitWord}?`,
    answer: w * h,
    wrong: [2 * (w + h), w + h, w * h + w],
    explain: `Area is length ${TIMES} width: ${w} ${TIMES} ${h} = ${w * h} squares.`,
    visual: { kind: 'rect', w, h, unit },
    level,
  })
}

export const word2: Generator = (rng, level) => {
  const p = word2Template(rng, level)(rng)
  return numberItem(rng, { skill: 'math.word2', prompt: p.prompt, answer: p.answer, wrong: p.wrong, explain: p.explain, restate: p.restate, level })
}

export const MATH_3: Readonly<Record<string, Generator>> = {
  'math.mult12': mult12,
  'math.mult2x1': mult2x1,
  'math.div': div,
  'math.fracequiv': fracEquiv,
  'math.fraccomp': fracComp,
  'math.decimal': decimal,
  'math.round': round,
  'math.area': area,
  'math.word2': word2,
}
