import { describe, expect, test } from 'vitest'
import { adaptLevel, levelFloor, START_LEVEL, type LevelState } from './bank/adaptivity'
import { PASSAGES } from './bank/reading'
import { makeSet, questionKey, type Answer } from './bank/select'
import { afterLeave, afterSet, CARRY_MS, emptyMemory, loadMemory, memoryKey, sanitizeMemory, saveMemory, SEEN_SETS, setInput } from './practiceMemory'
import type { StorageLike } from './store'
import { seededRng } from './testing'
import type { Question } from './types'

const set = (right: number, total = 5): boolean[] => Array.from({ length: total }, (_, i) => i < right)
const play = (state: LevelState, ...sets: boolean[][]): LevelState => sets.reduce(adaptLevel, state)

describe('levels can not be gamed (round-1 critique, UX 6)', () => {
  test('missing exactly one question per set still climbs: two 4-of-5 sets move up a level', () => {
    expect(play(START_LEVEL, set(4)).level).toBe(1)
    expect(play(START_LEVEL, set(4), set(4)).level).toBe(2)
    expect(play(START_LEVEL, set(4), set(4), set(4), set(4)).level).toBe(3)
  })
  test('one perfect set is not enough evidence on its own, two are', () => {
    expect(play(START_LEVEL, set(5)).level).toBe(1)
    expect(play(START_LEVEL, set(5), set(5)).level).toBe(2)
  })
  test('one thrown set never drops a level', () => {
    const at2 = play(START_LEVEL, set(5), set(5))
    expect(play(at2, set(0)).level).toBe(2)
    expect(play(at2, set(4), set(0)).level).toBe(2)
  })
  test('two failed sets in a row with a low rolling score drop one level, never below the floor', () => {
    const at3 = play(START_LEVEL, set(5), set(5), set(5), set(5))
    expect(at3.level).toBe(3)
    const dropped = play(at3, set(2), set(1))
    expect(dropped.level).toBe(2)
    expect(levelFloor(dropped.peak)).toBe(2)
    expect(play(dropped, set(0), set(0), set(0), set(0)).level).toBe(2)
  })
  test('level 1 is the floor of the band', () => {
    expect(play(START_LEVEL, set(0), set(0), set(0)).level).toBe(1)
  })
})

function memStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

const answersFor = (qs: readonly Question[], oks: readonly boolean[]): Answer[] => oks.map((ok, i) => ({ skill: qs[i]?.skill ?? 'x', ok }))

describe('practice memory', () => {
  test('a finished set uses the rolling rule (and the old one-set rule is gone from the flow)', () => {
    let mem = emptyMemory(2)
    for (let i = 0; i < 2; i++) {
      const qs = makeSet({ subject: 'math', band: 2, count: 5, rng: seededRng(i), ...setInput(mem, 'math', 0) })
      mem = afterSet(mem, 'math', qs, answersFor(qs, set(4)))
    }
    expect(mem.subjects.math.level).toBe(2)
  })
  test('leaving a set never moves the level, marks its questions seen, and brings the unanswered ones back first', () => {
    const now = 1_000_000
    let mem = emptyMemory(2)
    const qs = makeSet({ subject: 'math', band: 2, count: 5, rng: seededRng(3), ...setInput(mem, 'math', now) })
    mem = afterLeave(mem, 'math', qs, answersFor(qs, [false, false]), now)
    expect(mem.subjects.math.level).toBe(1)
    expect(mem.subjects.math.sinceMove).toEqual([])
    expect(mem.subjects.math.seen.flat()).toEqual(qs.map(questionKey))
    const next = makeSet({ subject: 'math', band: 2, count: 5, rng: seededRng(4), ...setInput(mem, 'math', now + 60_000) })
    expect(next.slice(0, 3).map(questionKey)).toEqual(qs.slice(2).map(questionKey))
    const later = makeSet({ subject: 'math', band: 2, count: 5, rng: seededRng(4), ...setInput(mem, 'math', now + CARRY_MS + 1) })
    expect(later.map(questionKey)).not.toContain(questionKey(qs[2] as Question))
  })
  test('re-rolling by leaving gives the same hard questions back, not easier new ones', () => {
    const now = 5_000
    let mem = emptyMemory(3)
    const first = makeSet({ subject: 'patterns', band: 3, count: 5, rng: seededRng(8), ...setInput(mem, 'patterns', now) })
    mem = afterLeave(mem, 'patterns', first, [], now)
    const again = makeSet({ subject: 'patterns', band: 3, count: 5, rng: seededRng(9), ...setInput(mem, 'patterns', now + 1000) })
    expect(again.map(questionKey)).toEqual(first.map(questionKey))
  })
  test('reading never repeats a passage until the whole band has been read (window of 30 sets)', () => {
    for (const band of [1, 2, 3] as const) {
      let mem = emptyMemory(band)
      const order: string[] = []
      const perSet = band === 1 ? 2 : 3
      const setsToExhaust = PASSAGES[band].length
      for (let i = 0; i < setsToExhaust; i++) {
        // Every third set is left part-way; each set starts after the carry-over window has passed.
        const now = i * (CARRY_MS + 1)
        const qs = makeSet({ subject: 'reading', band, count: perSet, rng: seededRng(i + band), ...setInput(mem, 'reading', now) })
        order.push(...new Set(qs.map((q) => q.passageId as string)))
        mem = i % 3 === 2 ? afterLeave(mem, 'reading', qs, answersFor(qs, [true]), now) : afterSet(mem, 'reading', qs, answersFor(qs, set(perSet, perSet)))
      }
      expect(new Set(order).size, `band ${band}`).toBe(PASSAGES[band].length)
      expect(SEEN_SETS).toBeGreaterThanOrEqual(30)
    }
  })
  test('math avoids what was seen in the last 30 sets while fresh questions remain', () => {
    const run = (remember: boolean): number => {
      let mem = emptyMemory(2)
      const keys: string[] = []
      for (let i = 0; i < 30; i++) {
        const input = setInput(mem, 'math', 0)
        const qs = makeSet({ subject: 'math', band: 2, count: 5, rng: seededRng(100 + i), ...input, seenKeys: remember ? input.seenKeys : [] })
        keys.push(...qs.map(questionKey))
        mem = afterSet(mem, 'math', qs, answersFor(qs, set(3)))
      }
      return new Set(keys).size / keys.length
    }
    expect(run(true)).toBeGreaterThan(0.9)
    expect(run(true)).toBeGreaterThan(run(false))
  })
  test('storage round trip, and an old src/kid/progress.ts save migrates', () => {
    const storage = memStorage()
    const mem = afterSet(emptyMemory(2), 'math', [], [])
    saveMemory(storage, 'kid-1', mem)
    expect(loadMemory(storage, 'kid-1', 2)).toEqual(mem)
    storage.setItem(memoryKey('kid-2'), JSON.stringify({ subjects: { math: { level: 3, history: [{ skill: 'math.div', ok: true }] } }, passages: [['r2-heart']] }))
    const old = loadMemory(storage, 'kid-2', 2)
    expect(old.subjects.math.level).toBe(3)
    expect(old.subjects.math.peak).toBe(3)
    expect(old.passages).toEqual([['r2-heart']])
    storage.setItem(memoryKey('kid-3'), '{not json')
    expect(loadMemory(storage, 'kid-3', 1)).toEqual(emptyMemory(1))
  })
  test('a new grade band starts the levels again but keeps what was read', () => {
    const at3 = { ...emptyMemory(2), subjects: { ...emptyMemory(2).subjects, math: { ...emptyMemory(2).subjects.math, level: 3 as const, peak: 3 as const } }, passages: [['r2-maps']] }
    const moved = sanitizeMemory(JSON.parse(JSON.stringify(at3)), 3)
    expect(moved.band).toBe(3)
    expect(moved.subjects.math.level).toBe(1)
    expect(moved.passages).toEqual([['r2-maps']])
  })
  test('tampered carry-over is dropped', () => {
    const raw = { band: 1, subjects: { math: { level: 1, carry: [{ prompt: 'x', choices: ['1'], answer: '2' }, { prompt: 2 }], carryUntil: 9e15 } } }
    expect(sanitizeMemory(raw, 1).subjects.math.carry).toEqual([])
  })
})

