/**
 * The sample family (PRODUCT.md section 9): Alex, Maya (grade 3, teal) and Theo (grade 1, gold), with 14 days of
 * believable history ending "now". Deterministic: the same instant and time zone always give the same document,
 * and every fixed id (people, children, devices, class, lesson) is the same at any instant.
 */
import { defaultVideos } from '../../logic/videoLibrary'
import { genCode, seededRng, uuidFrom, type Rng } from './ids'
import { DEFAULT_SCHEDULE, MAX_BALANCE_SECONDS, playStateAt } from './rules'
import { detailFor, MAYA_SKILLS, MAYA_WORDS, pickSkill, SAMPLE_LESSON, THEO_SKILLS, type SkillMix } from './seedContent'
import { addDays, hhmmToSec, instantOf, isoDow, localDate, MS_PER_MINUTE, MS_PER_SECOND, type DateStr } from './time'
import {
  DEMO_DOC_VERSION,
  type ActivityRow,
  type ChildRecord,
  type DemoDoc,
  type JsonObject,
  type QuestLogRow,
  type TimeRequestRow,
} from './types'

export const DEMO_SEED = 20261202
export const HISTORY_DAYS = 14

/**
 * Sample videos: the curated library defaults per band from src/logic/videoLibrary.ts (verified ids; the demo does not
 * break if that file changes; never add an id that has not been checked against YouTube oEmbed).
 */
/** Maya's videos (grades 2–3): the curated, oEmbed-verified library defaults (src/logic/videoLibrary.ts). */
export const DEMO_VIDEOS: readonly { readonly id: string; readonly title: string }[] = defaultVideos(2)
const THEO_VIDEOS: readonly { readonly id: string; readonly title: string }[] = defaultVideos(1)

const GAMES = [{ ref: 'pairs', title: 'Pairs' }, { ref: 'toggle', title: 'Toggle' }] as const

export interface DemoIds {
  readonly parent: string
  readonly teacher: string
  readonly maya: string
  readonly theo: string
  readonly mayaDevice: string
  readonly theoDevice: string
  readonly classId: string
  readonly lesson: string
  readonly assignment: string
}

/** The fixed ids, drawn first from the seeded RNG so they never depend on the time of day. */
export function demoIds(rng: Rng = seededRng(DEMO_SEED)): DemoIds {
  const next = () => uuidFrom(rng)
  return {
    parent: next(), teacher: next(), maya: next(), theo: next(), mayaDevice: next(), theoDevice: next(),
    classId: next(), lesson: next(), assignment: next(),
  }
}

const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1))
const iso = (ms: number) => new Date(ms).toISOString()

interface Pending {
  readonly events: (Omit<ActivityRow, 'id'> & { logRef?: Omit<QuestLogRow, 'id'> })[]
  readonly logs: Omit<QuestLogRow, 'id'>[]
  readonly requests: TimeRequestRow[]
}

interface ChildPlan {
  readonly id: string
  readonly words: readonly string[]
  readonly skills: SkillMix
  readonly subjectWeights: readonly (readonly [string, number])[]
  readonly minutesPerQuest: number
  readonly capFor: (daysAgo: number) => number
  readonly passMark: number
  readonly total: number
  readonly firstSetAt: (school: boolean) => string
  readonly playMinutes: readonly [number, number]
  /** Latest local time play may end (the schedule window), seconds since midnight. */
  readonly playEndsBy: (school: boolean) => number
}

class Builder {
  readonly pending: Pending = { events: [], logs: [], requests: [] }
  readonly rng: Rng
  readonly tz: string
  readonly now: number
  readonly today: DateStr
  readonly parentId: string
  constructor(rng: Rng, tz: string, now: number, parentId: string) {
    this.rng = rng
    this.tz = tz
    this.now = now
    this.today = localDate(now, tz)
    this.parentId = parentId
  }

  at(daysAgo: number, hhmm: string): number {
    return instantOf(addDays(this.today, -daysAgo), hhmmToSec(hhmm), this.tz)
  }

  event(child: string, at: number, kind: string, actor: ActivityRow['actor'], data: JsonObject, endedAt: number | null = null): void {
    if (at > this.now) return
    this.pending.events.push({
      child_id: child, at: iso(at), ended_at: endedAt === null ? null : iso(endedAt), kind, actor,
      actor_id: actor === 'parent' ? this.parentId : null, data,
    })
  }

