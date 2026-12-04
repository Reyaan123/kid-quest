import { describe, expect, it } from 'vitest'
import { activitySentence, changeText, daySummary, requestChip } from './activityText'
import { DEFAULT_RULES, DEFAULT_SCHEDULE } from './mappers'
import type { ActivityItem, ChildToday } from './model'
import { ONBOARDING_SCHEDULE } from './rules'
import { earnedText, isPaused, jarText, missedText, pausedText, practiceStat, requestContext, scheduleLines, statusText, untilText } from './today'
import { bedtimeOnly, composeSchedule, scheduleModes, schedulePreview } from './rules'
import { accuracyDelta, chartMaxMinutes, deltaText, requestsLine, streakLine, worthPractising } from './week'
import { invalidLine, parseWords } from './words'
import { parseRoute, routeHash, tabFor } from './route'
import { addVideo, defaultVideos, libraryGroups, removeVideo, restoreVideo, titleFromOembed } from './videos'
import { mapWeek } from './mappers'

const ctx = { tz: 'UTC', h24: false, meId: 'me' }
const base = { id: '1', childId: 'c', nickname: 'Maya', at: '2026-12-02T16:15:00Z', actorId: null, actorName: null }

describe('activity sentences (DESIGN 14.8)', () => {
  it('describes practice with minutes or the reason there were none', () => {
    const p = (data: object): ActivityItem => ({ ...base, kind: 'practice', data: { subject: 'math', correct: 4, total: 5, passed: true, secondsAwarded: 600, capped: false, detail: null, durationS: null, ...data } })
    expect(activitySentence(p({}), ctx)).toMatchObject({ text: 'Finished Math', meta: '4 of 5 right · +10 min' })
    expect(activitySentence(p({ secondsAwarded: 0, capped: true }), ctx).meta).toBe('4 of 5 right · No minutes · daily cap reached')
    expect(activitySentence(p({ secondsAwarded: 0, passed: false, correct: 2 }), ctx).meta).toBe('2 of 5 right · Didn’t pass · no minutes')
    expect(activitySentence(p({ subject: 'lesson', lessonTitle: 'Plants and light' }), ctx).text).toBe('Finished “Plants and light”')
  })
  it('describes play sessions with a time range', () => {
    const play: ActivityItem = { ...base, kind: 'play', endedAt: '2026-12-02T16:31:00Z', data: { type: 'video', ref: 'x', title: 'How Volcanoes Work', seconds: 960, late: false } }
    expect(activitySentence(play, ctx)).toMatchObject({ text: 'Watched “How Volcanoes Work”', meta: '16 min played · 4:15–4:31 pm' })
  })
  it('says "You" for my actions and someone else for another parent', () => {
    expect(activitySentence({ ...base, actorId: 'me', kind: 'bonus', data: { minutes: 10 } }, ctx).text).toBe('You added 10 minutes')
    expect(activitySentence({ ...base, actorId: 'sam', kind: 'bonus', data: { minutes: 5 } }, ctx).text).toBe('Another grown-up added 5 minutes')
    expect(activitySentence({ ...base, actorId: 'me', kind: 'pause', data: { until: null, mode: 'indefinite' } }, ctx).text).toBe('You paused play until you turn it back on')
  })
  it('includes the outcome of a request', () => {
    const req: ActivityItem = { ...base, kind: 'request', data: { requestId: 'r', minutes: 10, reason: 'finish_video', status: 'approved', grantedMinutes: 10 } }
    expect(activitySentence(req, ctx)).toMatchObject({ text: 'Asked for 10 more minutes', meta: '“To finish my video” · You gave 10 minutes' })
  })
  it('lists rule changes in words', () => {
    expect(changeText({ key: 'dailyMaxMinutes', from: 60, to: 45 })).toBe('Most earned per day 60 → 45 min')
    expect(changeText({ key: 'schedule.school.bedtime', from: '20:00', to: '19:45' })).toBe('Bedtime on school nights 8:00 pm → 7:45 pm')
    expect(changeText({ key: 'subjects', from: ['math', 'spelling', 'reading', 'patterns'], to: ['math'] })).toBe('Subjects all four → Math')
    expect(changeText({ key: 'difficulty', from: 1, to: 2 })).toBe('Level K–1 → 2–3')
  })
  it('summarises a day and labels request outcomes', () => {
    expect(daySummary([])).toBe('0 sets · 0 min played')
    expect(requestChip('approved', 10)).toEqual({ label: 'Gave 10 min', tone: 'success' })
    expect(requestChip('denied', null).label).toBe('Said no')
  })
})

