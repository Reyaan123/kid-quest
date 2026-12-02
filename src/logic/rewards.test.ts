import { describe, expect, test } from 'vitest'
import { addBonusMinutes, awardQuest, effectiveDay, earnedTodaySeconds, formatClock, questPassed, remainingDailySeconds, spendSeconds, starsFor, todayKey } from './rewards'
import { defaultState } from './store'
import type { AppState } from './types'

const NOW = new Date(2026, 11, 1, 15, 30)
const withSettings = (patch: Partial<AppState['settings']>): AppState => {
  const s = defaultState()
  return { ...s, settings: { ...s.settings, ...patch } }
}

describe('todayKey', () => {
  test('formats the local date as YYYY-MM-DD', () => {
    expect(todayKey(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('questPassed and starsFor', () => {
  const settings = defaultState().settings
  test('passes at the pass mark and fails below it', () => {
    expect(questPassed(4, 5, settings)).toBe(true)
    expect(questPassed(3, 5, settings)).toBe(false)
  })
  test('pass mark is capped at the number of questions', () => {
    expect(questPassed(3, 3, { ...settings, passMark: 5 })).toBe(true)
  })
  test('zero questions never passes', () => {
    expect(questPassed(0, 0, settings)).toBe(false)
  })
  test('stars scale with accuracy', () => {
    expect([starsFor(5, 5), starsFor(4, 5), starsFor(3, 5), starsFor(1, 5), starsFor(0, 0)]).toEqual([3, 2, 1, 0, 0])
  })
})

describe('awardQuest', () => {
  test('a passed quest adds minutes, stars and logs today', () => {
    const r = awardQuest(defaultState(), 5, 5, NOW)
    expect(r.passed).toBe(true)
    expect(r.secondsAwarded).toBe(600)
    expect(r.state.balanceSeconds).toBe(600)
    expect(r.state.stars).toBe(3)
    expect(r.state.questsDone).toBe(1)
    expect(r.state.earnedToday).toEqual({ date: '2026-12-01', seconds: 600 })
    expect(r.capped).toBe(false)
  })

  test('a failed quest gives stars but no time and leaves input unchanged', () => {
    const before = defaultState()
    const r = awardQuest(before, 3, 5, NOW)
    expect(r.passed).toBe(false)
    expect(r.secondsAwarded).toBe(0)
    expect(r.state.stars).toBe(1)
    expect(before.stars).toBe(0)
  })

  test('the daily limit caps rewards', () => {
    let state = withSettings({ minutesPerQuest: 25, dailyMaxMinutes: 60 })
    const awards: number[] = []
    for (let i = 0; i < 3; i++) {
      const r = awardQuest(state, 5, 5, NOW)
      awards.push(r.secondsAwarded)
      state = r.state
    }
    expect(awards).toEqual([1500, 1500, 600])
    const fourth = awardQuest(state, 5, 5, NOW)
    expect(fourth.secondsAwarded).toBe(0)
    expect(fourth.capped).toBe(true)
  })

  test('the daily ledger resets on a new day', () => {
    const state: AppState = { ...defaultState(), earnedToday: { date: '2026-11-30', seconds: 3600 } }
    expect(earnedTodaySeconds(state, NOW)).toBe(0)
    expect(remainingDailySeconds(state, NOW)).toBe(3600)
  })
})

describe('spending and bonus', () => {
  test('spending never goes below zero', () => {
    const s = { ...defaultState(), balanceSeconds: 5 }
    expect(spendSeconds(s, 3).balanceSeconds).toBe(2)
    expect(spendSeconds(s, 30).balanceSeconds).toBe(0)
    expect(spendSeconds(s, 0)).toBe(s)
  })
  test('bonus minutes add time and ignore negative input', () => {
    expect(addBonusMinutes(defaultState(), 5).balanceSeconds).toBe(300)
    expect(addBonusMinutes(defaultState(), -5).balanceSeconds).toBe(0)
  })
})

describe('formatClock', () => {
  test('formats minutes and seconds', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(65)).toBe('1:05')
    expect(formatClock(-4)).toBe('0:00')
    expect(formatClock(3600)).toBe('60:00')
  })
})

describe('monotonic day (clock rollback)', () => {
  test('rolling the clock back does not reset the daily total', () => {
    const state = withSettings({ minutesPerQuest: 10, dailyMaxMinutes: 10 })
    const first = awardQuest(state, 5, 5, NOW)
    const earlier = new Date(2026, 10, 28, 9, 0)
    expect(effectiveDay(first.state, earlier)).toBe('2026-12-01')
    expect(earnedTodaySeconds(first.state, earlier)).toBe(600)
    const second = awardQuest(first.state, 5, 5, earlier)
    expect(second.secondsAwarded).toBe(0)
    expect(second.state.earnedToday.date).toBe('2026-12-01')
  })

  test('a later day starts a fresh total', () => {
    const first = awardQuest(withSettings({}), 5, 5, NOW)
    expect(earnedTodaySeconds(first.state, new Date(2026, 11, 2, 8, 0))).toBe(0)
  })
})