  request(child: string, createdAt: number, minutes: number, reason: string, outcome: 'approved' | 'denied' | 'expired' | 'pending', granted?: number): void {
    const id = uuidFrom(this.rng)
    const decidedAt = outcome === 'approved' || outcome === 'denied' ? createdAt + int(this.rng, 60, 240) * MS_PER_SECOND : null
    this.pending.requests.push({
      id, child_id: child, minutes, reason, status: outcome,
      granted_minutes: outcome === 'approved' ? (granted ?? minutes) : null,
      created_at: iso(createdAt), expires_at: iso(createdAt + 10 * MS_PER_MINUTE),
      decided_at: decidedAt === null ? null : iso(decidedAt), decided_by: decidedAt === null ? null : this.parentId, note: null,
    })
    this.event(child, createdAt, 'request', 'child', { request_id: id, minutes, reason })
    if (decidedAt !== null) {
      const g = outcome === 'approved' ? (granted ?? minutes) : 0
      this.event(child, decidedAt, 'decision', 'parent', { request_id: id, approved: outcome === 'approved', minutes_requested: minutes, minutes_granted: g })
    }
  }
}

function pickSubject(rng: Rng, weights: ChildPlan['subjectWeights']): string {
  let r = rng()
  for (const [subject, w] of weights) {
    if (r < w) return subject
    r -= w
  }
  return weights[0][0]
}

interface DayResult {
  readonly earned: number
  readonly lastEnd: number
}

/** One practice set ending at `end`: quest_log row + practice event. Returns seconds awarded. */
function practiceSet(b: Builder, plan: ChildPlan, end: number, subject: string, capLeft: number, lesson?: { id: string; title: string }): number {
  const detail = Array.from({ length: plan.total }, () => {
    if (lesson) {
      const q = SAMPLE_LESSON.questions[Math.floor(b.rng() * SAMPLE_LESSON.questions.length)]
      const ok = b.rng() < 0.85
      return { s: 'lesson', ok, q: q.prompt, a: ok ? q.answer : q.choices.find((c) => c !== q.answer) ?? q.answer, c: q.answer }
    }
    const [skill, p] = pickSkill(b.rng, plan.skills, subject)
    return detailFor(b.rng, skill, b.rng() < p, plan.words)
  })
  const correct = detail.filter((d) => d.ok).length
  const passed = correct >= Math.min(plan.passMark, plan.total)
  const full = passed ? plan.minutesPerQuest * 60 : 0
  const award = Math.min(full, Math.max(0, capLeft))
  const log: Omit<QuestLogRow, 'id'> = {
    child_id: plan.id, lesson_id: lesson?.id ?? null, subject: lesson ? 'lesson' : subject, correct, total: plan.total,
    seconds_awarded: award, created_at: iso(end), passed, detail, duration_s: null,
  }
  if (end > b.now) return 0
  b.pending.logs.push(log)
  const data: JsonObject = {
    subject: log.subject, correct, total: plan.total, passed, seconds_awarded: award, capped: passed && award < full,
  }
  if (lesson) Object.assign(data, { lesson_id: lesson.id, lesson_title: lesson.title })
  b.pending.events.push({ child_id: plan.id, at: iso(end), ended_at: null, kind: 'practice', actor: 'child', actor_id: null, data, logRef: log })
  return award
}

function playSessions(b: Builder, plan: ChildPlan, start: number, seconds: number, school: boolean, date: DateStr): number {
  const limit = instantOf(date, plan.playEndsBy(school), b.tz)
  let t = start
  let left = seconds
  let played = 0
  const parts = int(b.rng, 1, 3)
  for (let i = 0; i < parts && left > 60; i++) {
    const len = i === parts - 1 ? left : Math.round(left / (parts - i) + int(b.rng, -120, 120))
    const useGame = b.rng() < 0.3
    const video = DEMO_VIDEOS[Math.floor(b.rng() * DEMO_VIDEOS.length)]
    const game = GAMES[Math.floor(b.rng() * GAMES.length)]
    const end = Math.min(t + len * MS_PER_SECOND + int(b.rng, 0, 90) * MS_PER_SECOND, limit, b.now - 3 * MS_PER_MINUTE)
    const active = Math.min(len, Math.floor((end - t) / MS_PER_SECOND))
    if (active < 60) break
    const data: JsonObject = useGame
      ? { type: 'game', ref: game.ref, title: game.title, seconds: active }
      : { type: 'video', ref: video.id, title: video.title, seconds: active }
    b.event(plan.id, t, 'play', 'child', data, end)
    played += active
    left -= active
    t = end + int(b.rng, 3, 15) * MS_PER_MINUTE
  }
  return played
}

