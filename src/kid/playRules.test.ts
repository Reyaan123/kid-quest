import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULE, type Schedule } from '../logic/schedule'
import { isHoliday, kidPlayState, nextMidnight, withHolidays, type KidPlayInput } from './playRules'
import { sanitizeServerPlay, sanitizeSnapshot } from './state'
import { kidState } from './testkit'

/** Thursday 3 December 2026, 10:00 UTC. */
const THU_10 = new Date('2026-12-03T10:00:00Z')
const ON: Schedule = { ...DEFAULT_SCHEDULE, enabled: true }

const input = (over: Partial<KidPlayInput> = {}): KidPlayInput => ({
  schedule: DEFAULT_SCHEDULE,
  holidays: [],
  locked: false,
  lockedUntil: null,
  balanceSeconds: 600,
  now: THU_10,
  timeZone: 'UTC',
  playCapMinutes: null,
  serverPlay: null,
  played: null,
  ...over,
})

describe('kidPlayState: the shared schedule rules', () => {
  it('is ok with the schedule off and minutes in the jar, empty without', () => {
    expect(kidPlayState(input())).toEqual({ canPlay: true, canPractice: true, block: 'ok', until: null })
    expect(kidPlayState(input({ balanceSeconds: 0 })).block).toBe('empty')
  })

  it('keeps play hours on a school day (before 15:00)', () => {
    const s = kidPlayState(input({ schedule: ON }))
    expect(s.block).toBe('before_window')
    expect(s.until).toBe('2026-12-03T15:00:00.000Z')
  })
})

describe('kidPlayState: holidays (schedule.overrides)', () => {
  it('uses the free window on a holiday school day', () => {
    const s = kidPlayState(input({ schedule: ON, holidays: [{ from: '2026-12-01', to: '2026-12-04' }] }))
    expect(s.block).toBe('ok')
  })

  it('ignores holidays that do not cover today', () => {
    expect(kidPlayState(input({ schedule: ON, holidays: [{ from: '2026-12-04', to: '2026-12-10' }] })).block).toBe('before_window')
  })

  it('attaches holidays as free overrides for logic/schedule', () => {
    const s = withHolidays(ON, [{ from: '2026-12-03', to: '2026-12-03' }])
    expect(s.overrides).toEqual([{ from: '2026-12-03', to: '2026-12-03', type: 'free' }])
    expect(s.schoolDays).toEqual(ON.schoolDays)
    expect(withHolidays(ON, [])).toBe(ON)
    expect(isHoliday([{ from: '2026-12-01', to: '2026-12-04' }], '2026-12-03')).toBe(true)
    expect(isHoliday([{ from: '2026-12-01', to: '2026-12-02' }], '2026-12-03')).toBe(false)
  })

  it('judges the holiday on the family-local day', () => {
    // 21:30 UTC on Thursday the 3rd is already Friday the 4th, 10:30, in Auckland: a school day
    // (play from 15:00) unless the 4th is a holiday (free window from 08:00).
    const late = new Date('2026-12-03T21:30:00Z')
    const base = { schedule: ON, now: late, timeZone: 'Pacific/Auckland' }
    expect(kidPlayState(input(base)).block).toBe('before_window')
    expect(kidPlayState(input({ ...base, holidays: [{ from: '2026-12-04', to: '2026-12-04' }] })).block).toBe('ok')
    expect(kidPlayState(input({ ...base, holidays: [{ from: '2026-12-03', to: '2026-12-03' }] })).block).toBe('before_window')
  })
})