describe('carry-over from storage is rebuilt, never trusted', () => {
  test('markup or huge numbers in a stored visual drop the question', () => {
    const ok = { prompt: '2 + 2 = ?', choices: ['3', '4', '5'], answer: '4', skill: 'math.add10', visual: { kind: 'dots', groups: [2, 2] } }
    const bad = [
      { ...ok, visual: { kind: 'rect', w: '<img src=x onerror=alert(1)>', h: 3, unit: 'cm' } },
      { ...ok, visual: { kind: 'array', rows: 1e9, cols: 2 } },
      { ...ok, visual: { kind: 'evil' } },
      { ...ok, shapes: [{ shape: 'script', tone: 'math', filled: true }] },
      { ...ok, choices: Array.from({ length: 50 }, (_, i) => String(i)), answer: '1' },
    ]
    const raw = { band: 1, subjects: { math: { carry: [ok, ...bad], carryUntil: 2000 } } }
    const mem = sanitizeMemory(raw, 1, 1000)
    expect(mem.subjects.math.carry).toEqual([ok])
    expect(mem.subjects.math.carryUntil).toBe(2000)
  })
  test('a far-future expiry is capped at 30 minutes, and expired carry is dropped', () => {
    const q = { prompt: 'Q?', choices: ['a', 'b'], answer: 'a' }
    expect(sanitizeMemory({ subjects: { math: { carry: [q], carryUntil: 9e15 } } }, 1, 0).subjects.math.carryUntil).toBe(CARRY_MS)
    expect(sanitizeMemory({ subjects: { math: { carry: [q], carryUntil: 10 } } }, 1, 20).subjects.math.carry).toEqual([])
  })
})

describe('word lists the generator can not handle never hang a set', () => {
  test('accents, digits and one-letter entries are dropped, not looped on; capitals and two words are kept (API 14.4)', () => {
    const qs = makeSet({ subject: 'spelling', band: 2, count: 5, rng: seededRng(1), wordList: ['Mom', 'Wednesday', 'café', 'ice cream', 'x2', 'I', 'planet'] })
    expect(qs).toHaveLength(5)
    const list = qs.filter((q) => q.fromList)
    expect(list.length).toBe(3)
    for (const q of list) {
      expect(['Mom', 'Wednesday', 'ice cream', 'planet']).toContain(q.answer)
      // No wrong choice is the answer with other capitals.
      expect(q.choices.filter((c) => c.toLowerCase() === q.answer.toLowerCase())).toEqual([q.answer])
    }
  })
})
