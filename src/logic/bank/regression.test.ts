/**
 * Round-2 regression scans (child critique N3, N5, N6, N7 and the list of 30 bad questions).
 * Each test scans many generated questions for one CLASS of defect, so a fixed bug cannot come back:
 * test-wise cues (longest choice, constant answer, free eliminations), machine-made misspellings,
 * "1 tens" grammar, a repeated answer, and a title that gives the answer away.
 * Samples are drawn once and shared, so every test stays well under the 5 s budget.
 */
import { beforeAll, describe, expect, test } from 'vitest'
import { seededRng } from '../testing'
import type { Question } from '../types'
import { COMMON_WORDS } from './commonWords'
import { DEDUCE } from './deduce'
import { BLOCKED_WORDS } from './language'
import { MEANING_1 } from './meaning1'
import { MEANING_2 } from './meaning2'
import { MEANING_3 } from './meaning3'
import { PASSAGES } from './reading'
import { generatorsFor, makeSet, type Band } from './select'
import { listMisspellings, usableListWords } from './wordList'
import { WORD_1, WORD_2, singular, word1Template } from './wordProblems'
import { listQuestion, REAL_WORDS } from './words'

const BANDS: readonly Band[] = [1, 2, 3]
const LEVELS = [1, 2, 3] as const
const SAMPLES = 120
const SUBJECTS = ['math', 'spelling', 'patterns'] as const

interface Sample {
  readonly band: Band
  readonly level: 1 | 2 | 3
  readonly skill: string
  readonly q: Question
}

let samples: Sample[] = []

beforeAll(() => {
  const out: Sample[] = []
  for (const subject of SUBJECTS)
    for (const band of BANDS)
      for (const [skill, gen] of Object.entries(generatorsFor(subject, band)))
        for (const level of LEVELS) {
          const rng = seededRng(band * 1000 + level * 100 + skill.length)
          for (let i = 0; i < SAMPLES; i++) out.push({ band, level, skill, q: gen(rng, level) })
        }
  samples = out
}, 60_000)

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[a-z]+/g) ?? []
const textOf = (q: Question): string[] => [q.prompt, q.sentence ?? '', q.explain ?? '', q.restate ?? '', ...q.choices]
const numbersIn = (text: string): number[] => (text.match(/\d+/g) ?? []).map(Number)

function uniqueLongest(q: Pick<Question, 'answer' | 'choices'>): boolean {
  const longest = Math.max(...q.choices.map((c) => c.length))
  return q.answer.length === longest && q.choices.filter((c) => c.length === longest).length === 1
}

describe('longest-choice bias (N6)', () => {
  for (const band of BANDS)
    test(`band ${band} reading: the answer is the unique longest choice in at most 33% of items`, () => {
      const items = PASSAGES[band].flatMap((p) => p.questions.map((q) => ({ answer: q.answer, choices: [q.answer, ...q.wrong] })))
      const share = items.filter(uniqueLongest).length / items.length
      expect(share, `band ${band}: ${(share * 100).toFixed(0)}%`).toBeLessThanOrEqual(0.33)
    })

  test('word-meaning banks: the answer is the unique longest choice in at most 40% of items', () => {
    for (const [name, bank] of [['meaning1', MEANING_1], ['meaning2', MEANING_2], ['meaning3', MEANING_3]] as const) {
      const items = bank.map((m) => ({ answer: m.answer, choices: [m.answer, ...m.wrong] }))
      const share = items.filter(uniqueLongest).length / items.length
      expect(share, name).toBeLessThanOrEqual(0.4)
    }
  })
})

