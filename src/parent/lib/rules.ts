/**
 * Rules and schedule: presets, the optional `subjects` key (PRODUCT 12.2, normalised here because
 * src/logic/store.ts sanitizeSettings doesn't know it yet), validation (P5.2) and the plain-words
 * preview (P5.5). Pure.
 */
import { clockRange, clockText } from './format'
import type { AutoAnswer, GradeBand, Rules, Schedule, Subject, SubjectOrLesson } from './model'
import { SUBJECTS } from './mappers'

export const SUBJECT_NAMES: Record<SubjectOrLesson, string> = {
  math: 'Math',
  spelling: 'Words',
  reading: 'Reading',
  patterns: 'Logic',
  lesson: 'Teacher lesson',
}

/** Subject id -> the design-system tint name used by iconSquare. */
export const SUBJECT_TONE: Record<Subject, 'math' | 'words' | 'reading' | 'logic'> = {
  math: 'math',
  spelling: 'words',
  reading: 'reading',
  patterns: 'logic',
}

export const BAND_NAMES: Record<GradeBand, string> = { 1: 'K–1', 2: '2–3', 3: '4–5' }

/** Grade picker K..5 -> band (PRODUCT P2.2). */
export const GRADES = ['K', '1', '2', '3', '4', '5'] as const
export type Grade = (typeof GRADES)[number]
export const bandForGrade = (g: Grade): GradeBand => (g === 'K' || g === '1' ? 1 : g === '2' || g === '3' ? 2 : 3)

/** Subjects that are on; a missing key means all four. */
export function enabledSubjects(rules: Rules): Subject[] {
  const on = rules.subjects ? SUBJECTS.filter((s) => rules.subjects?.includes(s)) : [...SUBJECTS]
  return on.length > 0 ? on : [...SUBJECTS]
}

/** Writes the subjects key the way the database expects: omitted when all four are on. */
export function withSubjects(rules: Rules, on: readonly Subject[]): Rules {
  const clean = SUBJECTS.filter((s) => on.includes(s))
  const { subjects: _drop, ...rest } = rules
  return clean.length === 0 || clean.length === SUBJECTS.length ? rest : { ...rest, subjects: clean }
}

export interface Preset {
  readonly id: 'light' | 'standard' | 'generous'
  readonly name: string
  readonly minutesPerQuest: number
  readonly dailyMaxMinutes: number
}

export const PRESETS: readonly Preset[] = [
  { id: 'light', name: 'Light', minutesPerQuest: 5, dailyMaxMinutes: 30 },
  { id: 'standard', name: 'Standard', minutesPerQuest: 10, dailyMaxMinutes: 60 },
  { id: 'generous', name: 'Generous', minutesPerQuest: 15, dailyMaxMinutes: 90 },
]

/** "10 min per set · earn up to 60 min a day": the 60 is an earning cap, not a play limit (critique H4). */
export const presetLine = (p: Preset): string => `${p.minutesPerQuest} min per set · earn up to ${p.dailyMaxMinutes} min a day`

/** Minutes left in the jar that a new child keeps overnight (critique H4: on by default). */
export const CARRY_OVER_DEFAULT = 30
/** Room above the earning cap for minutes carried over or given. */
const PLAY_CAP_HEADROOM = 30

/** A new child's play limit: the earning cap plus room for carried-over and given minutes, in 15-minute steps. */
export function playCapFor(dailyMaxMinutes: number): number {
  return Math.min(300, Math.max(15, Math.ceil((dailyMaxMinutes + PLAY_CAP_HEADROOM) / 15) * 15))
}

/**
 * New children start with a daily play limit and a carry-over limit when the server supports them
 * (critique H4: "up to 60 min a day" must not mean unlimited play). Existing values are kept.
 */
export function withPlayDefaults(rules: Rules, features: readonly string[]): Rules {
  let out = rules
  if (features.includes('play_cap') && out.dailyPlayMaxMinutes === undefined) out = withOptional(out, 'dailyPlayMaxMinutes', playCapFor(out.dailyMaxMinutes))
  if (features.includes('carry_over') && out.carryOverMaxMinutes === undefined) out = withOptional(out, 'carryOverMaxMinutes', CARRY_OVER_DEFAULT)
  return out
}

/** The deal in one sentence under the presets: "Maya can play up to 90 min a day. Up to 30 unused minutes carry over to tomorrow." */
export function limitsSentence(name: string, rules: Rules): string {
  const parts: string[] = []
  parts.push(rules.dailyPlayMaxMinutes === undefined ? `${name} can play as long as there are minutes in the jar.` : `${name} can play up to ${rules.dailyPlayMaxMinutes} min a day.`)
  if (rules.carryOverMaxMinutes !== undefined) parts.push(rules.carryOverMaxMinutes === 0 ? 'Nothing carries over to tomorrow.' : `Up to ${rules.carryOverMaxMinutes} unused minutes carry over to tomorrow.`)
  return parts.join(' ')
}

