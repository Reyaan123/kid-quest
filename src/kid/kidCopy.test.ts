import { describe, expect, it } from 'vitest'
import type { PlayState } from '../logic/schedule'
import { blockCopy, fromNow, kidClock, minutesText, minutesUnit, NOTE_TEXT, noteLine, streakText, wrongLine } from './copy'
import { diagnostics, MAX_ERRORS, readErrors, recordError } from './errors'
import { storedLevel } from './home'
import { jarName } from './jarKit'
import { dealToggle, pairsSize, pairsSizes, press, remainingPresses, solved } from './pairsLogic'
import { playableVideos } from './play'
import { outcomeLine, resultActions } from './results'
import { pickVoice, withChoices } from './speech'
import { isAuthFailure } from './syncCore'
import { seededRng } from '../logic/testing'

const memoryStorage = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) }
}

describe('kid copy', () => {
  it('pluralizes minutes everywhere', () => {
    expect(minutesText(1)).toBe('1 minute')
    expect(minutesText(2)).toBe('2 minutes')
    expect(minutesUnit(1)).toBe('minute')
    expect(jarName(1, 60, true)).toBe('1 minute in the jar. You can add up to 60 today.')
  })

  it('keeps the jar chip in minutes and seconds past an hour', () => {
    expect(kidClock(3715)).toBe('61:55')
    expect(kidClock(42)).toBe('0:42')
    expect(kidClock(-5)).toBe('0:00')
  })

  it('says "in 3 hours" for early readers', () => {
    const now = new Date('2026-12-03T12:00:00Z')
    expect(fromNow('2026-12-03T15:00:00Z', now)).toBe('in 3 hours')
    expect(fromNow('2026-12-03T12:40:00Z', now)).toBe('in 40 minutes')
    expect(fromNow('2026-12-03T12:00:20Z', now)).toBe('in 1 minute')
  })

  it('uses US English and no clock time for K–1 locked states', () => {
    const state = { block: 'before_window', canPlay: false, until: '2026-12-03T15:00:00Z' } as unknown as PlayState
    const kid = blockCopy(state, { parentName: 'alex', timeZone: 'UTC', minutesPerSet: 10, band1: true, now: new Date('2026-12-03T12:00:00Z') })
    expect(kid?.title).toBe('Play opens this afternoon, at 3:00 pm')
    const soon = blockCopy(state, { parentName: 'alex', timeZone: 'UTC', minutesPerSet: 10, band1: true, now: new Date('2026-12-03T14:20:00Z') })
    expect(soon?.title).toBe('Play opens in 40 minutes')
    const older = blockCopy(state, { parentName: 'alex', timeZone: 'UTC', minutesPerSet: 10 })
    expect(older?.title).toMatch(/^Play opens at 3:00/)
    const paused = blockCopy({ ...state, block: 'paused' } as PlayState, { parentName: 'alex', timeZone: 'UTC', minutesPerSet: 10 })
    expect(paused?.line).toContain('You can still practice.')
    for (const c of [kid, older, paused]) expect(JSON.stringify(c)).not.toMatch(/practise|colour|have another go/i)
  })

  it('has its own words for the daily play cap and an unknown block', () => {
    const ctx = { parentName: 'alex', timeZone: 'UTC', minutesPerSet: 10 }
    const cap = blockCopy({ block: 'play_cap', canPlay: false, canPractice: true, until: '2026-12-04T00:00:00Z' }, ctx)
    expect(cap?.title).toBe('That’s all the play for today')
    expect(cap?.line).toContain('You can still practice.')
    expect(cap?.homeLine).toBe('That’s all the play for today.')
    const closed = blockCopy({ block: 'closed', canPlay: false, canPractice: true, until: null }, ctx)
    expect(closed?.title).toBe('Play is closed right now')
    for (const c of [cap, closed]) expect(JSON.stringify(c)).not.toMatch(/practise|cap|limit/i)
  })

  it('says the grown-up’s note in one short sentence', () => {
    expect(noteLine('mom', 'do_a_set')).toBe('Mom says: Do a set first.')
    for (const text of Object.values(NOTE_TEXT)) expect(text).toMatch(/^[A-Z].{3,30}\.$/)
  })

  it('never shows a zero streak', () => {
    expect(streakText(0)).toBe('Start a streak today')
    expect(streakText(1)).toBe('1 day in a row')
  })

  it('quotes a sentence answer so its capital letter reads right', () => {
    expect(wrongLine('35', false)).toBe('Not this one. The answer is 35.')
    expect(wrongLine('The flag was hanging limp.', false)).toBe('Not this one. The answer is “The flag was hanging limp”.')
  })
})

