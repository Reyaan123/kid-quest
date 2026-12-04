/** Math, band 2 (grades 2–3, CCSS 2.NBT, 2.MD.7, 2.G.3, 3.OA, 3.NF.1). Distractors follow PRODUCT 14.4. */
import type { Question, Rng } from '../types'
import { numberItem, textItem } from './item'
import type { Generator, Level } from './math1'
import { word1Template } from './wordProblems'
import { int, isAre, MINUS, one, plural, TIMES, verbS } from './util'

const tens = (n: number): number => Math.floor(n / 10) % 10
const ones = (n: number): number => n % 10

function addPair(rng: Rng, level: Level, carry: boolean): [number, number] {
  for (let guard = 0; guard < 80; guard++) {
    // Level 3 adds a 2-digit number to a 3-digit one (2.NBT.7); only the ones may carry.
    const a = level === 3 ? int(rng, 112, 879) : int(rng, 12, 89)
    const b = level === 1 ? int(rng, 2, 9) : level === 2 && !carry ? int(rng, 1, 7) * 10 : int(rng, 11, 89)
    const carries = ones(a) + ones(b) >= 10
    const tensCarry = tens(a) + tens(b) + (carries ? 1 : 0) >= 10
    // Level 3 plain adding crosses into the hundreds (the tens carry); band 2 never carries both places.
    const wantTensCarry = level === 3 && !carry
    if (carries === carry && tensCarry === wantTensCarry) return [a, b]
  }
  return carry ? [47, 38] : [34, 25]
}

export const add100: Generator = (rng, level) => {
  const [a, b] = addPair(rng, level, false)
  const sum = a + b
  return numberItem(rng, {
    skill: 'math.add100',
    prompt: `${a} + ${b} = ?`,
    answer: sum,
    // a − b is the wrong-operation slip; it is left out when it would be 0 or 1 (40 + 40 → 0 is absurd)
    wrong: [...(level === 3 ? [sum - 100] : []), sum + 1, sum - 1, ...(Math.abs(a - b) >= 2 ? [Math.abs(a - b)] : []), sum + 10, sum - 10],
    explain:
      level === 3
        ? `Ones: ${ones(a)} + ${ones(b)} = ${ones(a) + ones(b)}. Tens: ${tens(a)} + ${tens(b)} = ${tens(a) + tens(b)}, which makes 1 hundred. Hundreds: ${Math.floor(a / 100)} + 1 = ${Math.floor(sum / 100)}. ${sum}.`
        : `Ones: ${ones(a)} + ${ones(b)} = ${ones(a) + ones(b)}. Tens: ${tens(a)} + ${tens(b)} = ${tens(a) + tens(b)}. ${sum}.`,
    restate: `${a} + ${b} = ${sum}`,
    level,
  })
}

export const add100r: Generator = (rng, level) => {
  const [a, b] = addPair(rng, level, true)
  const sum = a + b
  const onesSum = ones(a) + ones(b)
  return numberItem(rng, {
    skill: 'math.add100r',
    prompt: `${a} + ${b} = ?`,
    answer: sum,
    // forgot the carried ten, added it twice, or slipped by one
    wrong: [sum - 10, sum + 10, sum + 1, sum - 1],
    explain: `${ones(a)} + ${ones(b)} = ${onesSum}, so write ${onesSum % 10} and carry 1 ten. ${tens(a)} + ${tens(b)} + 1 = ${tens(sum)} tens. ${sum}.`,
    restate: `${a} + ${b} = ${sum}`,
    level,
  })
}

function subPair(rng: Rng, level: Level, borrow: boolean): [number, number] {
  for (let guard = 0; guard < 80; guard++) {
    // Level 3 subtracts a 2-digit number from a 3-digit one (2.NBT.7); only the ones regroup.
    const a = level === 3 ? int(rng, 121, 989) : int(rng, 21, 98)
    const b = level === 1 ? int(rng, 2, 9) : level === 2 && !borrow ? int(rng, 1, 8) * 10 : int(rng, 11, Math.min(89, a - 1))
    const borrows = ones(a) < ones(b)
    if (borrows === borrow && b < a && tens(a) - (borrows ? 1 : 0) >= tens(b)) return [a, b]
  }
  return borrow ? [52, 17] : [68, 25]
}

