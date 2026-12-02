import { describe, expect, it } from 'vitest'
import type { ChildRow } from '../shared/backend'
import {
  asAccent, initials, capitalize, cleanNickname, countdown, dailyProgress, formatCode, formatDuration,
  makeJoinCode, minutesLabel, normalizeCode, timeAgo,
} from './format'

const child = (over: Partial<ChildRow> = {}): ChildRow => ({
  id: 'c1', nickname: 'Pip', avatar: 'fox',
  settings: { minutesPerQuest: 10, dailyMaxMinutes: 60, questionsPerQuest: 5, passMark: 4, difficulty: 1 },
  videos: [], balance_seconds: 0, earned_date: '2026-12-01', earned_seconds: 900, stars: 0, quests_done: 0, locked: false,
  ...over,
})

describe('format', () => {
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0 min')
    expect(formatDuration(30)).toBe('Under 1 min')
    expect(formatDuration(600)).toBe('10 min')
    expect(formatDuration(3600)).toBe('1 h')
    expect(formatDuration(3900)).toBe('1 h 5 min')
    expect(formatDuration(Number.NaN)).toBe('0 min')
    expect(minutesLabel(0)).toBe('no time')
    expect(minutesLabel(600)).toBe('10 min')
  })

  it('computes daily progress only for today (UTC)', () => {
    const now = new Date('2026-12-01T10:00:00Z')
    expect(dailyProgress(child(), now)).toEqual({ earned: 900, cap: 3600, percent: 25 })
    expect(dailyProgress(child({ earned_date: '2026-11-30' }), now).earned).toBe(0)
    expect(dailyProgress(child({ earned_seconds: 99999 }), now).percent).toBe(100)
  })

  it('cleans nicknames and falls back on unknown accents', () => {
    expect(cleanNickname('  Pip \n  the   fox and friends 12345 ')).toHaveLength(20)
    expect(cleanNickname('a\u0000b')).toBe('ab')
    expect(asAccent('purple')).toBe('purple')
    expect(asAccent('fox')).toBe('blue')
    expect(initials('  sam  ')).toBe('S')
    expect(initials('ana maria lopez')).toBe('AL')
    expect(initials('')).toBe('?')
  })

  it('describes time ago', () => {
    const now = new Date('2026-12-01T12:00:00Z')
    expect(timeAgo('2026-12-01T11:59:50Z', now)).toBe('just now')
    expect(timeAgo('2026-12-01T11:30:00Z', now)).toBe('30 min ago')
    expect(timeAgo('2026-12-01T09:00:00Z', now)).toBe('3 h ago')
    expect(timeAgo('2026-11-30T11:00:00Z', now)).toBe('yesterday')
    expect(timeAgo('2026-11-27T11:00:00Z', now)).toBe('4 days ago')
    expect(timeAgo('2026-01-01T00:00:00Z', now)).not.toBe('')
    expect(timeAgo(null, now)).toBe('')
    expect(timeAgo('nope', now)).toBe('')
  })

  it('counts down to expiry', () => {
    expect(countdown(10_000 + 905_000, 10_000)).toEqual({ remaining: 905, expired: false, label: '15:05' })
    expect(countdown(1000, 5000)).toEqual({ remaining: 0, expired: true, label: '0:00' })
  })

  it('normalises and groups codes', () => {
    expect(normalizeCode(' ab-cd ef2gh99 ')).toBe('ABCDEF2G')
    expect(formatCode('abcdefgh')).toBe('ABCD EFGH')
    expect(formatCode('abc')).toBe('ABC')
  })

  it('makes join codes from the safe alphabet', () => {
    const code = makeJoinCode(Uint8Array.from([0, 1, 31, 32, 255, 100, 7, 8]))
    expect(code).toHaveLength(8)
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/)
    expect(code.startsWith('AB9A')).toBe(true)
  })

  it('capitalises', () => {
    expect(capitalize('math')).toBe('Math')
    expect(capitalize('')).toBe('')
  })
})