describe('constant answer per skill (N6, Q29)', () => {
  test('no skill and level has one answer more than half of the time, and each has 3+ different answers', () => {
    const bySkill = new Map<string, string[]>()
    for (const s of samples) {
      const key = `${s.skill} band ${s.band} L${s.level}`
      bySkill.set(key, [...(bySkill.get(key) ?? []), s.q.answer])
    }
    for (const [key, answers] of bySkill) {
      const counts = new Map<string, number>()
      for (const a of answers) counts.set(a, (counts.get(a) ?? 0) + 1)
      const top = Math.max(...counts.values()) / answers.length
      expect(counts.size, `${key} has only ${counts.size} different answers`).toBeGreaterThanOrEqual(3)
      expect(top, `${key}: one answer is right ${(top * 100).toFixed(0)}% of the time`).toBeLessThanOrEqual(0.5)
    }
  })

  test('deduce puzzles: Yes, No and Can’t tell are each right a fair share of the time', () => {
    for (const level of [1, 2, 3] as const) {
      const yesNo = DEDUCE.filter((d) => d.level <= level && /^(Yes|No|Can’t tell)\b/.test(d.answer))
      const share = (re: RegExp): number => yesNo.filter((d) => re.test(d.answer)).length / yesNo.length
      expect(share(/^Yes\b/), `level ${level} Yes`).toBeGreaterThanOrEqual(0.25)
      expect(share(/^No\b/), `level ${level} No`).toBeLessThanOrEqual(0.5)
      if (level >= 2) expect(share(/^Can’t tell/), `level ${level} Can’t tell`).toBeGreaterThanOrEqual(0.2)
    }
    const rightWhenOffered = (re: RegExp): number => {
      const offered = DEDUCE.filter((d) => [d.answer, ...d.wrong].some((c) => re.test(c)))
      return offered.filter((d) => re.test(d.answer)).length / offered.length
    }
    expect(rightWhenOffered(/^No\b/), '"No" right when offered').toBeLessThanOrEqual(0.6)
    expect(rightWhenOffered(/^Can’t tell/), '"Can’t tell" right when offered').toBeGreaterThanOrEqual(0.25)
    expect(rightWhenOffered(/^Yes\b/), '"Yes" right when offered').toBeGreaterThanOrEqual(0.25)
  })
})

describe('impossible distractors (N6, Q12-Q16)', () => {
  test('rounding: every choice is a multiple of the rounding unit', () => {
    const rounds = samples.filter((s) => s.skill === 'math.round')
    expect(rounds.length).toBeGreaterThan(100)
    for (const { q } of rounds) {
      const unit = Number(/nearest (\d+)/.exec(q.prompt)?.[1])
      for (const c of q.choices) expect(Number(c) % unit, `${q.prompt} offers ${c}`).toBe(0)
    }
  })

  test('"together" and "in all" adding problems never offer one of the two parts', () => {
    let seen = 0
    for (const template of [...WORD_1, ...WORD_2]) {
      const rng = seededRng(5)
      for (let i = 0; i < 40; i++) {
        const p = template(rng)
        if (!/together|in all|for both|altogether/i.test(p.prompt) || /[×÷]/.test(p.explain)) continue
        seen++
        const given = numbersIn(p.prompt)
        for (const w of p.wrong.slice(0, 3)) expect(given, `${p.prompt} offers ${w}`).not.toContain(w)
      }
    }
    expect(seen).toBeGreaterThan(50)
  })

  test('displayed word-problem choices for "together" never include a given part', () => {
    const gen = generatorsFor('math', 2)['math.word1']
    const rng = seededRng(11)
    let seen = 0
    for (let i = 0; i < 600; i++) {
      const q = (gen as NonNullable<typeof gen>)(rng, 1)
      if (!/together|in all|for both/i.test(q.prompt) || !q.explain?.includes('+')) continue
      seen++
      const given = numbersIn(q.prompt)
      for (const c of q.choices.filter((x) => x !== q.answer)) expect(given, `${q.prompt} offers ${c}`).not.toContain(Number(c))
    }
    expect(seen).toBeGreaterThan(10)
  })

  test('the batches word problem varies, never says "1 batches", and every wrong answer is a real slip', () => {
    const gen = generatorsFor('math', 3)['math.word2'] as NonNullable<ReturnType<typeof generatorsFor>[string]>
    const prompts = new Set<string>()
    for (let i = 0; i < 600; i++) {
      const q = gen(seededRng(i), 1)
      if (!q.prompt.includes('grams of flour')) continue
      prompts.add(q.prompt)
      expect(q.prompt).not.toMatch(/\b1 batches\b/)
      const [per, bag] = numbersIn(q.prompt) as [number, number]
      const k = Number(/After (\d+) batch/.exec(q.prompt)?.[1])
      const slips = new Set([per * k, bag - per, bag + per * k, per, bag - per * (k - 1), bag - per * (k + 1), 500, 250, 750, 1500])
      for (const c of q.choices.filter((x) => x !== q.answer)) expect(slips.has(Number(c)), `${q.prompt} offers ${c}`).toBe(true)
    }
    expect(prompts.size).toBeGreaterThanOrEqual(8)
  })

  test('fraction pictures: no wrong answer names the same amount, and 4 parts never offer /5 or /6', () => {
    const fracs = samples.filter((s) => s.skill === 'math.frac1')
    for (const { q } of fracs) {
      const parts = (q.visual as { parts: number }).parts
      const [n, d] = q.answer.split('/').map(Number) as [number, number]
      for (const c of q.choices.filter((x) => x !== q.answer)) {
        const [a, b] = c.split('/').map(Number) as [number, number]
        expect(a * d, `${q.answer} vs ${c}`).not.toBe(b * n)
        expect(a, `${c} is not a proper fraction`).toBeLessThan(b)
      }
      if (parts === 4) expect(q.choices.some((c) => /\/5$|\/6$/.test(c)), q.choices.join(' ')).toBe(false)
    }
  })

  test('homophone items offer only real words (no wek, weke, noe, kno)', () => {
    const homophones = [...MEANING_2, ...MEANING_3].filter((m) => m.skill === 'words.homophone')
    expect(homophones.length).toBeGreaterThan(30)
    for (const m of homophones)
      for (const c of [m.answer, ...m.wrong]) {
        const w = c.toLowerCase().replace(/’/g, "'")
        expect(COMMON_WORDS.has(w) || REAL_WORDS.has(w), `${m.sentence}: "${c}" is not a word`).toBe(true)
      }
  })

  test('synonym and antonym items never offer a word taken straight from the sentence', () => {
    for (const m of [...MEANING_2, ...MEANING_3].filter((x) => x.skill === 'words.synonym' || x.skill === 'words.antonym')) {
      const sentence = wordsOf(m.sentence ?? '')
      for (const w of m.wrong) expect(sentence, `${m.prompt}: "${w}" comes straight from the sentence`).not.toContain(w)
    }
  })

  test('the answer appears exactly once in the choices, and choices are distinct ignoring case', () => {
    const offenders = samples
      .filter(({ q }) => q.choices.filter((c) => c === q.answer).length !== 1 || new Set(q.choices.map((c) => c.toLowerCase())).size !== q.choices.length)
      .map(({ q, skill }) => `${skill}: ${q.prompt} ${q.choices.join(' | ')}`)
    expect(offenders.slice(0, 5)).toEqual([])
    for (const band of BANDS)
      for (const p of PASSAGES[band])
        for (const q of p.questions) {
          expect([q.answer, ...q.wrong].filter((c) => c === q.answer), p.id).toHaveLength(1)
          expect(new Set([q.answer, ...q.wrong]).size, `${p.id}: ${q.prompt}`).toBe(q.wrong.length + 1)
        }
  })
})