export const sub100: Generator = (rng, level) => {
  const [a, b] = subPair(rng, level, false)
  const diff = a - b
  const explain =
    b < 10
      ? `${a} take away ${b}: ${ones(a)} ${MINUS} ${b} = ${plural(ones(diff), 'one')}, and the tens stay. ${diff}.`
      : ones(b) === 0
        ? `${plural(tens(a), 'ten')} ${MINUS} ${plural(tens(b), 'ten')} = ${plural(tens(diff), 'ten')}, and the ${plural(ones(a), 'one')} ${verbS(ones(a), 'stay')}. ${diff}.`
        : `Ones: ${ones(a)} ${MINUS} ${ones(b)} = ${ones(diff)}. Tens: ${tens(a)} ${MINUS} ${tens(b)} = ${tens(diff)}. ${diff}.`
  return numberItem(rng, {
    skill: 'math.sub100',
    prompt: `${a} ${MINUS} ${b} = ?`,
    answer: diff,
    wrong: [diff + 1, diff - 1, a + b, diff + 10, diff - 10],
    explain,
    restate: `${a} ${MINUS} ${b} = ${diff}`,
    level,
  })
}

export const sub100r: Generator = (rng, level) => {
  const [a, b] = subPair(rng, level, true)
  const diff = a - b
  // took the smaller ones digit from the bigger one (52 − 17 → 45), or traded without taking the ten away
  const flipped = a - (a % 100) + (tens(a) - tens(b)) * 10 + (ones(b) - ones(a))
  return numberItem(rng, {
    skill: 'math.sub100r',
    prompt: `${a} ${MINUS} ${b} = ?`,
    answer: diff,
    wrong: [flipped, diff + 10, diff - 10, diff + 1, diff - 1],
    explain:
      b < 10
        ? `Not enough ones to take ${b}, so trade a ten: ${ones(a) + 10} ${MINUS} ${b} = ${ones(diff)}, and ${plural(tens(diff), 'ten')} ${isAre(tens(diff))} left. ${diff}.`
        : `Not enough ones to take ${ones(b)}, so trade a ten: ${ones(a) + 10} ${MINUS} ${ones(b)} = ${ones(diff)}. Tens: ${tens(a) - 1} ${MINUS} ${tens(b)} = ${tens(diff)}. ${diff}.`,
    restate: `${a} ${MINUS} ${b} = ${diff}`,
    level,
  })
}

export const place: Generator = (rng, level) => {
  if (level === 1) {
    const t = int(rng, 1, 9)
    const o = int(rng, 1, 9)
    const n = t * 10 + o
    return numberItem(rng, {
      skill: 'math.place',
      prompt: `Which number has ${plural(t, 'ten')} and ${plural(o, 'one')}?`,
      answer: n,
      wrong: [o * 10 + t, t * 100 + o, t + o],
      explain: `${plural(t, 'ten')} ${isAre(t)} ${t * 10}, and ${plural(o, 'one')} more makes ${n}.`,
      level,
    })
  }
  if (level === 2) {
    for (let guard = 0; ; guard++) {
      // three different nonzero digits, so "the 5 in 854" points at one place only
      const n = guard < 100 ? int(rng, 112, 989) : 854
      const digits = String(n).split('').map(Number)
      const pos = guard < 100 ? int(rng, 0, 2) : 1
      const d = digits[pos] as number
      if (d === 0 || digits.includes(0) || new Set(digits).size < 3) continue
      const value = d * 10 ** (2 - pos)
      const word = ['hundreds', 'tens', 'ones'][pos]
      return numberItem(rng, {
        skill: 'math.place',
        prompt: `What is the value of the ${d} in ${n}?`,
        answer: value,
        wrong: [d, d * 10, d * 100, n].filter((x) => x !== value),
        explain: `The ${d} is in the ${word} place, so it is worth ${value}.`,
        level,
      })
    }
  }
  const h = int(rng, 1, 9)
  const o = int(rng, 1, 9)
  const n = h * 100 + o
  return numberItem(rng, {
    skill: 'math.place',
    prompt: `Which number is ${plural(h, 'hundred')}, 0 tens and ${plural(o, 'one')}?`,
    answer: n,
    wrong: [h * 10 + o, h * 100 + o * 10, h * 1000 + o],
    explain: `${plural(h, 'hundred')} ${isAre(h)} ${h * 100}. No tens, so write 0. Then ${plural(o, 'one')}: ${n}.`,
    level,
  })
}