const child = (over: Partial<ChildToday> = {}): ChildToday => ({
  id: 'c', nickname: 'Maya', avatar: 'teal', rules: DEFAULT_RULES, schedule: ONBOARDING_SCHEDULE, balanceSeconds: 1440, locked: false, lockedUntil: null,
  earnedTodaySeconds: 2400, setsToday: 3, passedToday: 3, correctToday: 13, totalToday: 15, playedTodaySeconds: 2700, givenTodaySeconds: 0,
  status: 'online', statusDetail: {}, lastSeen: null, playState: { canPlay: true, canPractice: true, block: 'ok', until: null },
  pendingRequest: null, streakDays: 2, recent: [], features: [], role: 'owner', ...over,
})
const clock = { tz: 'UTC', h24: false, now: new Date('2026-12-02T16:00:00Z') }

describe('Today panel words', () => {
  it('writes status lines', () => {
    expect(statusText(child({ status: 'playing', statusDetail: { title: 'Pairs' } }), clock).text).toBe('Playing · Pairs')
    expect(statusText(child({ status: 'practising', statusDetail: { subject: 'math' } }), clock).text).toBe('Practicing Math')
    expect(statusText(child({ status: 'offline', lastSeen: '2026-12-02T14:00:00Z' }), clock).text).toBe('Last seen 2 h ago')
    expect(statusText(child({ status: 'no_device' }), clock)).toEqual({ text: 'No device linked', tone: 'offline' })
  })
  it('writes the schedule lines for the current block', () => {
    expect(scheduleLines(child(), clock)).toEqual(['Play until 7:30 pm', 'Bedtime 8:00 pm'])
    expect(scheduleLines(child({ playState: { canPlay: false, canPractice: false, block: 'bedtime', until: null } }), clock)).toEqual(['Bedtime until 7:00 am'])
    expect(scheduleLines(child({ schedule: DEFAULT_SCHEDULE }), clock)).toEqual(['Any time, no schedule'])
  })
  it('writes pause, jar, earned and request context', () => {
    expect(pausedText(child({ playState: { canPlay: false, canPractice: true, block: 'paused', until: '2026-12-02T20:15:00Z' } }), clock)).toBe('Paused until 8:15 pm')
    expect(pausedText(child(), clock)).toBeNull()
    expect(jarText(42)).toBe('0:42')
    expect(jarText(1440)).toBe('24 min')
    expect(earnedText(child())).toBe('40 / 60 min')
    expect(practiceStat(child({ setsToday: 0 })).value).toBeNull()
    expect(practiceStat(child())).toEqual({ value: '3 sets', sub: '87% right' })
    expect(requestContext(child())).toBe('Played 45 min today · Earned 40 of 60 · 3 sets')
    expect(isPaused(child({ locked: true, lockedUntil: '2026-12-02T17:00:00Z', playState: { canPlay: false, canPractice: false, block: 'bedtime', until: null } }), clock.now)).toBe(true)
    expect(isPaused(child({ locked: true, lockedUntil: '2026-12-02T15:00:00Z' }), clock.now)).toBe(false)
  })
})