describe('misspellings are plausible (N3, Q24, Q25)', () => {
  const WORDS = [
    'garden', 'planet', 'pencil', 'thunder', 'friend', 'said', 'which', 'they', 'busy', 'island', 'Wednesday', 'February', 'Knife', 'Paris',
    'New York', 'ice cream', 'climb', 'light', 'their', 'because', 'people', 'school', 'again', 'house', 'was', 'go', 'a lot', 'cat', 'sun', 'beautiful',
  ]
  const wrongs = new Map<string, string[]>()
  beforeAll(() => {
    const rng = seededRng(99)
    const avoid = new Set(WORDS.flatMap((x) => x.toLowerCase().split(' ')))
    for (const w of WORDS) wrongs.set(w, Array.from({ length: 60 }, () => listMisspellings(rng, w, REAL_WORDS, avoid)).flat())
  })

  test('never double the first letter, or a letter English does not double, or triple a letter', () => {
    for (const [word, list] of wrongs)
      for (const w of list)
        for (const part of w.split(' ')) {
          expect(part[0]?.toLowerCase(), `${word} -> ${w}`).not.toBe(part[1]?.toLowerCase())
          for (const m of part.toLowerCase().matchAll(/([aiuyhkwjqvxc])\1/g)) expect(word.toLowerCase().includes(m[0]), `${word} -> ${w}: ${m[0]}`).toBe(true)
          expect(/(.)\1\1/.test(part), `${word} -> ${w}: triple letter`).toBe(false)
        }
  })

  test('no final doubled consonant like saidd, theyy, Wednesdayy, New Yorkk (unless the word has it)', () => {
    for (const [word, list] of wrongs)
      for (const w of list) {
        const last = w.split(' ').pop() as string
        const typed = word.split(' ').pop() as string
        if (/(.)\1$/.test(last) && !/(.)\1$/.test(typed)) expect(/(ll|ss|ff|zz)$/.test(last.toLowerCase()), `${word} -> ${w}`).toBe(true)
      }
  })

  test('never a real word (plant, fried, thy), a blocked word, a bank word, or another word on the list', () => {
    for (const [word, list] of wrongs) {
      const typedParts = word.toLowerCase().split(' ')
      for (const w of list)
        for (const part of w.toLowerCase().split(' ')) {
          if (typedParts.includes(part)) continue // the untouched half of a two-word item
          expect(COMMON_WORDS.has(part), `${word} -> ${w} is a real word`).toBe(false)
          expect(REAL_WORDS.has(part), `${word} -> ${w} is in the word bank`).toBe(false)
          expect(BLOCKED_WORDS.has(part), `${word} -> ${w} is blocked`).toBe(false)
        }
    }
  })

  test('the quoted examples from the critique can no longer be produced', () => {
    const bad = ['ggarden', 'ffriend', 'ssaid', 'wwhich', 'tthey', 'bbusy', 'ppencil', 'iisland', 'saidd', 'theyy', 'plant', 'fried', 'thy', 'New Yyork', 'ice ccream', 'Wednesdayy', 'New Yorkk']
    const all = new Set([...wrongs.values()].flat().map((w) => w.toLowerCase()))
    for (const b of bad) expect(all.has(b.toLowerCase()), b).toBe(false)
  })

  test('a list question always has four choices with the right word once', () => {
    const rng = seededRng(3)
    for (const word of usableListWords(WORDS)) {
      const q = listQuestion(rng, word, 2)
      expect(q.choices, word).toHaveLength(4)
      expect(q.choices.filter((c) => c === word), word).toHaveLength(1)
    }
  })

  test('the spelling banks do not use errors children do not make (liyt, clib)', () => {
    const set = makeSet({ subject: 'spelling', band: 2, count: 10, rng: seededRng(1) })
    expect(set).toHaveLength(10)
    const all = JSON.stringify(MEANING_2) + JSON.stringify(set)
    for (const w of ['liyt', 'clib']) expect(all).not.toContain(w)
  })
})

