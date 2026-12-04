import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { DEFAULT_SCHEDULE, familyDay, isHolidayDay, playState, sanitizeSchedule, windowFor, zonedInstant, type Holiday, type Schedule } from './schedule'
import { streakDates, streakWeek, type StreakDay } from './streak'

interface Case {
  name: string
  tz: string
  now: string
  block: string
  until: string | null
  locked?: boolean
  lockedUntil?: string | null
  balance?: number
  enabled?: boolean
  schoolDays?: number[]
  overrides?: Holiday[]
  cap?: number
  played?: number
  playedDate?: string
}

interface StreakCase {
  name: string
  today: string
  streakDays: number
  schoolDays: number[]
  holidays?: { from: string; to: string }[]
  passDays: string[]
  passedToday: boolean
  week: StreakDay[]
  counts?: string[]
}

const fixtures = JSON.parse(readFileSync(new URL('./schedule.fixtures.json', import.meta.url), 'utf8')) as { schedule: Schedule; cases: Case[]; streakCases: StreakCase[] }
const base = fixtures.schedule

describe('playState (shared fixtures with pgTAP)', () => {
  test.each(fixtures.cases)('$name', (c) => {
    const schedule: Schedule = { ...base, enabled: c.enabled ?? true, schoolDays: c.schoolDays ?? base.schoolDays, ...(c.overrides ? { overrides: c.overrides } : {}) }
    const got = playState({
      schedule,
      locked: c.locked ?? false,
      lockedUntil: c.lockedUntil ?? null,
      balanceSeconds: c.balance ?? 600,
      now: new Date(c.now),
      timeZone: c.tz,
      playCapMinutes: c.cap ?? null,
      playedSeconds: c.played ?? 0,
      playedDate: c.playedDate ?? null,
    })
    expect(got.block).toBe(c.block)
    expect(got.until).toBe(c.until)
    expect(got.canPlay).toBe(c.block === 'ok')
    expect(got.canPractice).toBe(c.block !== 'bedtime')
  })

  test('an unknown time zone falls back to UTC instead of throwing', () => {
    const got = playState({ schedule: DEFAULT_SCHEDULE, locked: false, lockedUntil: null, balanceSeconds: 10, now: new Date(), timeZone: 'Mars/Base' })
    expect(got.block).toBe('ok')
  })
})

describe('time zone helpers', () => {
  test('familyDay splits 23:30 and 00:30 local into two days', () => {
    expect(familyDay(new Date('2026-12-03T07:30:00Z'), 'America/Los_Angeles')).toBe('2026-12-02')
    expect(familyDay(new Date('2026-12-03T08:30:00Z'), 'America/Los_Angeles')).toBe('2026-12-03')
  })
  test('zonedInstant honours the offset on that date', () => {
    expect(zonedInstant('America/New_York', 2026, 7, 1, '07:00').toISOString()).toBe('2026-07-01T11:00:00.000Z')
    expect(zonedInstant('America/New_York', 2026, 12, 1, '07:00').toISOString()).toBe('2026-12-01T12:00:00.000Z')
  })
})

describe('sanitizeSchedule', () => {
  test('junk gives the default (off)', () => {
    expect(sanitizeSchedule(null)).toEqual(DEFAULT_SCHEDULE)
    expect(sanitizeSchedule({ enabled: 'yes' }).enabled).toBe(false)
  })
  test('keeps a valid schedule and drops bad windows and days', () => {
    const s = sanitizeSchedule({ ...base, schoolDays: [5, 1, 9, 1], school: { playFrom: '20:00', playUntil: '19:00', bedtime: '21:00' } })
    expect(s.schoolDays).toEqual([1, 5])
    expect(s.school).toEqual(DEFAULT_SCHEDULE.school)
    expect(s.free).toEqual(base.free)
    expect(s.enabled).toBe(true)
  })
})

describe('streak rows (shared fixtures: a holiday is a non-school day)', () => {
  test.each(fixtures.streakCases)('$name', (c) => {
    const input = { today: c.today, streakDays: c.streakDays, schoolDays: c.schoolDays, holidays: c.holidays, passDays: c.passDays, passedToday: c.passedToday }
    expect(streakWeek(input)).toEqual(c.week)
    for (const d of c.counts ?? []) expect(streakDates(input).has(d), d).toBe(true)
  })
})

describe('holidays in the schedule', () => {
  test('isHolidayDay covers both ends of a range and nothing outside', () => {
    const list: Holiday[] = [{ from: '2026-12-20', to: '2027-01-03', type: 'free' }]
    expect(isHolidayDay(list, '2026-12-20')).toBe(true)
    expect(isHolidayDay(list, '2027-01-03')).toBe(true)
    expect(isHolidayDay(list, '2026-12-19')).toBe(false)
    expect(isHolidayDay(list, '2027-01-04')).toBe(false)
    expect(isHolidayDay(undefined, '2026-12-20')).toBe(false)
  })
  test('windowFor uses the free window on a holiday school day', () => {
    const s: Schedule = { ...base, overrides: [{ from: '2026-12-02', to: '2026-12-02', type: 'free' }] }
    expect(windowFor(s, 3, '2026-12-02')).toEqual(base.free)
    expect(windowFor(s, 3, '2026-12-09')).toEqual(base.school)
    expect(windowFor(s, 3)).toEqual(base.school)
  })
  test('sanitizeSchedule keeps good ranges, drops backwards or malformed ones, and keeps at most ten', () => {
    const good = { from: '2026-12-20', to: '2027-01-03', type: 'free' }
    const many = Array.from({ length: 14 }, (_, i) => ({ from: `2027-02-${String(i + 1).padStart(2, '0')}`, to: `2027-02-${String(i + 1).padStart(2, '0')}`, type: 'free' }))
    const s = sanitizeSchedule({ ...base, overrides: [good, { from: '2027-01-05', to: '2027-01-01' }, { from: 'soon', to: 'later' }, 7, ...many] })
    expect(s.overrides?.[0]).toEqual(good)
    expect(s.overrides).toHaveLength(10)
    expect(sanitizeSchedule({ ...base }).overrides).toBeUndefined()
  })
})
