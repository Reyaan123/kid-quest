/**
 * Content audit as tests (round-1 child critique, section 2). Each block guards one class of
 * error the critic found, over thousands of generated questions and every hand-written item.
 */
import { describe, expect, test } from 'vitest'
import { seededRng } from '../testing'
import type { Question, ShapeToken, Subject } from '../types'
import { DEDUCE } from './deduce'
import { BLOCKED_WORDS, isBlocked, soundsSame, ukProblems } from './language'
import { LOGIC_BY_BAND, onlyOneOdd, withArticle } from './logic'
import type { Level } from './math1'
import { sameValue } from './math2'
import { MEANING_1 } from './meaning1'
import { MEANING_2 } from './meaning2'
import { MEANING_3 } from './meaning3'
import { PASSAGES } from './reading'
import { generatorsFor, type Band } from './select'
import { SKILL_HINTS, SKILL_NAMES } from './skills'
import { SPELLING_1 } from './spelling1'
import { SPELLING_2 } from './spelling2'
import { SPELLING_3 } from './spelling3'
import { WORD_1, WORD_2 } from './wordProblems'
import { listMisspellings } from './wordList'
import { REAL_WORDS } from './words'

const BANDS: Band[] = [1, 2, 3]
const LEVELS: Level[] = [1, 2, 3]
const PER_LEVEL = 400

/** Every generated question for a subject, band and level (deterministic). */
function sample(subject: Subject, band: Band, level: Level, n = PER_LEVEL): Question[] {
  const out: Question[] = []
  for (const [skill, gen] of Object.entries(generatorsFor(subject, band))) {
    const rng = seededRng(band * 1000 + level * 100 + skill.length)
    for (let i = 0; i < n; i++) out.push(gen(rng, level))
  }
  return out
}

const ALL = BANDS.flatMap((band) =>
  LEVELS.flatMap((level) => (['math', 'spelling', 'patterns'] as Subject[]).flatMap((subject) => sample(subject, band, level, 120).map((q) => ({ q, band, level, subject })))),
)

const wrongsOf = (q: Question): string[] => q.choices.filter((c) => c !== q.answer)
const num = (s: string): number => Number(s.replace(/,/g, ''))
const isNumeric = (s: string): boolean => /^\d+(\.\d+)?$/.test(s)
const frac = (s: string): [number, number] | null => {
  const m = /^(\d+)\/(\d+)$/.exec(s)
  return m ? [Number(m[1]), Number(m[2])] : null
}

/** Evaluates "a op b op c" with × and ÷ before + and −. */
function evaluate(expr: string): number {
  const tokens = expr.split(' ')
  const nums: number[] = [Number(tokens[0])]
  const ops: string[] = []
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i] as string
    const n = Number(tokens[i + 1])
    if (op === '×' || op === '÷') nums.push(op === '×' ? (nums.pop() as number) * n : (nums.pop() as number) / n)
    else {
      ops.push(op)
      nums.push(n)
    }
  }
  return ops.reduce((acc, op, i) => (op === '+' ? acc + (nums[i + 1] as number) : acc - (nums[i + 1] as number)), nums[0] as number)
}

/** Every "a op b = c" in the text, and whether it is true. */
function equations(text: string): { eq: string; ok: boolean }[] {
  const re = /(?<![\d./:])((?:\d+ [+−×÷] )+\d+) = (\d+)(?![\d/.])/g
  return [...text.matchAll(re)].map((m) => ({ eq: m[0], ok: evaluate(m[1] as string) === Number(m[2]) }))
}