describe('grammar: "1 <plural>" and verb agreement (N7, Q1-Q10)', () => {
  const NOUNS = 'tens|ones|hundreds|tenths|hundredths|spaces|batches|dots|apples|packs|groups|games|trays|bags|rows|weeks|days|hours|dollars|cents|books|pages'
  const ONE_PLURAL = new RegExp(`(^|[^\\d.,/])1 (${NOUNS})\\b`)
  const BAD_VERBS = /\b1 more fill\b|\b1 spaces are\b|\b[2-9] more fills\b|\b1 (ten|one|space|hundred) are\b/

  test('no generated prompt, choice, explanation or restatement says "1 tens", "1 ones", "1 spaces"...', () => {
    // One assertion over the whole sample: a thousand expect() calls per question would be slow.
    const offenders = samples.flatMap(({ q, skill }) => textOf(q).filter((t) => ONE_PLURAL.test(t) || BAD_VERBS.test(t)).map((t) => `${skill}: ${t}`))
    expect(offenders.slice(0, 5)).toEqual([])
  })

  test('make-ten explanations agree: "1 space is full", "9 spaces are full", "1 more fills"', () => {
    const frames = samples.filter((s) => s.skill === 'math.make10' && s.q.visual?.kind === 'tenframe')
    expect(frames.length).toBeGreaterThan(30)
    for (const { q } of frames) {
      const m = /^(\d+) spaces? (is|are) full\. (\d+) more (fills?) the ten-frame/.exec(q.explain ?? '')
      expect(m, q.explain).not.toBeNull()
      const [, a, be, missing, verb] = m as RegExpExecArray
      expect(be, q.explain).toBe(a === '1' ? 'is' : 'are')
      expect(verb, q.explain).toBe(missing === '1' ? 'fills' : 'fill')
      expect(q.explain?.includes(a === '1' ? '1 space is' : `${a} spaces are`)).toBe(true)
    }
  })

  test('place value and decimals read "1 ten", "1 one", "1 tenth", "1 hundredth" when the count is 1', () => {
    const rng = seededRng(21)
    const place = generatorsFor('math', 2)['math.place'] as NonNullable<ReturnType<typeof generatorsFor>[string]>
    const decimal = generatorsFor('math', 3)['math.decimal'] as NonNullable<ReturnType<typeof generatorsFor>[string]>
    const seen = { ten: false, one: false, tenth: false, hundredth: false }
    for (let i = 0; i < 600; i++)
      for (const q of [place(rng, 1), place(rng, 3), decimal(rng, 1), decimal(rng, 2)]) {
        const text = textOf(q).join(' ')
        if (/(^|\s)1 ten\b/.test(text)) seen.ten = true
        if (/(^|\s)1 one\b/.test(text)) seen.one = true
        if (/(^|\s)1 tenth\b/.test(text)) seen.tenth = true
        if (/(^|\s)1 hundredth\b/.test(text)) seen.hundredth = true
      }
    expect(seen).toEqual({ ten: true, one: true, tenth: true, hundredth: true })
  })

  test('subtraction explanations read "1 one" and "the 1 one stays"', () => {
    for (const { q, skill } of samples.filter((s) => s.skill.startsWith('math.sub100'))) {
      expect(q.explain, skill).not.toMatch(/\b1 ones\b|\b1 tens\b/)
      expect(q.explain, skill).not.toMatch(/\b1 one stay\b|\b[02-9] ones? stays\b/)
    }
  })

  test('word-problem templates never say "1 <plural>"', () => {
    for (const template of [...WORD_1, ...WORD_2])
      for (let i = 0; i < 80; i++) {
        const p = template(seededRng(i))
        expect(`${p.prompt} ${p.explain}`).not.toMatch(ONE_PLURAL)
      }
    const rng = seededRng(2)
    for (let i = 0; i < 100; i++) expect(word1Template(rng, 2)(rng).prompt).not.toMatch(ONE_PLURAL)
  })
})

