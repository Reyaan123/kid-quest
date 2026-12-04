/** Family layer 2 in the parent app (API.md 14): mapping, roles, words, holidays and activity copy. */
import { describe, expect, it } from 'vitest'
import { can, notAllowedLine, onlyMember, ownsFamily } from './access'
import { activitySentence, changeText, decisionsByRequest, setDuration } from './activityText'
import { addHoliday, holidayDays, holidayError, holidaySub, holidayText, removeHoliday, withHolidays } from './holidays'
import { DEFAULT_RULES, mapActivity, mapFamily, mapRules, mapSchedule, mapToday } from './mappers'
import type { ActivityItem, ChildToday } from './model'
import { cleanCode, parseRoute, routeHash } from './route'
import { ONBOARDING_SCHEDULE, sameRules, sameSchedule, withOptional } from './rules'
import { blockText, scheduleLines } from './today'
import { OLD_WORD_RULES, invalidLine, parseWords, wordRulesFor } from './words'

const ctx = { tz: 'UTC', h24: false, meId: 'me' }
const base = { id: '1', childId: 'c', nickname: 'Maya', at: '2026-12-02T16:15:00Z', actorId: null, actorName: null }
const who = (role: ChildToday['role'], features: string[] = ['jar_adjust']) => ({ role, features })

describe('roles (API.md 14.7)', () => {
  it('gives owners everything, full members all but owner actions, requests members only answers', () => {
    expect(can(who('owner'), 'owner')).toBe(true)
    expect(can(who('full'), 'edit')).toBe(true)
    expect(can(who('full'), 'adjust')).toBe(true)
    expect(can(who('full'), 'owner')).toBe(false)
    expect(can(who('requests'), 'answer')).toBe(true)
    expect(can(who('requests'), 'adjust')).toBe(false)
    expect(can(who('requests'), 'edit')).toBe(false)
    expect(can(who('requests'), 'insights')).toBe(false)
  })
  it('needs the jar_adjust feature to take minutes back', () => {
    expect(can(who('owner', []), 'adjust')).toBe(false)
  })
  it('tells a member why something is missing', () => {
    expect(notAllowedLine({ role: 'requests', nickname: 'Maya' }, 'edit')).toMatch(/full access/)
    expect(notAllowedLine({ role: 'owner', nickname: 'Maya' }, 'edit')).toBe('')
  })
  it('knows a grown-up who only helps in another family', () => {
    expect(onlyMember([{ role: 'full' }, { role: 'requests' }])).toBe(true)
    expect(onlyMember([{ role: 'full' }, { role: 'owner' }])).toBe(false)
    expect(onlyMember([])).toBe(false)
    expect(ownsFamily([])).toBe(true)
  })
})

describe('mapping the new fields', () => {
  it('reads role and features from today_overview, defaulting to owner on old servers', () => {
    const t = mapToday({ child: { id: 'c', nickname: 'Maya' }, role: 'requests', features: ['jar_adjust', 7] })
    expect(t.role).toBe('requests')
    expect(t.features).toEqual(['jar_adjust'])
    expect(mapToday({ child: { id: 'c' } }).role).toBe('owner')
    expect(mapToday({ child: { id: 'c' }, play_state: { block: 'play_cap' } }).playState.block).toBe('play_cap')
  })
  it('keeps the daily play limit, carry-over and holidays so saving never drops them', () => {
    const r = mapRules({ ...DEFAULT_RULES, dailyPlayMaxMinutes: 90, carryOverMaxMinutes: 0 })
    expect(r).toMatchObject({ dailyPlayMaxMinutes: 90, carryOverMaxMinutes: 0 })
    expect(mapRules({ ...DEFAULT_RULES, dailyPlayMaxMinutes: 5 }).dailyPlayMaxMinutes).toBeUndefined()
    const s = mapSchedule({ ...ONBOARDING_SCHEDULE, overrides: [{ from: '2026-12-22', to: '2027-01-02', type: 'free' }, { from: 'x', to: 'y' }] })
    expect(s.overrides).toEqual([{ from: '2026-12-22', to: '2027-01-02', type: 'free' }])
    expect('overrides' in mapSchedule(ONBOARDING_SCHEDULE)).toBe(false)
  })
  it('maps the new activity data', () => {
    const adjust = mapActivity({ id: 1, kind: 'adjust', actor_id: 'g', actor_name: 'Grandma', data: { minutes: -10, reason: 'consequence' } })
    expect(adjust).toMatchObject({ kind: 'adjust', actorName: 'Grandma', data: { minutes: 10, reason: 'consequence' } })
    const decision = mapActivity({ id: 2, kind: 'decision', data: { request_id: 'r', approved: true, minutes_requested: 10, minutes_granted: 10, auto: true, note: 'dinner' } })
    expect(decision).toMatchObject({ data: { auto: true, note: 'dinner' } })
    expect(mapActivity({ id: 3, kind: 'play', data: { type: 'game', seconds: 60, late: true } })).toMatchObject({ data: { late: true } })
    expect(mapActivity({ id: 4, kind: 'rules', data: { changes: [], setup: true } })).toMatchObject({ data: { setup: true } })
    expect(mapActivity({ id: 5, kind: 'practice', data: { duration_s: 130 } })).toMatchObject({ data: { durationS: 130 } })
  })
  it('maps list_family', () => {
    const f = mapFamily({
      members: [{ member_id: 'm', display_name: 'Grandma', role: 'requests', created_at: 'x' }],
      invites: [{ code: 'K7MP2QXR', role: 'full', expires_at: '2026-12-04T10:00:00Z' }],
      member_of: [{ owner_id: 'o', owner_name: '', role: 'full' }],
    })
    expect(f.members[0]).toMatchObject({ displayName: 'Grandma', role: 'requests' })
    expect(f.invites[0]?.code).toBe('K7MP2QXR')
    expect(f.memberOf[0]?.ownerName).toBe('Grown-up')
  })
})

