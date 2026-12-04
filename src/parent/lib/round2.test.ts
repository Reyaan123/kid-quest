import { describe, expect, it } from 'vitest'
import { roleLine } from './access'
import { activitySentence, foldDecisions } from './activityText'
import { DEFAULT_RULES } from './mappers'
import type { ActivityItem } from './model'
import { autoFromValue, limitsSentence, playCapFor, withPlayDefaults } from './rules'
import { awaySummary, type AwayRequest } from './today'
import { isSentence, parseWords } from './words'

const ctx = { tz: 'UTC', h24: false, meId: 'me' }
const base = { id: '1', childId: 'c', nickname: 'Maya', at: '2026-12-02T16:15:00Z', actorId: null, actorName: null }

describe('while you were away (B2, H7)', () => {
  const req = (o: Partial<AwayRequest>): AwayRequest => ({ nickname: 'Maya', status: 'expired', grantedMinutes: null, answeredByName: null, ...o })

  it('returns null when nothing happened without me', () => {
    expect(awaySummary([], 'Alex')).toBeNull()
    expect(awaySummary([req({ status: 'approved', grantedMinutes: 10, answeredByName: 'Alex' })], 'Alex')).toBeNull()
    expect(awaySummary([req({ status: 'pending' }), req({ status: 'cancelled' })], 'Alex')).toBeNull()
  })

  it('gives one expired request its own title', () => {
    expect(awaySummary([req({})], 'Alex')).toEqual({ count: 1, title: 'Maya’s request expired', text: 'No one answered within 10 minutes.' })
  })

  it('names the jar rule, other grown-ups and what expired', () => {
    const s = awaySummary(
      [
        req({ status: 'approved', grantedMinutes: 10 }),
        req({ status: 'denied', answeredByName: 'Grandma' }),
        req({}),
        req({ nickname: 'Theo', status: 'approved', grantedMinutes: 5, answeredByName: 'Grandma' }),
      ],
      'Alex',
    )
    expect(s?.count).toBe(4)
    expect(s?.title).toBe('4 requests while you were away')
    expect(s?.text).toBe('Maya asked 3 times: the jar rule gave 10 min, Grandma said no, 1 expired. Theo asked once: Grandma gave 5 min.')
  })
})

describe('play defaults (H4)', () => {
  it('sets the play cap above the earning cap in 15-minute steps', () => {
    expect(playCapFor(60)).toBe(90)
    expect(playCapFor(50)).toBe(90)
    expect(playCapFor(0)).toBe(30)
    expect(playCapFor(400)).toBe(300)
  })

  it('adds the limits only when the server supports them, keeping existing values', () => {
    expect(withPlayDefaults(DEFAULT_RULES, [])).toEqual(DEFAULT_RULES)
    expect(withPlayDefaults(DEFAULT_RULES, ['play_cap', 'carry_over'])).toMatchObject({ dailyPlayMaxMinutes: 90, carryOverMaxMinutes: 30 })
    expect(withPlayDefaults({ ...DEFAULT_RULES, dailyPlayMaxMinutes: 45 }, ['play_cap'])).toMatchObject({ dailyPlayMaxMinutes: 45 })
  })

  it('says the deal in one honest sentence', () => {
    expect(limitsSentence('Maya', DEFAULT_RULES)).toBe('Maya can play as long as there are minutes in the jar.')
    expect(limitsSentence('Maya', { ...DEFAULT_RULES, dailyPlayMaxMinutes: 90, carryOverMaxMinutes: 30 })).toBe('Maya can play up to 90 min a day. Up to 30 unused minutes carry over to tomorrow.')
    expect(limitsSentence('Maya', { ...DEFAULT_RULES, dailyPlayMaxMinutes: 90, carryOverMaxMinutes: 0 })).toBe('Maya can play up to 90 min a day. Nothing carries over to tomorrow.')
  })

  it('reads the onboarding auto-answer choice', () => {
    expect(autoFromValue('give-10')).toEqual({ mode: 'give', upTo: 10, ifPassedToday: true })
    expect(autoFromValue('deny')).toMatchObject({ mode: 'deny' })
    expect(autoFromValue('off')).toBeNull()
    expect(autoFromValue('give-20')).toBeNull()
  })
})

describe('word lists leave notes out (M13)', () => {
  it('tells sentences from runs of words', () => {
    expect(isSentence('Test on Friday!')).toBe(true)
    expect(isSentence('Study these for the quiz')).toBe(true)
    expect(isSentence('cat dog fish')).toBe(false)
    expect(isSentence('because')).toBe(false)
    expect(isSentence('don’t!')).toBe(false)
    expect(isSentence('the and to')).toBe(false)
    expect(isSentence('a to in on')).toBe(false)
  })

  it('keeps the words and reports the note', () => {
    const p = parseWords('because\nfriend\nTest on Friday!')
    expect(p.words).toEqual(['because', 'friend'])
    expect(p.sentences).toEqual(['Test on Friday!'])
  })
})

describe('roles (M15)', () => {
  it('describes requests-only honestly, with the server limits when known', () => {
    expect(roleLine('requests', ['requests_limits'])).toContain('give up to 30 min a day')
    expect(roleLine('requests', [])).not.toContain('30 min')
    expect(roleLine('full', ['requests_limits'])).toBe(roleLine('full', []))
  })
})

describe('family activity (member events)', () => {
  const member = (kind: 'member_joined' | 'member_left' | 'member_removed' | 'role_changed', o: object = {}): ActivityItem =>
    ({ ...base, actorId: 'me', kind, data: { memberId: 'm', name: 'Grandma', role: 'requests', from: null, ...o } }) as ActivityItem

  it('says who joined, left, was removed or changed role', () => {
    expect(activitySentence(member('member_joined'), ctx)).toMatchObject({ text: 'Grandma joined the family', meta: 'Requests only' })
    expect(activitySentence(member('member_left'), ctx).text).toBe('Grandma left the family')
    expect(activitySentence(member('member_removed'), ctx)).toMatchObject({ text: 'You removed Grandma', meta: 'Their codes stopped working' })
    expect(activitySentence(member('role_changed', { role: 'full', from: 'requests' }), ctx)).toMatchObject({ text: 'You changed Grandma to Full access', meta: 'Was Requests only' })
  })

  it('folds word-list saves by the same grown-up within a minute', () => {
    const w = (id: string, at: string, actorId = 'me'): ActivityItem => ({ ...base, id, at, actorId, kind: 'words', data: { count: 12 } })
    const out = foldDecisions([w('1', '2026-12-02T16:15:40Z'), w('2', '2026-12-02T16:15:00Z'), w('3', '2026-12-02T16:14:30Z', 'other'), w('4', '2026-12-02T16:00:00Z')])
    expect(out.map((i) => i.id)).toEqual(['1', '3', '4'])
  })
})
