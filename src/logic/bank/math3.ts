/** Math, band 3 (grades 4–5). Distractors follow PRODUCT 14.4. */
import type { Rng } from '../types'
import { numberItem, textItem } from './item'
import type { Generator, Level } from './math1'
import { multItem } from './math2'
import { WORD_2 } from './wordProblems'
import { DIVIDE, int, mix, one, TIMES } from './util'

export const mult12: Generator = (rng, level) => {
  const a = level === 1 ? 11 : level === 2 ? 12 : int(rng, 6, 12)
  const b = int(rng, level === 3 ? 6 : 2, 12)
  return rng() < 0.5 ? multItem(rng, 'math.mult12', a, b, level) : multItem(rng, 'math.mult12', b, a, level)
}

function twoByOne(rng: Rng, level: Level): [number, number] {
  for (let guard = 0; guard < 40; guard++) {
    const a = int(rng, level === 3 ? 31 : 12, level === 1 ? 44 : 89)
    const b = int(rng, 2, level === 1 ? 3 : 9)
    const carries = (a % 10) * b >= 10
    if (level === 1 ? !carries : carries) return [a, b]
  }
  return [23, 4]
}

export const mult2x1: Generator = (rng, level) => {
  const [a, b] = twoByOne(rng, level)
  const t = Math.floor(a / 10) * 10
  const o = a % 10
  const product = a * b
  return numberItem(rng, {
    skill: 'math.mult2x1',
    prompt: `${a} ${TIMES} ${b} = ?`,
    answer: product,
    wrong: [t * b + o, t * b, Number(`${(t / 10) * b}${o * b}`), product + 10, product - 10],
    explain: `${t} ${TIMES} ${b} = ${t * b} and ${o} ${TIMES} ${b} = ${o * b}. ${t * b} + ${o * b} = ${product}.`,
    restate: `${a} ${TIMES} ${b} = ${product}`,
    level,
  })
}

export const div: Generator = (rng, level) => {
  const divisor = level === 1 ? one(rng, [2, 5, 10]) : int(rng, level === 2 ? 3 : 6, level === 2 ? 6 : 12)
  const answer = int(rng, 2, level === 3 ? 12 : 10)
  const dividend = divisor * answer
  return numberItem(rng, {
    skill: 'math.div',
    prompt: `${dividend} ${DIVIDE} ${divisor} = ?`,
    answer,
    wrong: [answer + 1, answer - 1, dividend - divisor, divisor],
    explain: `Think: ${divisor} ${TIMES} what = ${dividend}? ${divisor} ${TIMES} ${answer} = ${dividend}, so the answer is ${answer}.`,
    restate: `${dividend} ${DIVIDE} ${divisor} = ${answer}`,
    level,
  })
}

const EQUIV_BASES: readonly (readonly [number, number])[] = [[1, 3], [1, 4], [2, 3], [3, 4], [2, 5]]

export const fracEquiv: Generator = (rng, level) => {
  const [n, d] = level === 1 ? ([1, 2] as const) : one(rng, EQUIV_BASES)
  const k = int(rng, 2, level === 3 ? 5 : 3)
  const answer = `${n * k}/${d * k}`
  return textItem(rng, {
    skill: 'math.fracequiv',
    prompt: `Which fraction is equal to ${n}/${d}?`,
    answer,
    wrong: [`${n + k}/${d + k}`, `${n * k}/${d}`, `${n}/${d * k}`, `${n + 1}/${d + 1}`],
    explain: `Multiply the top and the bottom by ${k}: ${n}/${d} = ${answer}.`,
    level,
  })
}