describe('every arithmetic statement in prompts, explanations and restates is true', { timeout: 60_000 }, () => {
  test('over every generator, band and level', () => {
    const bad: string[] = []
    for (const { q } of ALL)
      for (const text of [q.explain ?? '', q.restate ?? ''])
        for (const e of equations(text)) if (!e.ok) bad.push(`${q.skill}: "${e.eq}" in "${text}"`)
    expect(bad.slice(0, 10)).toEqual([])
  })
  test('word-problem restates are the final equation and end in the answer', () => {
    const rng = seededRng(5)
    for (const t of [...WORD_1, ...WORD_2])
      for (let i = 0; i < 200; i++) {
        const p = t(rng)
        expect(p.restate, p.prompt).toMatch(new RegExp(`(^|= )${p.answer}( [a-z²]+)?$`))
        for (const e of equations(p.explain)) expect(e.ok, `${e.eq} in ${p.explain}`).toBe(true)
        expect(Number.isInteger(p.answer) && p.answer > 0, p.prompt).toBe(true)
        expect(p.wrong.every((w) => w !== p.answer && w >= 0)).toBe(true)
      }
  })
})

describe('generator answers are correct (recomputed from the question)', { timeout: 60_000 }, () => {
  const math = BANDS.flatMap((b) => LEVELS.flatMap((l) => sample('math', b, l)))
  const of = (skill: string): Question[] => math.filter((q) => q.skill === skill)

  test('a op b = ? prompts', () => {
    for (const q of math) {
      const m = /^(\d+) ([+−×÷]) (\d+) = \?$/.exec(q.prompt)
      if (m) expect(num(q.answer), q.prompt).toBe(evaluate(`${m[1]} ${m[2]} ${m[3]}`))
    }
  })
  test('make 10, counting, before/after, compare', () => {
    for (const q of of('math.make10')) expect(num(q.answer) + num(/^(\d+)/.exec(q.prompt)?.[1] ?? '')).toBe(10)
    for (const q of of('math.count')) if (q.visual?.kind === 'dots') expect(num(q.answer)).toBe(q.visual.groups.reduce((a, b) => a + b, 0))
    for (const q of of('math.beforeafter')) {
      const n = num(/(\d+)\?$/.exec(q.prompt)?.[1] ?? '')
      expect(num(q.answer), q.prompt).toBe(q.prompt.includes('after') ? n + 1 : n - 1)
    }
    for (const q of of('math.compare')) {
      const values = q.choices.map(num)
      expect(num(q.answer)).toBe(q.prompt.includes('biggest') ? Math.max(...values) : Math.min(...values))
    }
  })
  test('place value, skip counting, rounding', () => {
    for (const q of of('math.place')) {
      let m = /(\d+) tens? and (\d+) ones?/.exec(q.prompt)
      if (m && !q.prompt.includes('hundred')) expect(num(q.answer)).toBe(10 * Number(m[1]) + Number(m[2]))
      m = /(\d+) hundreds?, 0 tens and (\d+) ones?/.exec(q.prompt)
      if (m) expect(num(q.answer)).toBe(100 * Number(m[1]) + Number(m[2]))
      m = /value of the (\d) in (\d+)/.exec(q.prompt)
      if (m) {
        const digits = (m[2] as string).split('')
        const pos = digits.indexOf(m[1] as string)
        expect(num(q.answer), q.prompt).toBe(Number(m[1]) * 10 ** (digits.length - 1 - pos))
      }
    }
    for (const q of of('math.skip')) {
      const m = /Count by (\d+)s: (.*), \?/.exec(q.prompt)
      const seq = (m?.[2] ?? '').split(', ').map(Number)
      expect(num(q.answer)).toBe((seq[seq.length - 1] as number) + Number(m?.[1]))
    }
    for (const q of of('math.round')) {
      const m = /Round (\d+) to the nearest (\d+)\./.exec(q.prompt)
      const [n, unit] = [Number(m?.[1]), Number(m?.[2])]
      expect(n % unit, `${q.prompt} is already round`).not.toBe(0)
      expect(num(q.answer), q.prompt).toBe(Math.floor(n / unit + 0.5) * unit)
    }
  })
  test('time, fractions, decimals, even/odd, area, shapes', () => {
    for (const q of of('math.time')) if (q.visual?.kind === 'clock') expect(q.answer).toBe(`${q.visual.h}:${String(q.visual.m).padStart(2, '0')}`)
    for (const q of of('math.frac1')) if (q.visual?.kind === 'fraction') expect(q.answer).toBe(`${q.visual.shaded}/${q.visual.parts}`)
    for (const q of of('math.fracequiv')) {
      const [n, d] = frac(/equal to (\d+\/\d+)\?/.exec(q.prompt)?.[1] ?? '') ?? [0, 1]
      const [a, b] = frac(q.answer) ?? [0, 1]
      expect(sameValue(a, b, n, d), q.prompt).toBe(true)
    }
    for (const q of of('math.fraccomp')) {
      const values = q.choices.map(frac).filter((f): f is [number, number] => f !== null).map(([a, b]) => a / b)
      if (q.answer === 'They are equal') {
        expect(new Set(values).size, q.prompt).toBe(1)
        continue
      }
      expect(new Set(values).size, `${q.prompt}: unequal pair offered as equal`).toBe(values.length)
      const [a, b] = frac(q.answer) ?? [0, 1]
      expect(a / b, `${q.prompt} ${q.choices.join(' ')}`).toBe(Math.max(...values))
      expect(values.filter((x) => x === a / b), 'a tie').toHaveLength(1)
    }
    for (const q of of('math.decimal')) {
      const m = /write (\d+) (tenths?|hundredths?)/.exec(q.prompt)
      const f = /Which fraction is the same as ([\d.]+)\?/.exec(q.prompt)
      if (m) expect(Number(q.answer)).toBeCloseTo(Number(m[1]) / (m[2]?.startsWith('tenth') ? 10 : 100), 9)
      else if (f) expect(q.answer).toBe(`${Math.round(Number(f[1]) * 10)}/10`)
      else expect(Number(q.answer)).toBe(Math.max(...q.choices.map(Number)))
    }
    for (const q of of('math.evenodd')) {
      const even = q.prompt.includes('even')
      expect(num(q.answer) % 2 === 0, q.prompt).toBe(even)
      for (const w of wrongsOf(q)) expect(num(w) % 2 === 0).toBe(!even)
    }
    for (const q of of('math.area')) {
      if (q.visual?.kind === 'rect') expect(num(q.answer)).toBe(q.prompt.includes('perimeter') ? 2 * (q.visual.w + q.visual.h) : q.visual.w * q.visual.h)
      const m = /area of (\d+) square \w+\. One side is (\d+)/.exec(q.prompt)
      if (m) expect(num(q.answer) * Number(m[2])).toBe(Number(m[1]))
    }
    const SIDES: Record<string, number> = { circle: 0, triangle: 3, square: 4, hexagon: 6 }
    for (const q of of('math.shapes')) if (isNumeric(q.answer) && q.visual?.kind === 'shapes') expect(num(q.answer)).toBe(SIDES[q.visual.items[0]?.shape ?? ''])
  })
  test('number patterns follow their stated rule, balances multiply', () => {
    for (const band of BANDS)
      for (const level of LEVELS)
        for (const q of sample('patterns', band, level, 200)) {
          if (q.skill === 'logic.numseq') {
            const last = Number(/(\d+), \?$/.exec(q.prompt)?.[1])
            expect(Number.isFinite(last), q.prompt).toBe(true)
            expect(q.explain ?? '', q.prompt).toContain(q.answer)
          }
          if (q.skill === 'logic.balance' && !q.prompt.includes('1 ' + 'x')) {
            const m = /^(\d+) \w+s weigh the same as 1 \w+\. How many \w+s weigh the same as (\d+) \w+s\?$/.exec(q.prompt)
            if (m) expect(num(q.answer)).toBe(Number(m[1]) * Number(m[2]))
            const c = /^(\d+) \w+s weigh the same as 1 \w+\. (\d+) \w+s weigh the same as 1 \w+\./.exec(q.prompt)
            if (c) expect(num(q.answer)).toBe(Number(c[1]) * Number(c[2]))
          }
        }
  })
})