describe('results', () => {
  const pass = { passed: true, stars: 3, secondsAwarded: 600, capped: false, queued: false, rejected: false, unrewarded: false, tooFast: false, streakDays: 2 }
  it('says exactly what was added', () => {
    expect(outcomeLine(pass, 4, 5, 4, 60)).toBe('That’s a pass. 10 minutes added to your jar.')
    expect(outcomeLine({ ...pass, secondsAwarded: 60 }, 5, 5, 4, 60)).toBe('Every one right. 1 minute added to your jar.')
    expect(outcomeLine({ ...pass, passed: false, secondsAwarded: 0 }, 2, 5, 4, 60)).toBe('You need 4 right to add minutes. Try again.')
  })
  it('makes "Try again" the first step after a miss', () => {
    expect(resultActions({ passed: false, canGo: true, subjectName: 'Math', lesson: false })).toEqual({ primary: 'Try again', secondary: 'Go play' })
    expect(resultActions({ passed: true, canGo: true, subjectName: 'Math', lesson: false })).toEqual({ primary: 'Go play', secondary: 'Another Math set' })
    expect(resultActions({ passed: true, canGo: false, subjectName: 'Math', lesson: false })).toEqual({ primary: 'Another Math set', secondary: null })
  })
})

describe('videos', () => {
  it('drops toddler videos and falls back to the band library', () => {
    const mine = playableVideos([{ id: 'XqZsoesa55w', title: 'Baby Shark Dance' }], 2)
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.some((v) => /baby shark/i.test(v.title))).toBe(false)
    expect(playableVideos([{ id: 'abc', title: 'How Volcanoes Work' }], 3)).toEqual([{ id: 'abc', title: 'How Volcanoes Work' }])
  })
})

describe('speech', () => {
  it('reads the answers as one calm sentence', () => {
    expect(withChoices('Which word rhymes with fish?', ['cup', 'fox', 'fin', 'dish'])).toBe('Which word rhymes with fish? cup, fox, fin, or dish.')
  })
  it('prefers a calm US voice', () => {
    const v = (name: string, lang = 'en-US') => ({ name, lang, localService: true }) as SpeechSynthesisVoice
    expect(pickVoice([v('Zarvox'), v('Samantha'), v('Daniel', 'en-GB')])?.name).toBe('Samantha')
    expect(pickVoice([v('Thomas', 'fr-FR')])).toBe(null)
  })
})

describe('auth loss', () => {
  it('spots a refused session, not a network failure', () => {
    expect(isAuthFailure({ ok: false, error: 'Something went wrong: permission denied for function kid_state' })).toBe(true)
    expect(isAuthFailure({ ok: false, error: 'JWT expired' })).toBe(true)
    expect(isAuthFailure({ ok: false, error: 'x', code: 'auth' })).toBe(true)
    expect(isAuthFailure({ ok: false, error: 'Can’t reach the server. Check the internet connection.' })).toBe(false)
    expect(isAuthFailure({ ok: false, error: 'Something went wrong: 14010 rows' })).toBe(false)
  })
})

describe('error ring buffer', () => {
  it('keeps the newest 50 and reports them as text', () => {
    const s = memoryStorage()
    for (let i = 0; i < MAX_ERRORS + 5; i++) recordError(s, 'test', new Error(`boom ${i}`), new Date(0))
    const list = readErrors(s)
    expect(list).toHaveLength(MAX_ERRORS)
    expect(list[list.length - 1]?.message).toBe('Error: boom 54')
    expect(diagnostics(s, '2.1', 'UA')).toContain('50 recent errors')
  })
})

describe('home levels', () => {
  it('reads the level without loading the banks, and resets on a band change', () => {
    const raw = JSON.stringify({ version: 2, band: 2, subjects: { math: { level: 3 } } })
    expect(storedLevel(raw, 2, 'math')).toBe(3)
    expect(storedLevel(raw, 3, 'math')).toBe(1)
    expect(storedLevel(null, 2, 'math')).toBe(1)
  })
})

describe('games', () => {
  it('offers bigger Pairs boards to grow into', () => {
    expect(pairsSize(1).pairs).toBe(6)
    expect(pairsSizes(2).map((s) => s.pairs)).toEqual([8, 10, 15])
  })
  it('a Toggle deal is solved by its solution, and the hint follows the child’s taps', () => {
    const rng = seededRng(3)
    for (const level of [1, 5, 12, 25]) {
      const { board, solution } = dealToggle(rng, level)
      const size = Math.round(Math.sqrt(board.length))
      expect(solved(solution.reduce((b, i) => press(b, i, size), board))).toBe(true)
      const first = solution[0] as number
      expect(remainingPresses(solution, [first])).toEqual(solution.slice(1))
      const wrong = solution.includes(0) ? 1 : 0
      expect(remainingPresses(solution, [wrong])).toContain(wrong)
    }
  })
})