export const skip: Generator = (rng, level) => {
  const step = level === 1 ? one(rng, [5, 10]) : level === 2 ? one(rng, [2, 5, 10, 100]) : one(rng, [2, 5, 10])
  const start = level === 3 ? int(rng, 1, 9) + step * int(rng, 0, 3) : step * int(rng, 1, 6)
  const seq = [0, 1, 2, 3].map((k) => start + k * step)
  const answer = start + 4 * step
  return numberItem(rng, {
    skill: 'math.skip',
    prompt: `Count by ${step}s: ${seq.join(', ')}, ?`,
    answer,
    wrong: [answer + step, answer + 1, answer - step + 1, answer + 10, answer - 1],
    explain: `Counting by ${step}s adds ${step} each time: ${seq[3]} + ${step} = ${answer}.`,
    level,
  })
}

const clockText = (h: number, m: number): string => `${h}:${String(m).padStart(2, '0')}`
const wrapHour = (h: number): number => ((h - 1 + 12) % 12) + 1

export const time: Generator = (rng, level) => {
  const h = int(rng, 1, 12)
  // half hours (warm-up), then quarter hours, then any 5 minutes (2.MD.7)
  const m = level === 1 ? one(rng, [0, 30]) : level === 2 ? one(rng, [15, 30, 45, 0]) : int(rng, 1, 11) * 5
  const answer = clockText(h, m)
  const minuteNumber = m === 0 ? 12 : m / 5
  const swapped = clockText(minuteNumber, ((h % 12) * 5) % 60)
  const readAsNumber = clockText(h, minuteNumber)
  const nextHour = clockText(wrapHour(h + 1), m)
  const explain =
    m === 0
      ? `The long hand is on 12, so it’s o’clock. The short hand points to ${h}: ${answer}.`
      : `The short hand is past ${h}. The long hand on ${minuteNumber} means ${m} minutes. ${answer}.`
  return textItem(rng, {
    skill: 'math.time',
    prompt: 'What time does the clock show?',
    answer,
    wrong: [swapped, readAsNumber, nextHour, clockText(wrapHour(h - 1), m)],
    explain,
    visual: { kind: 'clock', h, m },
    level,
  })
}

function groupsLine(groups: number, size: number): string {
  return Array.from({ length: groups }, (_, i) => size * (i + 1)).join(', ')
}

export function multItem(rng: Rng, skill: string, a: number, b: number, level: Level): Question {
  const product = a * b
  const groups = Math.min(a, b)
  const size = Math.max(a, b)
  return numberItem(rng, {
    skill,
    prompt: `${a} ${TIMES} ${b} = ?`,
    answer: product,
    // neighbouring facts and the add-instead slip
    wrong: [a * (b + 1), a * (b - 1), (a + 1) * b, (a - 1) * b, a + b],
    explain: `${a} ${TIMES} ${b} is ${groups} groups of ${size}: ${groupsLine(groups, size)}.`,
    visual: product <= 30 && level === 1 ? { kind: 'array', rows: a, cols: b } : undefined,
    restate: `${a} ${TIMES} ${b} = ${product}`,
    level,
  })
}

export const mult5: Generator = (rng, level) => {
  const b = level === 1 ? one(rng, [2, 10]) : one(rng, [2, 5, 10])
  const a = int(rng, 2, level === 3 ? 10 : 6)
  return rng() < 0.5 ? multItem(rng, 'math.mult5', a, b, level) : multItem(rng, 'math.mult5', b, a, level)
}

export const mult10: Generator = (rng, level) => {
  const pool = level === 1 ? [2, 3, 4, 5] : level === 2 ? [3, 4, 6] : [6, 7, 8, 9]
  return multItem(rng, 'math.mult10', one(rng, pool), int(rng, 2, 10), level)
}

const FRACTION_WORDS: Record<number, string> = { 2: 'halves', 3: 'thirds', 4: 'fourths', 6: 'sixths', 8: 'eighths' }