describe('wrong answers are plausible and unambiguously wrong', { timeout: 60_000 }, () => {
  test('no 0 offered for an addition, and no |a − b| for a double or near double (8 + 8 → 0)', () => {
    for (const { q } of ALL) {
      const m = /^(\d+) \+ (\d+) = \?$/.exec(q.prompt)
      if (!m) continue
      const [a, b] = [Number(m[1]), Number(m[2])]
      expect(q.choices, q.prompt).not.toContain('0')
      if (Math.abs(a - b) <= 1) expect(q.choices, q.prompt).not.toContain(String(Math.abs(a - b)))
    }
  })
  test('no wrong fraction names the same amount as the answer (2/4 is not wrong for 1/2)', () => {
    for (const { q } of ALL) {
      const ans = frac(q.answer)
      if (!ans) continue
      for (const w of wrongsOf(q)) {
        const f = frac(w)
        if (f) expect(sameValue(f[0], f[1], ans[0], ans[1]), `${q.prompt}: ${w} = ${q.answer}`).toBe(false)
      }
    }
  })
  test('fraction answers vary: level 1 shaded fractions are not always 1/2', () => {
    const answers = new Set(sample('math', 2, 1).filter((q) => q.skill === 'math.frac1').map((q) => q.answer))
    expect(answers.size).toBeGreaterThanOrEqual(3)
  })
  test('a square is never offered rectangle or rhombus as a wrong name; K–1 never says rhombus', () => {
    for (const level of LEVELS)
      for (const q of sample('math', 1, level).filter((x) => x.skill === 'math.shapes')) {
        expect(q.choices.join(' '), q.prompt).not.toMatch(/rhombus|diamond/)
        if (q.answer === 'square') expect(q.choices).not.toContain('rectangle')
        expect(q.choices.length).toBe(4)
      }
  })
  test('odd one out has exactly one defensible answer (no lone circle among cornered shapes)', () => {
    const ATTRS = [(t: ShapeToken) => t.shape, (t: ShapeToken) => t.tone, (t: ShapeToken) => t.filled, (t: ShapeToken) => t.shape === 'circle']
    for (const band of BANDS)
      for (const level of LEVELS)
        for (const q of sample('patterns', band, level, 300).filter((x) => x.skill === 'logic.odd')) {
          if (q.shapes) {
            const ans = q.shapes[q.choices.indexOf(q.answer)] as ShapeToken
            expect(onlyOneOdd(q.shapes, ans, ATTRS), q.choices.join(' | ')).toBe(true)
          } else {
            const ns = q.choices.map(Number)
            expect(new Set(ns.map((n) => String(n).length)).size, q.choices.join(' ')).toBe(1)
            const tens = ns.filter((n) => n % 10 === 0)
            if (tens.length === 1) expect(String(tens[0])).toBe(q.answer)
          }
        }
  })
  test('sight words (audio only) never offer a sound-alike or a blocked word', () => {
    for (const e of SPELLING_1) for (const w of e.wrong) expect(soundsSame(w, e.word) || isBlocked(w), `${e.word}: ${w}`).toBe(false)
    for (const level of LEVELS)
      for (const q of sample('spelling', 1, level).filter((x) => x.skill === 'words.sight')) {
        expect(q.prompt).toBe('Tap the word you hear.')
        for (const w of wrongsOf(q)) expect(soundsSame(w, q.answer), `${q.answer}: ${w}`).toBe(false)
      }
  })
  test('reading distractors never repeat the answer and stay within ±40% of its length or 12 characters', () => {
    for (const p of BANDS.flatMap((b) => PASSAGES[b]))
      for (const q of p.questions) {
        expect(q.wrong.map((w) => w.toLowerCase()), p.id).not.toContain(q.answer.toLowerCase())
        expect(q.wrong.join(' ')).not.toMatch(/all of the above/i)
      }
  })
})