describe('kidPlayState: the daily play cap', () => {
  const cap = { block: 'play_cap' as const, until: '2026-12-04T00:00:00.000Z', day: '2026-12-03' }

  it('is closed when the server said play_cap today', () => {
    expect(kidPlayState(input({ serverPlay: cap }))).toEqual({ canPlay: false, canPractice: true, block: 'play_cap', until: cap.until })
  })

  it('lifts at the server until, and on the next family day', () => {
    expect(kidPlayState(input({ serverPlay: cap, now: new Date('2026-12-04T00:00:01Z') })).block).toBe('ok')
    expect(kidPlayState(input({ serverPlay: { ...cap, until: null, day: '2026-12-02' } })).block).toBe('ok')
  })

  it('ranks after bedtime, pauses and play hours, and before an empty jar', () => {
    expect(kidPlayState(input({ serverPlay: cap, locked: true })).block).toBe('paused')
    expect(kidPlayState(input({ serverPlay: cap, schedule: ON })).block).toBe('before_window')
    expect(kidPlayState(input({ serverPlay: cap, balanceSeconds: 0 })).block).toBe('play_cap')
  })

  it("uses this device's own count between pulls", () => {
    const under = kidPlayState(input({ playCapMinutes: 30, played: { date: '2026-12-03', seconds: 30 * 60 - 1 } }))
    expect(under.block).toBe('ok')
    const at = kidPlayState(input({ playCapMinutes: 30, played: { date: '2026-12-03', seconds: 30 * 60 } }))
    expect(at).toEqual({ canPlay: false, canPractice: true, block: 'play_cap', until: '2026-12-04T00:00:00.000Z' })
    // Yesterday's count and a removed cap don't block.
    expect(kidPlayState(input({ playCapMinutes: 30, played: { date: '2026-12-02', seconds: 9999 } })).block).toBe('ok')
    expect(kidPlayState(input({ playCapMinutes: null, played: { date: '2026-12-03', seconds: 9999 } })).block).toBe('ok')
  })

  it('fails closed on a block value this build does not know', () => {
    const s = kidPlayState(input({ serverPlay: { block: 'closed', until: null, day: '2026-12-03' } }))
    expect(s).toEqual({ canPlay: false, canPractice: true, block: 'closed', until: null })
  })

  it('finds the next family-local midnight across zones and DST', () => {
    expect(nextMidnight(THU_10, 'UTC')).toBe('2026-12-04T00:00:00.000Z')
    expect(nextMidnight(THU_10, 'America/New_York')).toBe('2026-12-04T05:00:00.000Z')
    // 8 March 2026 is a 23-hour day in New York.
    expect(nextMidnight(new Date('2026-03-08T12:00:00Z'), 'America/New_York')).toBe('2026-03-09T04:00:00.000Z')
  })
})

describe('server play_state in kid_state', () => {
  it('keeps only play_cap and unknown blocks, judged on the server day', () => {
    expect(sanitizeServerPlay({ block: 'ok' }, '2026-12-03')).toBeNull()
    expect(sanitizeServerPlay({ block: 'bedtime', until: '2026-12-04T07:00:00Z' }, '2026-12-03')).toBeNull()
    expect(sanitizeServerPlay(null, '2026-12-03')).toBeNull()
    expect(sanitizeServerPlay({ block: 'play_cap', until: '2026-12-04T00:00:00Z' }, '2026-12-03')).toEqual({ block: 'play_cap', until: '2026-12-04T00:00:00Z', day: '2026-12-03' })
    expect(sanitizeServerPlay({ block: 'grounded', until: 'nope' }, null)).toEqual({ block: 'closed', until: null, day: null })
  })

  it('reads play_state, the cap and holidays from kid_state and round-trips them through the cache', () => {
    const raw = kidState(
      { settings: { dailyPlayMaxMinutes: 45 }, schedule: { ...ON, overrides: [{ from: '2026-12-24', to: '2026-12-26', type: 'free' }, { from: 'x', to: 'y' }] } },
      { play_state: { can_play: false, can_practice: true, block: 'play_cap', until: '2026-12-04T00:00:00Z' }, server_now: '2026-12-03T10:00:00Z', features: ['late_play', 'BAD KEY'] },
    )
    const s = sanitizeSnapshot(raw, THU_10.getTime())
    expect(s?.child.play_cap_minutes).toBe(45)
    expect(s?.child.holidays).toEqual([{ from: '2026-12-24', to: '2026-12-26' }])
    expect(s?.serverPlay).toEqual({ block: 'play_cap', until: '2026-12-04T00:00:00Z', day: '2026-12-03' })
    expect(s?.features).toEqual(['late_play'])
    const back = sanitizeSnapshot(JSON.parse(JSON.stringify({ ...raw, ...(s ? { child: s.child } : {}), play_state: s?.serverPlay, server_now: undefined })))
    expect(back?.child.play_cap_minutes).toBe(45)
    expect(back?.child.holidays).toEqual([{ from: '2026-12-24', to: '2026-12-26' }])
    expect(back?.serverPlay?.day).toBe('2026-12-03')
  })

  it('rejects an out-of-range cap', () => {
    for (const bad of [0, 14, 301, 30.5, '30']) expect(sanitizeSnapshot(kidState({ settings: { dailyPlayMaxMinutes: bad } }))?.child.play_cap_minutes).toBeNull()
  })
})