function simulateDay(b: Builder, plan: ChildPlan, daysAgo: number, jar: { value: number }, extraSets?: (t: number) => number): DayResult {
  const date = addDays(b.today, -daysAgo)
  const school = isoDow(date) <= 5
  const sets = school ? int(b.rng, 1, 3) : int(b.rng, 0, 2)
  let t = instantOf(date, hhmmToSec(plan.firstSetAt(school)), b.tz) + int(b.rng, 0, 20) * MS_PER_MINUTE
  let earned = 0
  for (let i = 0; i < sets; i++) {
    t += plan.total * int(b.rng, 18, 35) * MS_PER_SECOND
    earned += practiceSet(b, plan, t, pickSubject(b.rng, plan.subjectWeights), plan.capFor(daysAgo) - earned)
    t += int(b.rng, 6, 25) * MS_PER_MINUTE
  }
  if (extraSets) earned += extraSets(t)
  jar.value = Math.min(MAX_BALANCE_SECONDS, jar.value + earned)
  const want = int(b.rng, plan.playMinutes[0], plan.playMinutes[1]) * 60
  jar.value -= playSessions(b, plan, t + int(b.rng, 2, 10) * MS_PER_MINUTE, Math.min(jar.value, want), school, date)
  return { earned, lastEnd: t }
}

function mayaToday(b: Builder, plan: ChildPlan): number {
  // Maya practised and watched a video in the last two hours, then asked for more (the live moment).
  const earliest = b.at(0, '07:30')
  let earned = 0
  for (const minutesAgo of [95, 62]) {
    const end = b.now - minutesAgo * MS_PER_MINUTE
    if (end >= earliest) earned += practiceSet(b, plan, end, minutesAgo === 95 ? 'math' : 'spelling', plan.capFor(0) - earned)
  }
  const sessions: [number, number, number][] = [[48, 36, 2], [21, 3, 0]]
  for (const [fromAgo, toAgo, video] of sessions) {
    const start = b.now - fromAgo * MS_PER_MINUTE
    const end = b.now - toAgo * MS_PER_MINUTE
    if (start < earliest) continue
    const v = DEMO_VIDEOS[video]
    b.event(plan.id, start, 'play', 'child', { type: 'video', ref: v.id, title: v.title, seconds: Math.round((end - start) / MS_PER_SECOND) - 20 }, end)
  }
  return earned
}

function plans(ids: DemoIds): { maya: ChildPlan; theo: ChildPlan } {
  return {
    maya: {
      id: ids.maya, words: MAYA_WORDS, skills: MAYA_SKILLS, total: 5, passMark: 4, minutesPerQuest: 15,
      subjectWeights: [['math', 0.4], ['spelling', 0.25], ['reading', 0.2], ['patterns', 0.15]],
      capFor: (daysAgo) => (daysAgo >= 11 ? 45 : 60) * 60,
      firstSetAt: (school) => (school ? '15:40' : '10:05'),
      playMinutes: [20, 55],
      playEndsBy: () => hhmmToSec('20:15'),
    },
    theo: {
      id: ids.theo, words: [], skills: THEO_SKILLS, total: 5, passMark: 4, minutesPerQuest: 10,
      subjectWeights: [['math', 0.45], ['spelling', 0.25], ['reading', 0.15], ['patterns', 0.15]],
      capFor: () => 45 * 60,
      firstSetAt: (school) => (school ? '15:10' : '09:15'),
      playMinutes: [20, 40],
      playEndsBy: () => hhmmToSec('19:25'),
    },
  }
}

function mayaSpecials(b: Builder, ids: DemoIds): void {
  const m = ids.maya
  b.event(m, b.at(13, '18:00'), 'device_linked', 'system', { label: 'Maya’s iPad' })
  b.event(m, b.at(12, '19:05'), 'words', 'parent', { count: MAYA_WORDS.length })
  b.event(m, b.at(11, '20:15'), 'rules', 'parent', { changes: [{ key: 'dailyMaxMinutes', from: 45, to: 60 }] })
  b.request(m, b.at(8, '17:40'), 10, 'finish_video', 'approved')
  b.event(m, b.at(6, '18:30'), 'bonus', 'parent', { minutes: 15 })
  b.request(m, b.at(4, '19:05'), 15, 'finish_game', 'denied')
  const pauseAt = b.at(3, '17:10')
  b.event(m, pauseAt, 'pause', 'parent', { until: iso(pauseAt + 60 * MS_PER_MINUTE), mode: 'hour' })
  b.event(m, b.at(3, '18:24'), 'pause_ended', 'system', {})
  b.request(m, b.at(2, '16:50'), 5, 'with_friend', 'expired')
  b.request(m, b.now - 60 * MS_PER_SECOND, 10, 'finish_video', 'pending')
}