/** Onboarding default (P2.3): play hours on. */
export const ONBOARDING_SCHEDULE: Schedule = {
  v: 1,
  enabled: true,
  schoolDays: [1, 2, 3, 4, 5],
  school: { playFrom: '15:00', playUntil: '19:30', bedtime: '20:00' },
  free: { playFrom: '08:00', playUntil: '19:30', bedtime: '20:30' },
  wake: '07:00',
}

export type RuleField =
  | 'passMark'
  | 'subjects'
  | 'school.playFrom'
  | 'school.playUntil'
  | 'school.bedtime'
  | 'free.playFrom'
  | 'free.playUntil'
  | 'free.bedtime'
  | 'wake'

export type RuleErrors = Partial<Record<RuleField, string>>

const STEP_RE = /^([01]\d|2[0-3]):[0-5][05]$/

function windowErrors(prefix: 'school' | 'free', w: Schedule['school'], h24: boolean): RuleErrors {
  const out: RuleErrors = {}
  const label = prefix === 'school' ? 'school days' : 'other days'
  for (const key of ['playFrom', 'playUntil', 'bedtime'] as const) {
    if (!STEP_RE.test(w[key])) out[`${prefix}.${key}`] = 'Use 5-minute steps, like 3:05 or 3:10.'
  }
  if (Object.keys(out).length) return out
  if (w.playFrom >= w.playUntil) out[`${prefix}.playUntil`] = `Play on ${label} has to end after it starts.`
  else if (w.playUntil > w.bedtime) out[`${prefix}.playUntil`] = `Play on ${label} has to end by bedtime (${clockText(w.bedtime, h24)}).`
  if (w.bedtime < '18:00' || w.bedtime > '23:30') out[`${prefix}.bedtime`] = 'Pick a bedtime between 6:00 pm and 11:30 pm.'
  return out
}

/** P5.2 validation. Empty object = valid. */
export function validateRules(rules: Rules, schedule: Schedule, h24 = false): RuleErrors {
  const out: RuleErrors = {}
  if (rules.passMark > rules.questionsPerQuest) {
    out.passMark = `The pass mark can't be more than the ${rules.questionsPerQuest} questions in a set.`
  }
  if (rules.subjects && rules.subjects.length === 0) out.subjects = 'At least one subject stays on.'
  if (!STEP_RE.test(schedule.wake)) out.wake = 'Use 5-minute steps, like 7:00 or 7:05.'
  else if (schedule.wake < '05:00' || schedule.wake > '09:30') out.wake = 'Pick a time between 5:00 am and 9:30 am.'
  if (!schedule.enabled) return out
  return { ...out, ...windowErrors('school', schedule.school, h24), ...windowErrors('free', schedule.free, h24) }
}

/** "Maya can play 3:00–7:30 pm. Bedtime 8:00 pm, everything off until 7:00 am." */
function windowSentence(name: string, lead: string, w: Schedule['school'], wake: string, h24: boolean): string {
  return `${lead}, ${name} can play ${clockRange(w.playFrom, w.playUntil, h24)}. Bedtime ${clockText(w.bedtime, h24)}, everything off until ${clockText(wake, h24)}.`
}

/** True when only bedtime applies: play windows run from wake to bedtime (no play-hour limit). */
export function bedtimeOnly(s: Schedule): boolean {
  return s.enabled && s.school.playFrom === s.wake && s.free.playFrom === s.wake && s.school.playUntil === s.school.bedtime && s.free.playUntil === s.free.bedtime
}

export interface ScheduleModes {
  readonly playHours: boolean
  readonly bedtime: boolean
  /** The schedule with real play windows (defaults when only bedtime was stored). */
  readonly base: Schedule
}

/**
 * The database has one `enabled` flag for play hours and bedtime together. "Bedtime only" is
 * stored as windows that span wake..bedtime, so the parent can turn bedtime on by itself
 * (critique minor 10) without a schema change.
 */
export function scheduleModes(s: Schedule): ScheduleModes {
  if (!s.enabled) return { playHours: false, bedtime: false, base: s }
  if (!bedtimeOnly(s)) return { playHours: true, bedtime: true, base: s }
  const d = ONBOARDING_SCHEDULE
  // Default windows that still end by the stored bedtime (review: 18:30 bedtime vs 19:30 default).
  const fit = (w: Schedule['school'], bedtime: string): Schedule['school'] => ({ playFrom: w.playFrom, playUntil: w.playUntil > bedtime ? bedtime : w.playUntil, bedtime })
  return {
    playHours: false,
    bedtime: true,
    base: { ...s, school: fit(d.school, s.school.bedtime), free: fit(d.free, s.free.bedtime) },
  }
}