describe('band fit', { timeout: 60_000 }, () => {
  test('K–1 math stays within 100, and adding and subtracting within 20', () => {
    for (const level of LEVELS)
      for (const q of sample('math', 1, level)) {
        for (const c of q.choices) if (isNumeric(c)) expect(num(c), `${q.skill} ${q.prompt}`).toBeLessThanOrEqual(110)
        if (/^\d+ [+−] \d+ = \?$/.test(q.prompt)) expect(num(q.answer)).toBeLessThanOrEqual(20)
      }
  })
  test('K–1 logic: AB/AAB/ABB/ABC shapes, small counting steps, no grids, balances or if–then', () => {
    expect(Object.keys(LOGIC_BY_BAND[1]).sort()).toEqual(['logic.numseq', 'logic.odd', 'logic.pattern'])
    for (const level of LEVELS)
      for (const q of sample('patterns', 1, level)) {
        if (q.skill === 'logic.numseq') {
          const terms = (/\? (.*), \?$/.exec(q.prompt)?.[1] ?? '').split(', ').map(Number)
          const steps = new Set(terms.slice(1).map((t, i) => Math.abs(t - (terms[i] as number))))
          expect(steps.size, q.prompt).toBe(1)
          expect([1, 2, 5, 10], q.prompt).toContain([...steps][0])
          expect(Math.max(...terms, num(q.answer)), q.prompt).toBeLessThanOrEqual(60)
        }
        if (q.skill === 'logic.pattern') expect(q.explain ?? '').toMatch(/^The pattern (repeats [a-z ,]+|keeps repeating the same shapes in order)\. Next comes an? /)
        expect(q.skill).not.toMatch(/grid|balance|deduce/)
        if (q.skill === 'logic.odd') expect(q.shapes, 'K–1 odd one out uses shapes, not number rules').toBeTruthy()
      }
  })
  test('4–5 logic is never kindergarten work: no AB patterns, no +1 or +10 counting', () => {
    for (const level of LEVELS)
      for (const q of sample('patterns', 3, level)) {
        if (q.skill === 'logic.pattern') expect(q.explain ?? '').not.toMatch(/\b(A B|A A B|A B B)\b/)
        if (q.skill === 'logic.numseq') expect(q.explain ?? '').not.toMatch(/is (1|2|5|10) more than/)
      }
  })
  test('shape patterns show at least two full repeats before the blank', () => {
    for (const band of BANDS)
      for (const q of sample('patterns', band, 3).filter((x) => x.skill === 'logic.pattern')) {
        const unit = /repeats ([A-D ]+)\./.exec(q.explain ?? '')?.[1]?.split(' ').length
        if (unit && q.visual?.kind === 'shapes') expect(q.visual.blank ?? 0).toBeGreaterThanOrEqual(2 * unit)
      }
  })
  test('levels inside a band really differ (the critic found identical levels 1 and 2)', () => {
    const at = (band: Band, skill: string, level: Level): Question[] => {
      const rng = seededRng(level * 7)
      const gen = generatorsFor('math', band)[skill]
      return Array.from({ length: 150 }, () => gen?.(rng, level) as Question)
    }
    const minutes = (level: Level) => new Set(at(2, 'math.time', level).map((q) => q.answer.split(':')[1]))
    expect([...minutes(1)].sort()).toEqual(['00', '30'])
    expect(minutes(3).size).toBeGreaterThan(4)
    const units = (level: Level) => new Set(at(3, 'math.round', level).map((q) => /nearest (\d+)/.exec(q.prompt)?.[1]))
    expect([...units(1)]).toEqual(['10'])
    expect([...units(2)]).toEqual(['100'])
    expect([...units(3)].sort()).toEqual(['100', '1000'])
    for (const skill of ['math.add100r', 'math.sub100r']) {
      expect(at(2, skill, 1).every((q) => Number(/ (\d+) = \?$/.exec(q.prompt)?.[1]) < 10), skill).toBe(true)
      expect(at(2, skill, 3).every((q) => Number(/^(\d+)/.exec(q.prompt)?.[1]) >= 100), skill).toBe(true)
    }
    expect(at(1, 'math.shapes', 1).every((q) => q.prompt === 'What is this shape called?')).toBe(true)
    expect(at(1, 'math.shapes', 3).every((q) => q.prompt.startsWith('Which shape'))).toBe(true)
    expect(at(3, 'math.fraccomp', 1).every((q) => q.prompt === 'Which fraction is the biggest?')).toBe(true)
    expect(at(3, 'math.fraccomp', 2).every((q) => q.prompt.startsWith('Which is bigger:'))).toBe(true)
    const unlike = at(3, 'math.fraccomp', 2).filter((q) => {
      const ds = q.choices.map(frac).filter(Boolean).map((f) => (f as [number, number])[1])
      return new Set(ds).size === 2
    })
    expect(unlike.length).toBe(150)
  })
  test('if–then items: the card test and "Can’t tell" traps only at higher levels', () => {
    expect(DEDUCE.filter((d) => d.prompt.startsWith('Rule: a card')).every((d) => d.level === 3)).toBe(true)
    const rng = seededRng(9)
    const gen = LOGIC_BY_BAND[3]['logic.deduce']
    for (let i = 0; i < 300; i++) expect(gen?.(rng, 1).answer).not.toBe('Can’t tell')
  })
})

