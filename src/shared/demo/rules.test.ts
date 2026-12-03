import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULE, diffFlat, playStateAt, rulesChangePayload, streakDaysAt, validQuestDetail, validSchedule, validSettings, validWordList } from './rules'
import { addDays, instantOf, localParts, mondayOf } from './time'
import type { JsonObject } from './types'

const SCHED: JsonObject = { ...DEFAULT_SCHEDULE, enabled: true }
const child = (over: Partial<{ locked: boolean; locked_until: string | null; balance_seconds: number }> = {}) => ({
  schedule: SCHED, locked: false, locked_until: null, balance_seconds: 600, ...over,
})

// API.md 7.1 / supabase/tests/07_family.sql section 5
const FIXTURES: [string, string, Partial<{ locked: boolean; locked_until: string | null; balance_seconds: number }>, string, string | null][] = [
  ['2026-12-02T22:00:00Z', 'America/Los_Angeles', {}, 'before_window', '2026-12-02T23:00:00.000Z'],
  ['2026-12-03T00:00:00Z', 'America/Los_Angeles', {}, 'ok', null],
  ['2026-12-03T03:45:00Z', 'America/Los_Angeles', {}, 'after_window', '2026-12-03T23:00:00.000Z'],
  ['2026-12-03T04:00:00Z', 'America/Los_Angeles', {}, 'bedtime', '2026-12-03T15:00:00.000Z'],
  ['2026-12-03T14:00:00Z', 'America/Los_Angeles', {}, 'bedtime', '2026-12-03T15:00:00.000Z'],
  ['2026-12-05T17:00:00Z', 'America/Los_Angeles', {}, 'ok', null],
  ['2026-12-05T15:30:00Z', 'America/Los_Angeles', {}, 'before_window', '2026-12-05T16:00:00.000Z'],
  ['2026-12-05T03:45:00Z', 'America/Los_Angeles', {}, 'after_window', '2026-12-05T16:00:00.000Z'],
  ['2026-12-06T04:15:00Z', 'America/Los_Angeles', {}, 'after_window', '2026-12-06T16:00:00.000Z'],
  ['2026-12-06T04:30:00Z', 'America/Los_Angeles', {}, 'bedtime', '2026-12-06T15:00:00.000Z'],
  ['2026-12-03T00:00:00Z', 'America/Los_Angeles', { locked: true, locked_until: '2026-12-03T02:00:00.000Z' }, 'paused', '2026-12-03T02:00:00.000Z'],
  ['2026-12-03T02:30:00Z', 'America/Los_Angeles', { locked: true, locked_until: '2026-12-03T02:00:00.000Z' }, 'ok', null],
  ['2026-12-03T04:30:00Z', 'America/Los_Angeles', { locked: true, locked_until: '2026-12-03T02:00:00.000Z' }, 'bedtime', '2026-12-03T15:00:00.000Z'],
  ['2026-12-03T00:00:00Z', 'America/Los_Angeles', { locked: true }, 'paused', null],
  ['2026-12-03T00:00:00Z', 'America/Los_Angeles', { balance_seconds: 0 }, 'empty', null],
  ['2026-03-08T02:00:00Z', 'America/New_York', {}, 'bedtime', '2026-03-08T11:00:00.000Z'],
  ['2026-11-01T01:00:00Z', 'America/New_York', {}, 'bedtime', '2026-11-01T12:00:00.000Z'],
]

describe('playStateAt (play_state_at fixtures)', () => {
  it.each(FIXTURES)('%s in %s %o is %s until %s', (at, tz, over, block, until) => {
    const state = playStateAt(child(over), tz, Date.parse(at))
    expect(state).toEqual({ can_play: block === 'ok', can_practice: block !== 'bedtime', block, until })
  })

  it('ignores the windows when the schedule is off', () => {
    expect(playStateAt({ ...child(), schedule: DEFAULT_SCHEDULE }, 'America/Los_Angeles', Date.parse('2026-12-03T04:30:00Z')).block).toBe('ok')
  })

  it('treats every day as a free day when schoolDays is empty', () => {
    const s = { ...child(), schedule: { ...SCHED, schoolDays: [] } }
    // Wed 08:30 local: free window opens 08:00
    expect(playStateAt(s, 'America/Los_Angeles', Date.parse('2026-12-02T16:30:00Z')).block).toBe('ok')
  })
})

