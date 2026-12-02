import { describe, expect, it } from 'vitest'
import {
  addDays,
  agoText,
  clockRange,
  clockText,
  countdownText,
  dayHeading,
  durationText,
  isYmd,
  localDay,
  mondayOf,
  percentText,
  shortDay,
  timeText,
  weekRange,
  whenText,
  zoned,
} from './format'

describe('clock text', () => {
  it('formats 12-hour times in lowercase without a leading zero', () => {
    expect(clockText('15:30')).toBe('3:30 pm')
    expect(clockText('00:05')).toBe('12:05 am')
    expect(clockText('12:00')).toBe('12:00 pm')
  })
  it('keeps 24-hour times when the locale prefers them', () => {
    expect(clockText('07:05', true)).toBe('07:05')
  })
  it('shares the am/pm suffix inside a range', () => {
    expect(clockRange('15:00', '19:30')).toBe('3:00–7:30 pm')
    expect(clockRange('08:00', '19:30')).toBe('8:00 am–7:30 pm')
    expect(clockRange('08:00', '19:30', true)).toBe('08:00–19:30')
  })
})

describe('time zones', () => {
  const at = new Date('2026-12-03T07:30:00Z')
  it('reads the wall clock in the family zone', () => {
    expect(zoned(at, 'America/Los_Angeles')).toEqual({ date: '2026-12-02', hhmm: '23:30', weekday: 3 })
    expect(localDay(at, 'Europe/Berlin')).toBe('2026-12-03')
  })
  it('formats instants in the family zone', () => {
    expect(timeText('2026-12-03T00:15:00Z', 'America/Chicago')).toBe('6:15 pm')
    expect(timeText('nope', 'UTC')).toBe('')
  })
  it('falls back to UTC for an unknown zone', () => {
    expect(zoned(at, 'Not/AZone').date).toBe('2026-12-03')
  })
})

describe('calendar days', () => {
  it('adds days across months and finds the Monday', () => {
    expect(addDays('2026-11-30', -1)).toBe('2026-11-29')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(mondayOf('2026-12-06')).toBe('2026-11-30')
    expect(mondayOf('2026-11-30')).toBe('2026-11-30')
  })
  it('validates YYYY-MM-DD', () => {
    expect(isYmd('2026-12-02')).toBe(true)
    expect(isYmd('2026-02-30')).toBe(false)
    expect(isYmd('12/02/2026')).toBe(false)
  })
  it('writes day and week headings', () => {
    expect(shortDay('2026-12-02')).toBe('Wed, Dec 2')
    expect(dayHeading('2026-12-02', '2026-12-02')).toBe('Today · Wed, Dec 2')
    expect(dayHeading('2026-12-01', '2026-12-02')).toBe('Yesterday · Tue, Dec 1')
    expect(dayHeading('2026-11-30', '2026-12-02')).toBe('Monday · Nov 30')
    expect(weekRange('2026-11-30')).toBe('Nov 30 – Dec 6')
  })
})

describe('durations and numbers', () => {
  it('rounds to minutes and switches to hours', () => {
    expect(durationText(0)).toBe('0 min')
    expect(durationText(20)).toBe('1 min')
    expect(durationText(36 * 60)).toBe('36 min')
    expect(durationText(115 * 60)).toBe('1 h 55 min')
    expect(durationText(7200)).toBe('2 h')
  })
  it('never shows a percentage without answers', () => {
    expect(percentText(0, 0)).toBeNull()
    expect(percentText(61, 70)).toBe('87%')
  })
  it('counts down pairing codes', () => {
    expect(countdownText(14 * 60_000 + 32_000)).toBe('14:32')
    expect(countdownText(-5)).toBe('0:00')
  })
})

describe('relative times', () => {
  const now = new Date('2026-12-02T20:00:00Z')
  const tz = 'UTC'
  it('says how long ago', () => {
    expect(agoText(null, now, tz)).toBe('')
    expect(agoText('2026-12-02T19:59:40Z', now, tz)).toBe('just now')
    expect(agoText('2026-12-02T19:56:00Z', now, tz)).toBe('4 min ago')
    expect(agoText('2026-12-02T18:00:00Z', now, tz)).toBe('2 h ago')
    expect(agoText('2026-12-01T18:00:00Z', now, tz)).toBe('yesterday')
    expect(agoText('2026-11-29T18:00:00Z', now, tz)).toBe('3 days ago')
    expect(agoText('2026-11-21T18:00:00Z', now, tz)).toBe('Nov 21')
  })
  it('labels request times by day', () => {
    expect(whenText('2026-12-02T16:12:00Z', now, tz)).toBe('Today 4:12 pm')
    expect(whenText('2026-12-01T18:41:00Z', now, tz)).toBe('Yesterday 6:41 pm')
    expect(whenText('2026-11-30T18:41:00Z', now, tz)).toBe('Mon, Nov 30 6:41 pm')
  })
})