describe('reading titles do not give the answer away (N5, Q23)', () => {
  const STOP = new Set(['what', 'which', 'this', 'that', 'with', 'from', 'their', 'there', 'about', 'story', 'passage', 'mostly', 'mainly', 'main', 'idea', 'friends', 'two', 'how', 'why', 'the', 'and', 'for', 'are', 'was', 'were', 'does', 'make', 'makes', 'some', 'others'])
  const content = (text: string): Set<string> => new Set(wordsOf(text).filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, '')))

  test('no main-idea answer shares two or more content words with its passage title', () => {
    let mains = 0
    for (const band of BANDS)
      for (const p of PASSAGES[band])
        for (const q of p.questions.filter((x) => x.skill === 'read.main')) {
          mains++
          const title = content(p.title)
          const shared = [...content(q.answer)].filter((w) => title.has(w))
          expect(shared.length, `${p.id} "${p.title}" -> "${q.answer}" shares ${shared.join(', ')}`).toBeLessThan(2)
        }
    expect(mains).toBeGreaterThan(15)
  })

  test('the seven band-3 titles from the critique were renamed', () => {
    const old = ['Tides', 'How seeds travel', 'Sink or float', 'How a fridge works', 'The paper bridge', 'The yellow leaves', 'Layers of the sea']
    const titles = new Set(PASSAGES[3].map((p) => p.title))
    for (const t of old) expect(titles.has(t), t).toBe(false)
  })
})

describe('the quoted questions (Q11, Q21, Q22, Q26)', () => {
  test('band-2 level-3 adding crosses into the hundreds and explains the hundreds', () => {
    const adds = samples.filter((s) => s.band === 2 && s.level === 3 && s.skill === 'math.add100')
    expect(adds.length).toBeGreaterThan(50)
    for (const { q } of adds) {
      const [a, b] = numbersIn(q.prompt) as [number, number]
      expect(Math.floor(((a % 100) + (b % 100)) / 100), q.prompt).toBe(1)
      expect(q.explain).toMatch(/Hundreds/)
    }
  })

  test('the late-book story counts two days: due Saturday, found Sunday evening, returned Monday', () => {
    const p = PASSAGES[3].find((x) => x.id === 'r3-overdue')
    expect(p?.text).toContain('due back on Saturday')
    expect(p?.text).toContain('Sunday evening')
  })

  test('the seasons question asks about seasons, and no choice is "a place that tilts away"', () => {
    const p = PASSAGES[2].find((x) => x.id === 'r2-seasons')
    expect(p?.questions.some((q) => /weather all year/.test(q.prompt))).toBe(false)
    expect(p?.questions.some((q) => q.wrong.includes('A place that tilts away'))).toBe(false)
  })
})

describe('word lists that start with a doubled letter', () => {
  test('"llama" still gets three misspellings and a full question', () => {
    const rng = seededRng(4)
    expect(listMisspellings(rng, 'llama', REAL_WORDS)).toHaveLength(3)
    expect(listQuestion(rng, 'llama', 2).choices).toHaveLength(4)
  })
  test('singular() fixes "1 X are" and leaves 21 alone', () => {
    expect(singular('so 1 pages are left')).toBe('so 1 page is left')
    expect(singular('21 cards are left')).toBe('21 cards are left')
  })
})