describe('time helpers', () => {
  it('splits family-local days by the zone, not UTC', () => {
    expect(localParts(Date.parse('2026-12-03T07:30:00Z'), 'America/Los_Angeles').date).toBe('2026-12-02') // 23:30 PT
    expect(localParts(Date.parse('2026-12-03T08:30:00Z'), 'America/Los_Angeles').date).toBe('2026-12-03') // 00:30 PT
  })

  it('resolves skipped and repeated wall times like Postgres', () => {
    // 02:30 does not exist on 8 Mar in New York: read with the offset before the jump (EST).
    expect(new Date(instantOf('2026-03-08', 2 * 3600 + 1800, 'America/New_York')).toISOString()).toBe('2026-03-08T07:30:00.000Z')
    // 01:30 happens twice on 1 Nov: the later (EST) reading.
    expect(new Date(instantOf('2026-11-01', 3600 + 1800, 'America/New_York')).toISOString()).toBe('2026-11-01T06:30:00.000Z')
  })

  it('finds Mondays and adds days across month ends', () => {
    expect(mondayOf('2026-12-06')).toBe('2026-11-30')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('streakDaysAt (07_family section 17)', () => {
  const weekdays = [1, 2, 3, 4, 5]
  const base = new Set(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07'])
  it.each([
    ['2026-12-02', 3], ['2026-12-03', 4], ['2026-12-05', 5], ['2026-12-07', 6], ['2026-12-08', 6], ['2026-12-09', 0],
  ] as const)('streak on %s is %i', (day, n) => {
    expect(streakDaysAt(base, weekdays, day)).toBe(n)
  })

  it('a weekend pass adds one', () => {
    expect(streakDaysAt(new Set([...base, '2026-12-05']), weekdays, '2026-12-07')).toBe(7)
  })

  it('with no school days set, every day counts', () => {
    expect(streakDaysAt(new Set(['2026-12-01', '2026-12-03']), [], '2026-12-03')).toBe(1)
  })
})

describe('validators', () => {
  it('match the schedule CHECK rules', () => {
    expect(validSchedule(DEFAULT_SCHEDULE)).toBe(true)
    const bad = (path: 'school' | 'free', key: string, value: string) => ({ ...DEFAULT_SCHEDULE, [path]: { ...(DEFAULT_SCHEDULE[path] as JsonObject), [key]: value } })
    expect(validSchedule(bad('school', 'playFrom', '19:30'))).toBe(false)
    expect(validSchedule(bad('free', 'bedtime', '23:35'))).toBe(false)
    expect(validSchedule(bad('free', 'bedtime', '23:30'))).toBe(true)
    expect(validSchedule(bad('school', 'bedtime', '19:00'))).toBe(false)
    expect(validSchedule({ ...DEFAULT_SCHEDULE, wake: '04:55' })).toBe(false)
    expect(validSchedule({ ...DEFAULT_SCHEDULE, wake: '09:30' })).toBe(true)
    expect(validSchedule({ ...DEFAULT_SCHEDULE, wake: '07:03' })).toBe(false)
    expect(validSchedule({ ...DEFAULT_SCHEDULE, extra: 1 })).toBe(false)
    expect(validSchedule({ ...DEFAULT_SCHEDULE, schoolDays: [1, 1] })).toBe(false)
  })

  it('match settings, word list and quest detail rules', () => {
    const s = { minutesPerQuest: 10, dailyMaxMinutes: 60, questionsPerQuest: 5, passMark: 4, difficulty: 1 }
    expect(validSettings(s)).toBe(true)
    expect(validSettings({ ...s, subjects: ['math'] })).toBe(true)
    expect(validSettings({ ...s, subjects: [] })).toBe(false)
    expect(validSettings({ ...s, subjects: ['art'] })).toBe(false)
    expect(validSettings({ ...s, dailyMaxMinutes: 4 })).toBe(false)
    expect(validWordList(['cat', "don't", 'ice-cream'])).toBe(true)
    expect(validWordList(['Cat', 'cat'])).toBe(false)
    expect(validWordList(['cat', 'cat'])).toBe(false)
    expect(validQuestDetail([{ s: 'math.add10', ok: true, q: '1 + 1 = ?', a: '2', c: '2' }])).toBe(true)
    expect(validQuestDetail([{ s: 'math.add10', ok: true, q: '1 < 2?', a: 'yes', c: 'yes' }])).toBe(false)
    expect(validQuestDetail([{ s: 'math.add10', ok: true, q: 'x', a: 'y', c: 'z', extra: 1 }])).toBe(false)
  })
})

describe('rules audit diff (07_family section 10)', () => {
  const settings: JsonObject = { minutesPerQuest: 10, dailyMaxMinutes: 60, questionsPerQuest: 5, passMark: 4, difficulty: 1 }
  it('logs exactly the changed keys', () => {
    expect(rulesChangePayload(settings, { ...settings, dailyMaxMinutes: 45 }, DEFAULT_SCHEDULE, DEFAULT_SCHEDULE))
      .toEqual({ changes: [{ key: 'dailyMaxMinutes', from: 60, to: 45 }] })
  })

  it('uses dotted schedule keys', () => {
    const next = { ...DEFAULT_SCHEDULE, enabled: true, school: { ...(DEFAULT_SCHEDULE.school as JsonObject), playFrom: '16:00' } }
    expect(rulesChangePayload(settings, settings, DEFAULT_SCHEDULE, next)).toEqual({
      changes: [{ key: 'schedule.enabled', from: false, to: true }, { key: 'schedule.school.playFrom', from: '15:00', to: '16:00' }],
    })
  })

  it('reports unset subjects as all four', () => {
    expect(rulesChangePayload(settings, { ...settings, subjects: ['math'] }, DEFAULT_SCHEDULE, DEFAULT_SCHEDULE)).toEqual({
      changes: [{ key: 'subjects', from: ['math', 'spelling', 'reading', 'patterns'], to: ['math'] }],
    })
  })

  it('returns null when nothing changed, and truncates huge diffs', () => {
    expect(rulesChangePayload(settings, { ...settings }, DEFAULT_SCHEDULE, { ...DEFAULT_SCHEDULE })).toBeNull()
    const big = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`k${String(i).padStart(2, '0')}`, 'x'.repeat(30)]))
    const payload = rulesChangePayload(settings, { ...settings, ...big }, DEFAULT_SCHEDULE, DEFAULT_SCHEDULE)
    expect(payload?.truncated).toBe(true)
    expect(JSON.stringify(payload).length).toBeLessThanOrEqual(1200)
    expect(diffFlat({ a: { b: 1 } }, { a: { b: 2 } })).toEqual([{ key: 'a.b', from: 1, to: 2 }])
  })
})