describe('weekly words', () => {
  const w = mapWeek({ totals: { sets: 14, correct: 61, total: 70 }, prev_totals: { sets: 11, correct: 45, total: 55 }, days: [{ earned_s: 3700 }] })
  it('writes deltas without arrows or praise', () => {
    expect(deltaText(14, 11, 'count')).toBe('3 more than last week')
    expect(deltaText(5, 5, 'count')).toBe('Same as last week')
    expect(deltaText(600, 1080, 'seconds')).toBe('8 min less than last week')
    expect(accuracyDelta(w)).toBe('5 points higher than last week')
  })
  it('scales the chart in 30-minute steps', () => {
    expect(chartMaxMinutes(w)).toBe(90)
    expect(chartMaxMinutes(mapWeek({}))).toBe(30)
  })
  it('counts requests and streaks in words', () => {
    expect(requestsLine({ asked: 4, approved: 3, denied: 1 })).toBe('Asked 4 times · you gave time 3 times · said no once')
    expect(requestsLine({ asked: 0, approved: 0, denied: 0 })).toBe('No requests this week.')
    expect(streakLine(6, false)).toBe('6 days in a row at the end of the week')
    expect(requestsLine({ asked: 2, approved: 1, denied: 0 })).toBe('Asked twice · you gave time once · 1 wasn’t answered')
  })
  it('only calls out skills below 70%', () => {
    const wk = mapWeek({ skills: [{ skill: 'a', correct: 2, total: 5 }, { skill: 'b', correct: 6, total: 6 }, { skill: 'c', correct: 6, total: 10 }, { skill: 'd', correct: 4, total: 5 }] })
    expect(worthPractising(wk).map((s) => s.skill)).toEqual(['a', 'c'])
  })
})

describe('word list (P10.1)', () => {
  it('cleans, dedupes and lists invalid words', () => {
    const r = parseWords('Because, friend\nfriend said  don’t! x  well-known')
    expect(r.words).toEqual(['because', 'friend', 'said', 'well-known'])
    expect(r.invalid).toEqual(['don’t!'.replace('’', "'"), 'x'])
    expect(invalidLine(['x'])).toBe('These weren’t added: “x”. Use letters only, 2 to 20 of them.')
  })
  it('caps the list at 30', () => {
    const letters = 'abcdefghijklmnopqrstuvwxyz'
    const many = Array.from({ length: 33 }, (_, i) => `w${letters[i % 26]}${letters[Math.floor(i / 26)]}`)
    const r = parseWords(many.join(' '))
    expect(r.words).toHaveLength(30)
    expect(r.overflow).toBe(3)
  })
  it('reads a real school list: numbering and headings skipped, two-word items held back (critique M7)', () => {
    const r = parseWords(['Week 14 spelling words:', '1. because', '2) friend', '7. ice cream', '8. Wednesday', '- Mr', ''].join('\n'))
    expect(r.words).toEqual(['because', 'friend', 'wednesday', 'mr'])
    expect(r.multi).toEqual(['ice cream'])
    expect(r.invalid).toEqual([])
    expect(r.skipped).toBeGreaterThan(0)
  })
})

describe('routes', () => {
  it('parses and rebuilds', () => {
    for (const h of ['#today', '#requests', '#activity/all/2026-12-01', '#week/abc/2026-11-30', '#child/abc/rules', '#settings/privacy', '#classes/x1/add', '#onboarding/2']) {
      expect(routeHash(parseRoute(h))).toBe(h)
    }
    expect(parseRoute('#nonsense')).toEqual({ name: 'today' })
    expect(parseRoute('#child/<bad>')).toEqual({ name: 'family' })
    expect(parseRoute('#activity/c1/2026-02-31')).toEqual({ name: 'activity', child: 'c1', day: null })
    expect(tabFor(parseRoute('#child/a/words'))).toBe('family')
  })
})