describe('activity copy for layer 2 (API.md 14.2, 14.3, 14.7)', () => {
  it('says when the rule answered for you', () => {
    const d: ActivityItem = { ...base, kind: 'decision', data: { requestId: 'r', approved: true, minutesRequested: 15, minutesGranted: 10, auto: true, note: null } }
    expect(activitySentence(d, ctx).text).toBe('Answered for you: gave 10 minutes')
    const no: ActivityItem = { ...base, kind: 'decision', data: { requestId: 'r', approved: false, minutesRequested: 15, minutesGranted: 0, auto: true, note: null } }
    expect(activitySentence(no, ctx).text).toBe('Answered for you: said no')
  })
  it('names the other grown-up and folds their answer and note into the request', () => {
    const req: ActivityItem = { ...base, kind: 'request', data: { requestId: 'r', minutes: 10, reason: 'finish_game', status: 'denied', grantedMinutes: null } }
    const dec: ActivityItem = { ...base, id: '2', actorId: 'g', actorName: 'Grandma', kind: 'decision', data: { requestId: 'r', approved: false, minutesRequested: 10, minutesGranted: 0, auto: false, note: 'do_a_set' } }
    const map = decisionsByRequest([req, dec])
    expect(activitySentence(req, ctx, map.get('r')).meta).toBe('“To finish my game” · Grandma said no · “Do a set first”')
    expect(activitySentence({ ...base, actorId: 'g', actorName: 'Grandma', kind: 'bonus', data: { minutes: 10 } }, ctx).text).toBe('Grandma added 10 minutes')
  })
  it('describes take-backs, the overnight trim, late play, setup and set length', () => {
    expect(activitySentence({ ...base, actorId: 'me', kind: 'adjust', data: { minutes: 10, reason: 'undo' } }, ctx)).toMatchObject({ text: 'You took 10 minutes back', meta: 'Undo' })
    expect(activitySentence({ ...base, kind: 'adjust', data: { minutes: 40, reason: 'carry_over' } }, ctx).text).toBe('40 minutes left the jar overnight')
    const late: ActivityItem = { ...base, kind: 'play', endedAt: null, data: { type: 'game', ref: 'pairs', title: 'Pairs', seconds: 60, late: true } }
    expect(activitySentence(late, ctx).meta).toBe('1 min played · while play was closed')
    expect(activitySentence({ ...base, actorId: 'me', kind: 'rules', data: { changes: [{ key: 'schedule.enabled', from: false, to: true }], truncated: false, setup: true } }, ctx).text).toBe('You set up the rules')
    const p: ActivityItem = { ...base, kind: 'practice', data: { subject: 'math', correct: 4, total: 5, passed: true, secondsAwarded: 600, capped: false, detail: null, durationS: 130 } }
    expect(activitySentence(p, ctx).meta).toBe('4 of 5 right · +10 min · took 2 min 10 s')
    expect(setDuration(45)).toBe('45 s')
  })
  it('words the new rule keys', () => {
    expect(changeText({ key: 'dailyPlayMaxMinutes', from: null, to: 90 })).toBe('Daily play limit off → 90 min')
    expect(changeText({ key: 'carryOverMaxMinutes', from: 30, to: null })).toBe('Carry-over limit 30 → off')
    expect(changeText({ key: 'autoAnswer', from: null, to: { mode: 'give', upTo: 10, ifPassedToday: true } })).toBe('If you don’t answer off → give up to 10 min')
    expect(changeText({ key: 'schedule.overrides', from: [], to: [{}, {}] })).toBe('No-school days none → 2 date ranges')
  })
})

