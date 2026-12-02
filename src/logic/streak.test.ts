import { describe, expect, test } from 'vitest'
import { addDays, isoDow, prunePassDays, streakWeek } from './streak'

const MON_FRI = [1, 2, 3, 4, 5]

describe('streakWeek', () => {
  test('Thursday, three-day streak through Wednesday, not yet today', () => {
    // 2026-12-03 is a Thursday.
    expect(isoDow('2026-12-03')).toBe(4)
    const week = streakWeek({ today: '2026-12-03', streakDays: 3, schoolDays: MON_FRI, passDays: [], passedToday: false })
    expect(week).toEqual(['done', 'done', 'done', 'today', 'future', 'future', 'future'])
  })

  test('a missed school day breaks the run and shows as missed', () => {
    const week = streakWeek({ today: '2026-12-03', streakDays: 1, schoolDays: MON_FRI, passDays: ['2026-11-30'], passedToday: true })
    expect(week).toEqual(['done', 'missed', 'missed', 'done', 'future', 'future', 'future'])
  })

  test('weekend days without practice are days off, with practice they count', () => {
    const week = streakWeek({ today: '2026-12-06', streakDays: 6, schoolDays: MON_FRI, passDays: ['2026-12-06'], passedToday: true })
    expect(week).toEqual(['done', 'done', 'done', 'done', 'done', 'off', 'done'])
  })

  test('empty school days: every day counts', () => {
    const week = streakWeek({ today: '2026-12-02', streakDays: 2, schoolDays: [], passDays: [], passedToday: true })
    expect(week.slice(0, 3)).toEqual(['missed', 'done', 'done'])
  })

  test('zero streak, nothing passed', () => {
    expect(streakWeek({ today: '2026-11-30', streakDays: 0, schoolDays: MON_FRI, passDays: [], passedToday: false })[0]).toBe('today')
  })
})

describe('day helpers', () => {
  test('addDays crosses months', () => expect(addDays('2026-12-01', -1)).toBe('2026-11-30'))
  test('prunePassDays keeps recent valid days', () => {
    expect(prunePassDays(['2026-12-02', 'junk', '2026-10-01', '2026-12-02', '2026-12-09'], '2026-12-03')).toEqual(['2026-12-02'])
  })
})