describe('videos', () => {
  const lib = [
    { id: 'aaaaaaaaaaa', title: 'A', category: 'Science', bands: [1, 2] as (1 | 2 | 3)[], minutes: 4 },
    { id: 'bbbbbbbbbbb', title: 'B', category: 'Math', bands: [3] as (1 | 2 | 3)[], minutes: 6 },
  ]
  it('picks defaults for the band and groups the library', () => {
    expect(defaultVideos(1, lib)).toEqual([{ id: 'aaaaaaaaaaa', title: 'A' }])
    expect(defaultVideos(2, [])).toEqual([])
    expect(defaultVideos(3)).toHaveLength(8)
    expect(libraryGroups(3, lib)).toEqual([{ category: 'Math', videos: [lib[1]] }])
    expect(libraryGroups(null, lib).map((g) => g.category)).toEqual(['Science', 'Math'])
  })
  it('adds to the top, refuses duplicates, removes and restores', () => {
    const v = [{ id: 'x', title: 'X' }]
    expect(addVideo(v, { id: 'y', title: 'Y' })).toEqual({ videos: [{ id: 'y', title: 'Y' }, { id: 'x', title: 'X' }] })
    expect(addVideo(v, { id: 'x', title: 'X' })).toEqual({ error: 'That video is already on the list.' })
    expect(removeVideo(v, 'x')).toEqual([])
    expect(restoreVideo([{ id: 'y', title: 'Y' }], { id: 'x', title: 'X' }, 0)[0]?.id).toBe('x')
    expect(titleFromOembed({ title: '  How <b>Volcanoes</b> Work ' })).toMatch(/Volcanoes/)
    expect(titleFromOembed(null)).toBe('YouTube video')
  })
})

describe('trustworthy Today (critique M1, B2)', () => {
  it('never says Playing while play is blocked', () => {
    const paused = child({ status: 'playing', statusDetail: { title: 'Pairs' }, playState: { canPlay: false, canPractice: true, block: 'paused', until: null } })
    expect(statusText(paused, clock).text).toBe('Paused · was on Pairs')
    const closed = child({ status: 'playing', statusDetail: { title: 'Pairs' }, playState: { canPlay: false, canPractice: true, block: 'before_window', until: null } })
    expect(statusText(closed, clock).text).toBe('Stopped · was on Pairs')
    expect(statusText(child({ status: 'practising', statusDetail: { subject: 'math' }, playState: { canPlay: false, canPractice: false, block: 'bedtime', until: null } }), clock).text).toBe('Bedtime')
  })
  it('cuts block ends to the minute, like the server, the activity row and the child app', () => {
    expect(untilText('2026-12-02T20:12:40Z', clock)).toBe('8:12 pm')
    expect(untilText('2026-12-02T20:12:00Z', clock)).toBe('8:12 pm')
  })
  it('summarises requests that ran out while away', () => {
    expect(missedText([])).toBeNull()
    expect(missedText([{ nickname: 'Maya' }, { nickname: 'Maya' }, { nickname: 'Theo' }])).toEqual({ count: 3, text: 'Maya asked twice and both ran out. Theo asked once and it ran out.' })
  })
})

describe('bedtime without play hours (critique minor 10)', () => {
  it('stores bedtime-only as windows from wake to bedtime and reads it back', () => {
    const only = composeSchedule(ONBOARDING_SCHEDULE, false, true)
    expect(only.enabled).toBe(true)
    expect(only.school).toEqual({ playFrom: '07:00', playUntil: '20:00', bedtime: '20:00' })
    expect(bedtimeOnly(only)).toBe(true)
    const modes = scheduleModes(only)
    expect(modes).toMatchObject({ playHours: false, bedtime: true })
    expect(modes.base.school.playFrom).toBe('15:00')
    expect(composeSchedule(ONBOARDING_SCHEDULE, false, false).enabled).toBe(false)
    expect(scheduleModes(ONBOARDING_SCHEDULE)).toMatchObject({ playHours: true, bedtime: true })
    expect(schedulePreview('Maya', only)).toBe('Maya can play any time there are minutes in the jar. Bedtime 8:00 pm on school nights, 8:30 pm on other nights, everything off until 7:00 am.')
    expect(scheduleLines(child({ schedule: only }), clock)).toEqual(['Bedtime 8:00 pm'])
  })
})