/** a/b and c/d name the same amount. */
export const sameValue = (a: number, b: number, c: number, d: number): boolean => a * d === b * c

/**
 * 2.G.3 and 3.NF.1. Level 1: one part shaded in halves, thirds or fourths (so the answer is not
 * always 1/2). Level 2: any part of halves, thirds or fourths. Level 3: sixths and eighths too.
 * Wrong answers: counted the unshaded parts, wrote shaded over unshaded, or miscounted the parts.
 * A wrong answer never names the same amount as the right one (2/4 is not wrong for 1/2).
 */
export const frac1: Generator = (rng, level) => {
  const parts = level === 3 ? one(rng, [3, 4, 6, 8]) : one(rng, [2, 3, 4])
  const shaded = level === 1 ? 1 : int(rng, 1, parts - 1)
  const answer = `${shaded}/${parts}`
  const unshaded = parts - shaded
  // Real slips first: counted the unshaded parts, shaded over unshaded, flipped it, miscounted the shaded
  // parts by one. Odd bottoms like n/5 for a shape cut in 4 only come last, when nothing real is left.
  const candidates: [number, number][] = [[unshaded, parts], [parts, shaded], [shaded + 1, parts], [shaded - 1, parts], [parts, unshaded]]
  if (shaded < unshaded) candidates.splice(1, 0, [shaded, unshaded])
  candidates.push([shaded, parts - 1], [unshaded, parts - 1], [shaded - 1, parts - 1], [shaded, parts + 1], [shaded + 1, parts + 1], [shaded, parts + 2])
  const wrong = candidates.filter(([n, d]) => d >= 2 && n >= 1 && n < d && !sameValue(n, d, shaded, parts)).map(([n, d]) => `${n}/${d}`)
  return textItem(rng, {
    skill: 'math.frac1',
    prompt: 'What fraction is shaded?',
    answer,
    wrong,
    explain: `The shape has ${parts} equal parts (${FRACTION_WORDS[parts]}) and ${shaded} ${shaded === 1 ? 'is' : 'are'} shaded: ${answer}.`,
    visual: { kind: 'fraction', shape: rng() < 0.5 ? 'bar' : 'circle', parts, shaded },
    level,
  })
}

export const evenOdd: Generator = (rng, level) => {
  const max = level === 1 ? 20 : level === 2 ? 50 : 99
  const wantEven = rng() < 0.5
  const fits = (n: number): boolean => (n % 2 === 0) === wantEven
  let answer = int(rng, 2, max)
  if (!fits(answer)) answer += answer < max ? 1 : -1
  const others = new Set<number>()
  for (let guard = 0; others.size < 3 && guard < 60; guard++) {
    // Level 3 traps: the tens digit has the parity we're asking about.
    const t = level === 3 ? (wantEven ? 2 * int(rng, 1, 4) : 2 * int(rng, 0, 4) + 1) : int(rng, 0, Math.floor(max / 10))
    const n = t * 10 + int(rng, 0, 9)
    if (n > 0 && n <= max && !fits(n)) others.add(n)
  }
  const kind = wantEven ? 'even' : 'odd'
  const last = answer % 10
  return textItem(rng, {
    skill: 'math.evenodd',
    prompt: `Which number is ${kind}?`,
    answer: String(answer),
    wrong: [...others].map(String),
    explain: `${answer} ends in ${last}, so it is ${kind}. Even numbers end in 0, 2, 4, 6 or 8.`,
    level,
  })
}

export const word1: Generator = (rng, level) => {
  const p = word1Template(rng, level)(rng)
  return numberItem(rng, { skill: 'math.word1', prompt: p.prompt, answer: p.answer, wrong: p.wrong, explain: p.explain, restate: p.restate, level })
}

export const MATH_2: Readonly<Record<string, Generator>> = {
  'math.add100': add100,
  'math.add100r': add100r,
  'math.sub100': sub100,
  'math.sub100r': sub100r,
  'math.place': place,
  'math.skip': skip,
  'math.time': time,
  'math.mult5': mult5,
  'math.mult10': mult10,
  'math.frac1': frac1,
  'math.evenodd': evenOdd,
  'math.word1': word1,
}