describe('word lists with capitals and two-word items (API.md 14.4)', () => {
  const both = wordRulesFor(['word_case', 'word_multiword'])
  it('keeps capitals and two-word items when the server supports them', () => {
    const p = parseWords('Wednesday\nice   cream\nfriend, Friend', both)
    expect(p.words).toEqual(['Wednesday', 'ice cream', 'friend'])
    expect(p.multi).toEqual([])
  })
  it('still rejects what the database rejects', () => {
    const p = parseWords("x\nice-\ndon't\na lot\nhello world again", both)
    expect(p.words).toEqual(["don't", 'a lot', 'hello', 'world', 'again'])
    expect(p.invalid).toEqual(['x', 'ice-'])
    expect(invalidLine(p.invalid, both)).toMatch(/one or two words/)
  })
  it('folds and holds back on old servers', () => {
    const p = parseWords('Wednesday\nice cream', OLD_WORD_RULES)
    expect(p.words).toEqual(['wednesday'])
    expect(p.multi).toEqual(['ice cream'])
  })
})

describe('no-school days (API.md 14.6)', () => {
  const today = '2026-12-03'
  it('validates ranges like the database', () => {
    expect(holidayError('2026-12-22', '2027-01-02', [], today)).toBeNull()
    expect(holidayError('2026-12-22', '2026-12-21', [], today)).toMatch(/before/)
    expect(holidayError('2026-11-01', '2026-11-02', [], today)).toMatch(/over/)
    expect(holidayError('2026-12-04', '2027-04-05', [], today)).toMatch(/121 days/)
    const ten = Array.from({ length: 10 }, (_, i) => ({ from: `2027-01-${String(i + 10)}`, to: `2027-01-${String(i + 10)}`, type: 'free' as const }))
    expect(holidayError('2027-02-01', '2027-02-01', ten, today)).toMatch(/up to 10/)
  })
  it('adds sorted, removes, and leaves the key out when empty', () => {
    const list = addHoliday(addHoliday([], '2027-02-15', '2027-02-19'), '2026-12-22', '2027-01-02')
    expect(list.map((h) => h.from)).toEqual(['2026-12-22', '2027-02-15'])
    expect(holidayDays(list[0] as never)).toBe(12)
    expect(holidayText({ from: '2026-12-22', to: '2026-12-22' })).toBe('Tue, Dec 22')
    expect(holidaySub({ from: '2026-12-01', to: '2026-12-05' }, today)).toBe('5 days · today is one')
    expect(withHolidays({ ...ONBOARDING_SCHEDULE, overrides: list }, removeHoliday(removeHoliday(list, 0), 0))).toEqual(ONBOARDING_SCHEDULE)
  })
})

describe('comparisons, blocks and routes', () => {
  it('compares rules whatever order the keys were set in', () => {
    const a = withOptional(withOptional(DEFAULT_RULES, 'carryOverMaxMinutes', 30), 'dailyPlayMaxMinutes', 60)
    const b = withOptional(withOptional(DEFAULT_RULES, 'dailyPlayMaxMinutes', 60), 'carryOverMaxMinutes', 30)
    expect(sameRules(a, b)).toBe(true)
    expect(sameRules(a, withOptional(a, 'carryOverMaxMinutes', null))).toBe(false)
    expect(sameSchedule(ONBOARDING_SCHEDULE, { ...ONBOARDING_SCHEDULE })).toBe(true)
  })
  it('names the daily play limit block', () => {
    const clock = { tz: 'UTC', h24: false, now: new Date('2026-12-02T16:00:00Z') }
    expect(blockText({ canPlay: false, canPractice: true, block: 'play_cap', until: null }, ONBOARDING_SCHEDULE, clock)).toBe('Daily play limit reached')
    const child = { schedule: ONBOARDING_SCHEDULE, playState: { canPlay: false, canPractice: true, block: 'play_cap' as const, until: null } } as ChildToday
    expect(scheduleLines(child, clock)[0]).toBe('Daily play limit reached')
  })
  it('parses invite links', () => {
    expect(parseRoute('#join/k7mp-2qxr')).toEqual({ name: 'join', code: 'K7MP2QXR' })
    expect(parseRoute('#join')).toEqual({ name: 'join', code: null })
    expect(routeHash({ name: 'join', code: 'K7MP2QXR' })).toBe('#join/K7MP2QXR')
    expect(cleanCode('abc')).toBeNull()
  })
})
