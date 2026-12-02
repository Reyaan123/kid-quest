import { describe, expect, it } from 'vitest'
import { mapActivity, mapChild, mapInsights, mapRules, mapSchedule, mapTodayList, mapWeek } from './mappers'

describe('mapRules', () => {
  it('keeps only valid subjects and drops the key when all four are on', () => {
    expect(mapRules({ subjects: ['math', 'nope'] }).subjects).toEqual(['math'])
    expect(mapRules({ subjects: ['math', 'spelling', 'reading', 'patterns'] })).not.toHaveProperty('subjects')
    expect(mapRules(null)).toEqual({ minutesPerQuest: 10, dailyMaxMinutes: 60, questionsPerQuest: 5, passMark: 4, difficulty: 1 })
  })
})

describe('mapSchedule', () => {
  it('falls back per field', () => {
    const s = mapSchedule({ enabled: true, schoolDays: [5, 1, 1, 9], school: { playFrom: '16:00' }, wake: 'x' })
    expect(s.enabled).toBe(true)
    expect(s.schoolDays).toEqual([1, 5])
    expect(s.school).toEqual({ playFrom: '16:00', playUntil: '19:30', bedtime: '20:00' })
    expect(s.wake).toBe('07:00')
  })
})

describe('mapTodayList', () => {
  it('maps the overview and drops rows without an id', () => {
    const [c, ...rest] = mapTodayList([
      {
        child: { id: 'c1', nickname: 'Maya', avatar: 'teal', settings: {}, schedule: {}, balance_seconds: 1440, locked: false, locked_until: null },
        earned_today_seconds: 600,
        sets_today: 2,
        bonus_today_seconds: 300,
        status: 'playing',
        status_detail: { title: 'How Volcanoes Work' },
        play_state: { can_play: true, can_practice: true, block: 'ok', until: null },
        pending_request: { id: 'r1', child_id: 'c1', minutes: 10, reason: 'finish_video', status: 'pending', created_at: 'a', expires_at: 'b' },
        recent: [{ id: 7, child_id: 'c1', kind: 'bonus', at: 'x', data: { minutes: 10 } }, { kind: 'mystery' }],
      },
      { child: {} },
    ])
    expect(rest).toEqual([])
    expect(c).toMatchObject({ id: 'c1', avatar: 'teal', balanceSeconds: 1440, givenTodaySeconds: 300, status: 'playing' })
    expect(c?.statusDetail).toEqual({ title: 'How Volcanoes Work' })
    expect(c?.pendingRequest).toMatchObject({ id: 'r1', minutes: 10, reason: 'finish_video' })
    expect(c?.recent).toHaveLength(1)
    expect(c?.recent[0]?.id).toBe('7')
  })
})

describe('mapActivity', () => {
  it('maps practice detail and lesson titles', () => {
    const item = mapActivity({
      id: 1,
      kind: 'practice',
      data: { subject: 'lesson', lesson_title: 'Frogs', correct: 3, total: 4, passed: true, seconds_awarded: 600, detail: [{ s: 'lesson', ok: true, q: 'Q', a: 'A', c: 'A' }] },
    })
    expect(item).toMatchObject({ kind: 'practice', data: { subject: 'lesson', lessonTitle: 'Frogs', secondsAwarded: 600 } })
    if (item?.kind === 'practice') expect(item.data.detail).toEqual([{ s: 'lesson', ok: true, q: 'Q', a: 'A', c: 'A' }])
  })
  it('maps request outcomes and play sessions', () => {
    expect(mapActivity({ kind: 'request', data: { request_id: 'r', minutes: 5, reason: 'weekend', status: 'denied' } })).toMatchObject({
      data: { requestId: 'r', status: 'denied', grantedMinutes: null },
    })
    expect(mapActivity({ kind: 'play', ended_at: 'e', data: { type: 'game', ref: 'pairs', title: 'Pairs', seconds: 90 } })).toMatchObject({
      endedAt: 'e',
      data: { type: 'game', seconds: 90 },
    })
  })
})

describe('mapChild / mapWeek / mapInsights', () => {
  it('maps a child row', () => {
    const c = mapChild({ id: 'c', nickname: 'Theo', avatar: 'pink', word_list: ['cat', 3], videos: [{ id: 'abcdefghijk', title: 'T' }, { title: 'no id' }] })
    expect(c).toMatchObject({ avatar: 'blue', wordList: ['cat'], videos: [{ id: 'abcdefghijk', title: 'T' }] })
  })
  it('maps a week with zeros by default', () => {
    const w = mapWeek({ week_start: '2026-11-30', totals: { sets: 3, earned_s: 60 }, days: [{ date: '2026-11-30', sets: 1 }] })
    expect(w.totals).toEqual({ sets: 3, passed: 0, correct: 0, total: 0, earnedS: 60, playedS: 0, givenS: 0 })
    expect(w.days[0]).toEqual({ date: '2026-11-30', sets: 1, passed: 0, earnedS: 0, playedS: 0 })
    expect(w.requests).toEqual({ asked: 0, approved: 0, denied: 0 })
  })
  it('maps insights', () => {
    const i = mapInsights({ subjects: [{ subject: 'reading', weeks: [{ week_start: 'w', correct: 1, total: 2 }] }], skills: [{ skill: 'read.main', correct: 2, total: 5 }] })
    expect(i.subjects[0]).toEqual({ subject: 'reading', weeks: [{ weekStart: 'w', correct: 1, total: 2 }] })
    expect(i.skills[0]).toEqual({ skill: 'read.main', correct: 2, total: 5 })
  })
})