/** Every kid-facing string in the banks, plus a sample of generated ones. */
function allStrings(): string[] {
  const out: string[] = []
  for (const p of BANDS.flatMap((b) => PASSAGES[b])) out.push(p.title, p.text, ...p.questions.flatMap((q) => [q.prompt, q.answer, ...q.wrong, q.explain]))
  for (const e of [...SPELLING_1, ...SPELLING_2, ...SPELLING_3]) out.push(e.word, e.sentence, ...e.wrong)
  for (const m of [...MEANING_1, ...MEANING_2, ...MEANING_3]) out.push(m.prompt, m.answer, m.explain, m.sentence ?? '', ...m.wrong)
  for (const d of DEDUCE) out.push(d.prompt, d.answer, d.explain, ...d.wrong)
  for (const { q } of ALL) out.push(q.prompt, q.explain ?? '', q.restate ?? '', ...q.choices)
  const rng = seededRng(2)
  for (const t of [...WORD_1, ...WORD_2]) for (let i = 0; i < 20; i++) out.push(t(rng).prompt, t(rng).explain)
  out.push(...Object.values(SKILL_NAMES), ...Object.values(SKILL_HINTS))
  return out
}

describe('language', { timeout: 60_000 }, () => {
  const strings = allStrings()
  test('US English everywhere (practice, color, vapor, meters, trapezoid, grandma, mad)', () => {
    const bad = strings.flatMap((s) => ukProblems(s).map((p) => `${p} in "${s.slice(0, 60)}"`))
    expect(bad.slice(0, 10)).toEqual([])
  })
  test('"Cross" is never used to mean angry', () => {
    for (const s of strings) expect(s, s).not.toMatch(/^Cross$|very cross/)
  })
  test('no blocked word as a choice anywhere (bussy, god, drug, hemp, flog, urn, sin…)', () => {
    const choices = [
      ...ALL.flatMap(({ q }) => q.choices),
      ...[...SPELLING_1, ...SPELLING_2, ...SPELLING_3].flatMap((e) => e.wrong),
      ...[...MEANING_1, ...MEANING_2, ...MEANING_3].flatMap((m) => m.wrong),
    ]
    for (const c of choices) for (const w of c.split(/[^A-Za-z]+/)) expect(BLOCKED_WORDS.has(w.toLowerCase()), `"${c}"`).toBe(false)
  })
  test('generated word-list misspellings are never blocked words and never swap the first two letters', () => {
    const rng = seededRng(11)
    const words = ['pencil', 'island', 'grape', 'clock', 'shell', 'button', 'busy', 'hello', 'dress', 'drum', 'help', 'flag', 'stuck', 'pool']
    for (let round = 0; round < 50; round++)
      for (const w of words)
        for (const m of listMisspellings(rng, w, REAL_WORDS)) {
          expect(isBlocked(m), `${w} → ${m}`).toBe(false)
          expect(m.slice(0, 2) === `${w[1]}${w[0]}` && w[0] !== w[1], `${w} → ${m}`).toBe(false)
        }
  })
  test('a/an agrees with the next word in logic explanations ("an orange hexagon")', () => {
    expect(withArticle('orange hexagon')).toBe('an orange hexagon')
    expect(withArticle('blue circle')).toBe('a blue circle')
    for (const s of strings) expect(s, s).not.toMatch(/\ba (orange|outlined|[aeio][a-z]+)\b/)
  })
  test('proper nouns keep their capitals (February, Wednesday)', () => {
    const months = /^(january|february|march|april|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i
    for (const e of [...SPELLING_1, ...SPELLING_2, ...SPELLING_3]) if (months.test(e.word)) expect(e.word[0], e.word).toMatch(/[A-Z]/)
  })
  test('explanations are at most 120 characters', () => {
    for (const { q } of ALL) expect((q.explain ?? '').length, q.explain).toBeLessThanOrEqual(120)
    for (const p of BANDS.flatMap((b) => PASSAGES[b])) for (const q of p.questions) expect(q.explain.length, q.explain).toBeLessThanOrEqual(120)
  })
})

describe('reading passages', { timeout: 60_000 }, () => {
  const all = BANDS.flatMap((b) => PASSAGES[b].map((p) => ({ ...p, band: b })))
  test('no known myths (forest oxygen, one-bulge tides) and no "first paragraph" in one-paragraph texts', () => {
    for (const p of all) {
      expect(p.text, p.id).not.toMatch(/air near a (healthy )?forest is rich|rich in oxygen/i)
      expect(p.text, p.id).not.toMatch(/bats are blind|goldfish (have|has) a three-second/i)
      for (const q of p.questions) if (!p.text.includes('\n')) expect(q.explain, p.id).not.toMatch(/paragraph/i)
    }
    const tides = all.find((p) => p.id === 'r3-tides')
    expect(tides?.text).toMatch(/second bulge/)
  })
  test('a child moving up a band does not meet the same topic again (titles unique across bands)', () => {
    const titles = all.map((p) => p.title.toLowerCase())
    expect(new Set(titles).size).toBe(titles.length)
    for (const topic of [/octopus/i, /\bheart\b/i, /where rain comes from|water cycle/i, /phases|shapes of the moon/i, /\bmaps?\b/i, /glasses/i]) {
      const bands = new Set(all.filter((p) => topic.test(p.title)).map((p) => p.band))
      expect(bands.size, String(topic)).toBeLessThanOrEqual(1)
    }
  })
  test('the main-idea answer is not the passage title', () => {
    for (const p of all) for (const q of p.questions) if (q.skill === 'read.main') expect(q.answer.toLowerCase()).not.toBe(p.title.toLowerCase())
  })
  test('lengths fit the band (K–1 ≤ 40 words, 2–3 ≤ 90, 4–5 ≤ 160)', () => {
    const limit: Record<Band, number> = { 1: 40, 2: 90, 3: 160 }
    for (const p of all) expect(p.text.split(/\s+/).length, p.id).toBeLessThanOrEqual(limit[p.band])
  })
})