function theoSpecials(b: Builder, ids: DemoIds): void {
  const t = ids.theo
  b.event(t, b.at(12, '18:30'), 'device_linked', 'system', { label: 'Family iPhone' })
  b.request(t, b.at(10, '18:50'), 5, 'finish_game', 'approved')
  b.event(t, b.at(9, '16:00'), 'bonus', 'parent', { minutes: 10 })
  b.event(t, b.at(6, '20:40'), 'rules', 'parent', { changes: [{ key: 'schedule.school.bedtime', from: '20:30', to: '20:00' }] })
  b.event(t, b.at(5, '16:30'), 'pause', 'parent', { until: null, mode: 'indefinite' })
  b.event(t, b.at(5, '17:15'), 'resume', 'parent', {})
  b.request(t, b.at(3, '19:20'), 10, 'weekend', 'denied')
  b.request(t, b.at(1, '18:40'), 10, 'finish_video', 'approved', 15)
}

function child(ids: DemoIds, b: Builder, key: 'maya' | 'theo', settings: JsonObject, schedule: JsonObject): ChildRecord {
  const created = iso(b.at(13, key === 'maya' ? '17:50' : '17:55'))
  return {
    id: ids[key], owner_id: ids.parent, nickname: key === 'maya' ? 'Maya' : 'Theo', avatar: key === 'maya' ? 'teal' : 'gold',
    settings, schedule, word_list: key === 'maya' ? [...MAYA_WORDS] : [], videos: (key === 'maya' ? DEMO_VIDEOS : THEO_VIDEOS).map((v) => ({ ...v })),
    balance_seconds: 0, earned_date: null, earned_seconds: 0, stars: 0, quests_done: 0, locked: false, locked_until: null,
    created_at: created, updated_at: created, played_date: null, played_seconds: 0, rolled_date: null,
    rolled_trim_seconds: 0, played_by_day: {}, locked_by: null, locked_at: null,
  }
}

const starsFor = (correct: number, total: number) => {
  const r = correct / total
  return r >= 1 ? 3 : r >= 0.8 ? 2 : r >= 0.5 ? 1 : 0
}

/** Fill the ledger columns from the generated quest log. */
function ledger(c: ChildRecord, logs: readonly Omit<QuestLogRow, 'id'>[], tz: string, balance: number): ChildRecord {
  const mine = logs.filter((l) => l.child_id === c.id)
  const last = mine.reduce<string | null>((acc, l) => (acc === null || l.created_at > acc ? l.created_at : acc), null)
  const earnedDate = last === null ? null : localDate(Date.parse(last), tz)
  const earnedSeconds = mine.filter((l) => earnedDate !== null && localDate(Date.parse(l.created_at), tz) === earnedDate)
    .reduce((s, l) => s + l.seconds_awarded, 0)
  return {
    ...c, balance_seconds: balance, earned_date: earnedDate, earned_seconds: earnedSeconds,
    stars: mine.reduce((s, l) => s + starsFor(l.correct, l.total), 0), quests_done: mine.filter((l) => l.passed).length,
  }
}

function finish(b: Builder): { events: ActivityRow[]; logs: QuestLogRow[] } {
  const logs = [...b.pending.logs].sort((x, y) => x.created_at.localeCompare(y.created_at))
  const logIds = new Map(logs.map((l, i) => [l, i + 1]))
  const events = b.pending.events
    .map((e, order) => ({ e, order }))
    .sort((x, y) => x.e.at.localeCompare(y.e.at) || x.order - y.order)
    .map(({ e }, i): ActivityRow => {
      const { logRef, ...row } = e
      const data = logRef ? { ...row.data, quest_log_id: logIds.get(logRef) ?? 0 } : row.data
      return { ...row, id: i + 1, data }
    })
  return { events, logs: logs.map((l, i) => ({ ...l, id: i + 1 })) }
}