export const fracComp: Generator = (rng, level) => {
  if (level === 1) {
    const dens = mix(rng, [2, 3, 4, 5, 6, 8, 10]).slice(0, 4)
    const small = Math.min(...dens)
    const big = Math.max(...dens)
    return textItem(rng, {
      skill: 'math.fraccomp',
      prompt: 'Which fraction is the biggest?',
      answer: `1/${small}`,
      wrong: dens.filter((x) => x !== small).map((x) => `1/${x}`),
      explain: `Cutting into ${big} pieces makes smaller pieces than cutting into ${small}. 1/${small} is biggest.`,
      level,
    })
  }
  const d = one(rng, [5, 6, 8, 10, 12])
  const nums = mix(rng, Array.from({ length: d - 1 }, (_, i) => i + 1)).slice(0, 4)
  const top = Math.max(...nums)
  return textItem(rng, {
    skill: 'math.fraccomp',
    prompt: level === 2 ? 'Which fraction is the biggest?' : 'Which fraction is closest to 1?',
    answer: `${top}/${d}`,
    wrong: nums.filter((x) => x !== top).map((x) => `${x}/${d}`),
    explain: `All are cut into ${d} equal pieces, so the most pieces is biggest: ${top}/${d}.`,
    level,
  })
}

const dec = (n: number): string => String(Math.round(n * 1000) / 1000)

export const decimal: Generator = (rng, level) => {
  if (level === 1) {
    const t = int(rng, 1, 9)
    return textItem(rng, {
      skill: 'math.decimal',
      prompt: `How do you write ${t} tenths as a decimal?`,
      answer: dec(t / 10),
      wrong: [dec(t / 100), `${t}.0`, dec(1 + t / 10)],
      explain: `Tenths are the first place after the point: ${t} tenths is ${dec(t / 10)}.`,
      level,
    })
  }
  if (level === 2) {
    const h = int(rng, 1, 9)
    return textItem(rng, {
      skill: 'math.decimal',
      prompt: `How do you write ${h} hundredths as a decimal?`,
      answer: dec(h / 100),
      wrong: [dec(h / 10), dec(h / 1000), `${h}.00`],
      explain: `Hundredths are the second place after the point: ${h} hundredths is ${dec(h / 100)}.`,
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

export const round: Generator = (rng, level) => {
  const toHundred = level === 3
  const n = toHundred ? int(rng, 11, 98) * 10 + int(rng, 0, 9) : int(rng, 11, 98)
  const unit = toHundred ? 100 : 10
  const down = Math.floor(n / unit) * unit
  const rem = n - down
  const up = rem >= unit / 2
  const answer = up ? down + unit : down
  const digit = toHundred ? Math.floor(rem / 10) : rem
  return numberItem(rng, {
    skill: 'math.round',
    prompt: `Round ${n} to the nearest ${unit}.`,
    answer,
    wrong: [up ? down : down + unit, toHundred ? Math.round(n / 10) * 10 : n, answer + unit],
    explain: `${n} is between ${down} and ${down + unit}. The ${toHundred ? 'tens' : 'ones'} digit is ${digit}, so round ${up ? 'up' : 'down'} to ${answer}.`,
    level,
  })
}

export const area: Generator = (rng, level) => {
  const w = int(rng, 3, level === 1 ? 6 : 12)
  const h = int(rng, 2, level === 1 ? 5 : 9)
  const unit = level === 3 ? one(rng, ['m', 'ft'] as const) : 'cm'
  if (level > 1 && rng() < 0.5) {
    const p = 2 * (w + h)
    return numberItem(rng, {
      skill: 'math.area',
      prompt: `What is the perimeter of this rectangle in ${unit}?`,
      answer: p,
      wrong: [w * h, w + h, 2 * w + h],
      explain: `Perimeter adds all four sides: ${w} + ${h} + ${w} + ${h} = ${p}.`,
      visual: { kind: 'rect', w, h, unit },
      level,
    })
  }
  return numberItem(rng, {
    skill: 'math.area',
    prompt: `What is the area of this rectangle in square ${unit}?`,
    answer: w * h,
    wrong: [2 * (w + h), w + h, w * h + w],
    explain: `Area is length ${TIMES} width: ${w} ${TIMES} ${h} = ${w * h} squares.`,
    visual: { kind: 'rect', w, h, unit },
    level,
  })
}

export const word2: Generator = (rng, level) => {
  const p = one(rng, WORD_2)(rng)
  return numberItem(rng, { skill: 'math.word2', prompt: p.prompt, answer: p.answer, wrong: p.wrong, explain: p.explain, level })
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
