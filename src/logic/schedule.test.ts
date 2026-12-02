import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { DEFAULT_SCHEDULE, familyDay, playState, sanitizeSchedule, zonedInstant, type Schedule } from './schedule'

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
}

const fixtures = JSON.parse(readFileSync(new URL('./schedule.fixtures.json', import.meta.url), 'utf8')) as { schedule: Schedule; cases: Case[] }
const base = fixtures.schedule

describe('playState (shared fixtures with pgTAP)', () => {
  test.each(fixtures.cases)('$name', (c) => {
    const schedule: Schedule = { ...base, enabled: c.enabled ?? true, schoolDays: c.schoolDays ?? base.schoolDays }
    const got = playState({
      schedule,
      locked: c.locked ?? false,
      lockedUntil: c.lockedUntil ?? null,
      balanceSeconds: c.balance ?? 600,
      now: new Date(c.now),
      timeZone: c.tz,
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