export function createSeed(now: number, tz: string): DemoDoc {
  const rng = seededRng(DEMO_SEED)
  const ids = demoIds(rng)
  const joinCode = genCode(rng)
  const b = new Builder(rng, tz, now, ids.parent)
  const { maya, theo } = plans(ids)
  const lessonAt = b.at(6, '08:30')

  const mayaJar = { value: 0 }
  const theoJar = { value: 0 }
  for (let daysAgo = HISTORY_DAYS - 1; daysAgo >= 1; daysAgo--) {
    simulateDay(b, maya, daysAgo, mayaJar, daysAgo === 5
      ? (t) => practiceSet(b, maya, t + 4 * MS_PER_MINUTE, 'lesson', maya.capFor(5), { id: ids.lesson, title: SAMPLE_LESSON.title })
      : undefined)
    simulateDay(b, theo, daysAgo, theoJar)
  }
  mayaToday(b, maya)
  simulateDay(b, theo, 0, theoJar)
  mayaSpecials(b, ids)
  theoSpecials(b, ids)
  const { events, logs } = finish(b)

  const mayaSettings: JsonObject = { minutesPerQuest: 15, dailyMaxMinutes: 60, questionsPerQuest: 5, passMark: 4, difficulty: 2 }
  const theoSettings: JsonObject = { minutesPerQuest: 10, dailyMaxMinutes: 45, questionsPerQuest: 5, passMark: 4, difficulty: 1 }
  const theoSchedule: JsonObject = { ...DEFAULT_SCHEDULE, enabled: true }
  const mayaRow = ledger(child(ids, b, 'maya', mayaSettings, { ...DEFAULT_SCHEDULE }), logs, tz, 140)
  const theoRow = ledger(child(ids, b, 'theo', theoSettings, theoSchedule), logs, tz, 1500)
  const lastTheo = events.filter((e) => e.child_id === ids.theo).map((e) => e.ended_at ?? e.at).sort().pop() ?? iso(b.at(1, '19:00'))

  return {
    v: DEMO_DOC_VERSION,
    seeded_at: iso(now),
    seq: { activity_events: events.length, quest_log: logs.length, material_chunks: 0 },
    users: [
      { id: ids.parent, email: 'alex@example.com', is_anonymous: false, user_metadata: { display_name: 'Alex' }, created_at: iso(b.at(14, '20:00')) },
      { id: ids.teacher, email: 'ms.rivera@example.com', is_anonymous: false, user_metadata: { display_name: 'Ms. Rivera' }, created_at: iso(b.at(30, '12:00')) },
      { id: ids.mayaDevice, email: null, is_anonymous: true, user_metadata: {}, created_at: iso(b.at(13, '17:59')) },
      { id: ids.theoDevice, email: null, is_anonymous: true, user_metadata: {}, created_at: iso(b.at(12, '18:29')) },
    ],
    sessions: { grownup: ids.parent, kid: ids.mayaDevice },
    tables: {
      profiles: [
        { id: ids.parent, display_name: 'Alex', timezone: tz, teaching: false, onboarded: true, created_at: iso(b.at(14, '20:00')) },
        { id: ids.teacher, display_name: 'Ms. Rivera', timezone: tz, teaching: true, onboarded: true, created_at: iso(b.at(30, '12:00')) },
      ],
      children: [mayaRow, theoRow],
      devices: [
        { user_id: ids.mayaDevice, child_id: ids.maya, label: 'Maya’s iPad', paired_at: iso(b.at(13, '18:00')), last_seen: iso(now - 50 * MS_PER_SECOND) },
        { user_id: ids.theoDevice, child_id: ids.theo, label: 'Family iPhone', paired_at: iso(b.at(12, '18:30')), last_seen: lastTheo },
      ],
      pairing_codes: [],
      pair_attempts: [],
      classes: [{ id: ids.classId, teacher_id: ids.teacher, name: 'Room 12', join_code: joinCode, created_at: iso(b.at(20, '09:00')) }],
      class_members: [{ class_id: ids.classId, child_id: ids.maya, added_by: ids.parent }],
      materials: [],
      material_chunks: [],
      lessons: [{
        id: ids.lesson, author_id: ids.teacher, title: SAMPLE_LESSON.title, text: SAMPLE_LESSON.text,
        questions: JSON.parse(JSON.stringify(SAMPLE_LESSON.questions)), status: 'published', created_at: iso(lessonAt), updated_at: iso(lessonAt),
      }],
      assignments: [{ id: ids.assignment, lesson_id: ids.lesson, class_id: ids.classId, child_id: null, assigned_by: ids.teacher, created_at: iso(lessonAt + MS_PER_MINUTE) }],
      quest_log: logs,
      quest_tokens: [],
      spend_batches: [],
      time_requests: b.pending.requests.filter((r) => Date.parse(r.created_at) <= now),
      activity_events: events,
      rate_events: [],
      ai_usage: [],
      family_members: [],
      invite_codes: [],
    },
  }
}

/** For tests and docs: what the seed's children can do at `now` (Theo's schedule is on, Maya's is off). */
export function seedPlayStates(doc: DemoDoc, now: number): Record<string, string> {
  const tz = doc.tables.profiles[0].timezone
  return Object.fromEntries(doc.tables.children.map((c) => [c.nickname, playStateAt(c, tz, now).block]))
}
