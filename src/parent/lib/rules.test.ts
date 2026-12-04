import { describe, expect, it } from 'vitest'
import { DEFAULT_RULES, DEFAULT_SCHEDULE } from './mappers'
import type { Schedule } from './model'
import {
  ONBOARDING_SCHEDULE,
  bandForGrade,
  enabledSubjects,
  rulesSummary,
  sameRules,
  schedulePreview,
  validateRules,
  withQuestions,
  withSubjects,
} from './rules'

describe('subjects key', () => {
  it('treats a missing key as all four', () => {
    expect(enabledSubjects(DEFAULT_RULES)).toEqual(['math', 'spelling', 'reading', 'patterns'])
  })
  it('omits the key when all four are on and keeps order otherwise', () => {
    expect(withSubjects(DEFAULT_RULES, ['patterns', 'math', 'spelling', 'reading'])).not.toHaveProperty('subjects')
    expect(withSubjects(DEFAULT_RULES, ['reading', 'math']).subjects).toEqual(['math', 'reading'])
    expect(withSubjects({ ...DEFAULT_RULES, subjects: ['math'] }, [])).not.toHaveProperty('subjects')
  })
  it('compares rules with and without an explicit full subject list', () => {
    expect(sameRules(DEFAULT_RULES, { ...DEFAULT_RULES, subjects: ['math', 'spelling', 'reading', 'patterns'] })).toBe(true)
    expect(sameRules(DEFAULT_RULES, { ...DEFAULT_RULES, subjects: ['math'] })).toBe(false)
  })
})

describe('grades and questions', () => {
  it('maps grades to bands', () => {
    expect(['K', '1', '2', '3', '4', '5'].map((g) => bandForGrade(g as 'K'))).toEqual([1, 1, 2, 2, 3, 3])
  })
  it('pulls the pass mark down with the question count', () => {
    expect(withQuestions(DEFAULT_RULES, 3)).toMatchObject({ questionsPerQuest: 3, passMark: 3 })
    expect(withQuestions(DEFAULT_RULES, 10)).toMatchObject({ questionsPerQuest: 10, passMark: 4 })
  })
})

describe('validateRules (P5.2)', () => {
  const on: Schedule = ONBOARDING_SCHEDULE
  it('accepts the defaults', () => {
    expect(validateRules(DEFAULT_RULES, on)).toEqual({})
  })
  it('rejects a pass mark above the question count', () => {
    expect(validateRules({ ...DEFAULT_RULES, passMark: 6 }, on).passMark).toMatch(/can't be more than the 5/)
  })
  it('needs 5-minute steps and ordered windows', () => {
    expect(validateRules(DEFAULT_RULES, { ...on, school: { ...on.school, playFrom: '15:03' } })['school.playFrom']).toMatch(/5-minute/)
    expect(validateRules(DEFAULT_RULES, { ...on, school: { ...on.school, playFrom: '19:30' } })['school.playUntil']).toMatch(/after it starts/)
    expect(validateRules(DEFAULT_RULES, { ...on, free: { ...on.free, playUntil: '21:00' } })['free.playUntil']).toMatch(/by bedtime \(8:30 pm\)/)
  })
  it('bounds bedtime and wake', () => {
    const late = { ...on, school: { playFrom: '15:00', playUntil: '19:00', bedtime: '23:45' } }
    expect(validateRules(DEFAULT_RULES, late)['school.bedtime']).toMatch(/between 6:00 pm and 11:30 pm/)
    expect(validateRules(DEFAULT_RULES, { ...on, wake: '04:30' }).wake).toMatch(/5:00 am and 9:30 am/)
  })
  it('skips window checks when play hours are off', () => {
    expect(validateRules(DEFAULT_RULES, { ...DEFAULT_SCHEDULE, school: { playFrom: '20:00', playUntil: '19:00', bedtime: '20:00' } })).toEqual({})
  })
})

describe('schedule preview (P5.5)', () => {
  it('states school days in words', () => {
    expect(schedulePreview('Maya', ONBOARDING_SCHEDULE)).toBe(
      'On school days, Maya can play 3:00–7:30 pm. Bedtime 8:00 pm, everything off until 7:00 am. On other days, 8:00 am–7:30 pm, bedtime 8:30 pm.',
    )
  })
  it('says when play hours are off', () => {
    expect(schedulePreview('Theo', DEFAULT_SCHEDULE)).toMatch(/^No schedule\. Theo can play any time/)
  })
  it('uses one sentence when every day is the same type', () => {
    expect(schedulePreview('Theo', { ...ONBOARDING_SCHEDULE, schoolDays: [] })).toBe(
      'Every day, Theo can play 8:00 am–7:30 pm. Bedtime 8:30 pm, everything off until 7:00 am.',
    )
  })
  it('summarises rules for the child page', () => {
    expect(rulesSummary(DEFAULT_RULES, ONBOARDING_SCHEDULE)).toBe('10 min per set · earn up to 60 a day · play 3:00–7:30 pm')
    expect(rulesSummary(DEFAULT_RULES, DEFAULT_SCHEDULE)).toBe('10 min per set · earn up to 60 a day · no schedule')
  })
})