/** The schedule to save for the two switches. Play hours always include a bedtime. */
export function composeSchedule(base: Schedule, playHours: boolean, bedtime: boolean): Schedule {
  if (playHours) return { ...base, enabled: true }
  if (!bedtime) {
    // The database checks the windows even when the schedule is off: never store broken ones.
    const ok = Object.keys(windowErrors('school', base.school, false)).length === 0 && Object.keys(windowErrors('free', base.free, false)).length === 0
    const keep = base.overrides ? { overrides: base.overrides } : {}
    return ok ? { ...base, enabled: false } : { ...ONBOARDING_SCHEDULE, schoolDays: base.schoolDays, wake: base.wake, enabled: false, ...keep }
  }
  return {
    ...base,
    enabled: true,
    school: { playFrom: base.wake, playUntil: base.school.bedtime, bedtime: base.school.bedtime },
    free: { playFrom: base.wake, playUntil: base.free.bedtime, bedtime: base.free.bedtime },
  }
}

/** P5.5 one-line preview (two sentences when school days and other days differ). */
export function schedulePreview(name: string, s: Schedule, h24 = false): string {
  if (!s.enabled) return `No schedule. ${name} can play any time there are minutes in the jar.`
  if (bedtimeOnly(s)) {
    const same = s.school.bedtime === s.free.bedtime
    const bed = same ? clockText(s.school.bedtime, h24) : `${clockText(s.school.bedtime, h24)} on school nights, ${clockText(s.free.bedtime, h24)} on other nights`
    return `${name} can play any time there are minutes in the jar. Bedtime ${bed}, everything off until ${clockText(s.wake, h24)}.`
  }
  const allSchool = s.schoolDays.length === 7
  const noSchool = s.schoolDays.length === 0
  if (noSchool) return windowSentence(name, 'Every day', s.free, s.wake, h24)
  if (allSchool) return windowSentence(name, 'Every day', s.school, s.wake, h24)
  const school = windowSentence(name, 'On school days', s.school, s.wake, h24)
  const free = `On other days, ${clockRange(s.free.playFrom, s.free.playUntil, h24)}, bedtime ${clockText(s.free.bedtime, h24)}.`
  return `${school} ${free}`
}

/** Child detail row sub: "10 min per set · 60 min a day · play 3:00–7:30 pm". */
export function rulesSummary(rules: Rules, s: Schedule, h24 = false): string {
  const base = `${rules.minutesPerQuest} min per set · earn up to ${rules.dailyMaxMinutes} a day`
  if (!s.enabled) return `${base} · no schedule`
  if (bedtimeOnly(s)) return `${base} · bedtime ${clockText(s.school.bedtime, h24)}`
  const w = s.schoolDays.length === 0 ? s.free : s.school
  return `${base} · play ${clockRange(w.playFrom, w.playUntil, h24)}`
}

/** JSON with object keys sorted, so two equal values compare equal whatever order their keys were set in. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(v)
}

export function sameRules(a: Rules, b: Rules): boolean {
  return stable(withSubjects(a, enabledSubjects(a))) === stable(withSubjects(b, enabledSubjects(b)))
}

export const sameSchedule = (a: Schedule, b: Schedule): boolean => stable(a) === stable(b)

/** Set or clear an optional number rule (daily play limit, carry-over). */
export function withOptional(rules: Rules, key: 'dailyPlayMaxMinutes' | 'carryOverMaxMinutes', value: number | null): Rules {
  const { [key]: _old, ...rest } = rules
  return value === null ? rest : { ...rest, [key]: value }
}

/** Pass mark follows the question count down (4 of 5 -> 3 of 3) so a smaller set stays valid. */
export function withQuestions(rules: Rules, questions: number): Rules {
  return { ...rules, questionsPerQuest: questions, passMark: Math.min(rules.passMark, questions) }
}

/** 'give-15' -> the rule; 'deny' -> say no; anything else -> null (critique B1: 5, 10 or 15 minutes, as the API allows). */
export function autoFromValue(v: string): AutoAnswer | null {
  if (v === 'deny') return { mode: 'deny', upTo: 10, ifPassedToday: true }
  const m = /^give-(5|10|15)$/.exec(v)
  return m ? { mode: 'give', upTo: Number(m[1]) as AutoAnswer['upTo'], ifPassedToday: true } : null
}
