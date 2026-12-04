/**
 * snake_case database JSON -> parent models (API.md 8). Defensive: unknown or missing values get
 * safe defaults so a malformed row never renders "undefined" or "NaN".
 */
import type {
  ActivityItem,
  AvatarColor,
  ChildInsights,
  ChildRecord,
  ChildStatus,
  ChildToday,
  Device,
  AdjustReason,
  FamilyInfo,
  FamilyRole,
  Holiday,
  MemberRole,
  RequestNote,
  GradeBand,
  NamedRequest,
  PlayBlock,
  PlayState,
  Profile,
  QuestionDetail,
  RequestReason,
  RequestStatus,
  Rules,
  Schedule,
  Subject,
  SubjectOrLesson,
  TimeRequest,
  WeekTotals,
  WeeklySummary,
} from './model'

type Raw = Record<string, unknown>

const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const obj = (v: unknown): Raw => (isObj(v) ? v : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : fallback)
const optStr = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const optNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const bool = (v: unknown): boolean => v === true

export const SUBJECTS: readonly Subject[] = ['math', 'spelling', 'reading', 'patterns']
const AVATARS: readonly AvatarColor[] = ['blue', 'purple', 'teal', 'green', 'gold', 'red']
const REASONS: readonly RequestReason[] = ['finish_video', 'finish_game', 'weekend', 'with_friend', 'something_else']
const STATUSES: readonly RequestStatus[] = ['pending', 'approved', 'denied', 'expired', 'cancelled']
const BLOCKS: readonly PlayBlock[] = ['ok', 'paused', 'bedtime', 'before_window', 'after_window', 'play_cap', 'empty']
const NOTES: readonly RequestNote[] = ['do_a_set', 'dinner', 'homework', 'bedtime_soon']
const ADJUST_REASONS: readonly AdjustReason[] = ['undo', 'consequence', 'mistake', 'carry_over']
const ROLES: readonly FamilyRole[] = ['owner', 'full', 'requests']
const MEMBER_ROLES: readonly MemberRole[] = ['full', 'requests']
const optNote = (v: unknown): RequestNote | null => (typeof v === 'string' && (NOTES as readonly string[]).includes(v) ? (v as RequestNote) : null)
const inRange = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null)
const CHILD_STATUSES: readonly ChildStatus[] = ['playing', 'practising', 'online', 'offline', 'no_device']

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

export const asAvatar = (v: unknown): AvatarColor => oneOf(v, AVATARS, 'blue')
export const asSubject = (v: unknown): SubjectOrLesson => oneOf<SubjectOrLesson>(v, [...SUBJECTS, 'lesson'], 'math')

export const DEFAULT_RULES: Rules = { minutesPerQuest: 10, dailyMaxMinutes: 60, questionsPerQuest: 5, passMark: 4, difficulty: 1 }

export const DEFAULT_SCHEDULE: Schedule = {
  v: 1,
  enabled: false,
  schoolDays: [1, 2, 3, 4, 5],
  school: { playFrom: '15:00', playUntil: '19:30', bedtime: '20:00' },
  free: { playFrom: '08:00', playUntil: '19:30', bedtime: '20:30' },
  wake: '07:00',
}

export function mapRules(raw: unknown): Rules {
  const r = obj(raw)
  const d = DEFAULT_RULES
  const subjects = Array.isArray(r.subjects) ? SUBJECTS.filter((s) => (r.subjects as unknown[]).includes(s)) : null
  const base: Rules = {
    minutesPerQuest: num(r.minutesPerQuest, d.minutesPerQuest),
    dailyMaxMinutes: num(r.dailyMaxMinutes, d.dailyMaxMinutes),
    questionsPerQuest: num(r.questionsPerQuest, d.questionsPerQuest),
    passMark: num(r.passMark, d.passMark),
    difficulty: ([1, 2, 3].includes(num(r.difficulty)) ? num(r.difficulty) : d.difficulty) as GradeBand,
  }
  const auto = obj(r.autoAnswer)
  const autoAnswer =
    (auto.mode === 'deny' || auto.mode === 'give') && [5, 10, 15].includes(num(auto.upTo))
      ? { autoAnswer: { mode: auto.mode as 'deny' | 'give', upTo: num(auto.upTo) as 5 | 10 | 15, ifPassedToday: bool(auto.ifPassedToday) } }
      : {}
  const playCap = inRange(r.dailyPlayMaxMinutes, 15, 300)
  const carry = inRange(r.carryOverMaxMinutes, 0, 120)
  const extra = { ...autoAnswer, ...(playCap !== null ? { dailyPlayMaxMinutes: playCap } : {}), ...(carry !== null ? { carryOverMaxMinutes: carry } : {}) }
  return subjects && subjects.length > 0 && subjects.length < 4 ? { ...base, subjects, ...extra } : { ...base, ...extra }
}

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const hhmm = (v: unknown, fallback: string): string => (typeof v === 'string' && HHMM_RE.test(v) ? v : fallback)

function mapWindow(raw: unknown, fallback: Schedule['school']): Schedule['school'] {
  const w = obj(raw)
  return { playFrom: hhmm(w.playFrom, fallback.playFrom), playUntil: hhmm(w.playUntil, fallback.playUntil), bedtime: hhmm(w.bedtime, fallback.bedtime) }
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/

/** schedule.overrides: kept as stored (the server validated them); anything malformed is dropped. */
export function mapOverrides(raw: unknown): Holiday[] {
  return arr(raw)
    .filter(isObj)
    .filter((o) => typeof o.from === 'string' && typeof o.to === 'string' && YMD_RE.test(o.from) && YMD_RE.test(o.to) && o.from <= o.to)
    .map((o) => ({ from: o.from as string, to: o.to as string, type: 'free' as const }))
    .slice(0, 10)
}

export function mapSchedule(raw: unknown): Schedule {
  const s = obj(raw)
  const d = DEFAULT_SCHEDULE
  const days = arr(s.schoolDays).filter((n): n is number => typeof n === 'number' && n >= 1 && n <= 7)
  const overrides = mapOverrides(s.overrides)
  return {
    v: 1,
    enabled: bool(s.enabled),
    schoolDays: Array.isArray(s.schoolDays) ? [...new Set(days)].sort() : d.schoolDays,
    school: mapWindow(s.school, d.school),
    free: mapWindow(s.free, d.free),
    wake: hhmm(s.wake, d.wake),
    // Kept only when present, so a schedule without holidays saves exactly as before.
    ...(overrides.length ? { overrides } : {}),
  }
}

export function mapPlayState(raw: unknown): PlayState {
  const p = obj(raw)
  return { canPlay: bool(p.can_play), canPractice: p.can_practice !== false, block: oneOf(p.block, BLOCKS, 'ok'), until: optStr(p.until) }
}

export function mapRequest(raw: unknown): TimeRequest {
  const r = obj(raw)
  return {
    id: str(r.id),
    childId: str(r.child_id),
    minutes: num(r.minutes, 10),
    reason: oneOf(r.reason, REASONS, 'something_else'),
    status: oneOf(r.status, STATUSES, 'pending'),
    grantedMinutes: optNum(r.granted_minutes),
    createdAt: str(r.created_at),
    expiresAt: str(r.expires_at),
    decidedAt: optStr(r.decided_at),
    note: optNote(r.note),
    answeredByName: optStr(r.answered_by_name),
  }
}

export function mapNamedRequest(raw: unknown): NamedRequest {
  return { ...mapRequest(raw), nickname: str(obj(raw).nickname, 'Your child') }
}

function mapDetail(raw: unknown): QuestionDetail[] | null {
  if (!Array.isArray(raw)) return null
  return raw.filter(isObj).map((d) => ({ s: str(d.s), ok: bool(d.ok), q: str(d.q), a: str(d.a), c: str(d.c) }))
}

function mapChanges(raw: unknown): { key: string; from: unknown; to: unknown }[] {
  return arr(raw)
    .filter(isObj)
    .map((c) => ({ key: str(c.key), from: c.from, to: c.to }))
}

/** One activity event (feed, overview.recent). Returns null for kinds this client doesn't know. */
export function mapActivity(raw: unknown): ActivityItem | null {
  const e = obj(raw)
  const d = obj(e.data)
  const base = { id: str(e.id), childId: str(e.child_id), nickname: str(e.nickname), at: str(e.at), actorId: optStr(e.actor_id), actorName: optStr(e.actor_name) }
  switch (e.kind) {
    case 'practice': {
      const lessonTitle = optStr(d.lesson_title)
      return {
        ...base,
        kind: 'practice',
        data: {
          subject: asSubject(d.subject),
          ...(lessonTitle ? { lessonTitle } : {}),
          correct: num(d.correct),
          total: num(d.total),
          passed: bool(d.passed),
          secondsAwarded: num(d.seconds_awarded),
          capped: bool(d.capped),
          detail: mapDetail(d.detail),
          durationS: inRange(d.duration_s, 0, 86400),
        },
      }
    }
    case 'play':
      return {
        ...base,
        kind: 'play',
        endedAt: optStr(e.ended_at),
        data: { type: d.type === 'game' ? 'game' : 'video', ref: str(d.ref), title: str(d.title, d.type === 'game' ? 'a game' : 'a video'), seconds: num(d.seconds), late: bool(d.late) },
      }
    case 'bonus':
      return { ...base, kind: 'bonus', data: { minutes: num(d.minutes) } }
    case 'request':
      return {
        ...base,
        kind: 'request',
        data: {
          requestId: str(d.request_id),
          minutes: num(d.minutes),
          reason: oneOf(d.reason, REASONS, 'something_else'),
          status: typeof d.status === 'string' ? oneOf(d.status, STATUSES, 'pending') : null,
          grantedMinutes: optNum(d.granted_minutes),
        },
      }
    case 'decision':
      return {
        ...base,
        kind: 'decision',
        data: {
          requestId: str(d.request_id),
          approved: bool(d.approved),
          minutesRequested: num(d.minutes_requested),
          minutesGranted: num(d.minutes_granted),
          auto: bool(d.auto),
          note: optNote(d.note),
        },
      }
    case 'adjust':
      return { ...base, kind: 'adjust', data: { minutes: Math.abs(num(d.minutes)), reason: typeof d.reason === 'string' ? oneOf(d.reason, ADJUST_REASONS, 'mistake') : null } }
    case 'pause':
      return { ...base, kind: 'pause', data: { until: optStr(d.until), mode: oneOf(d.mode, ['hour', 'tomorrow', 'indefinite'] as const, 'indefinite') } }
    case 'resume':
    case 'pause_ended':
      return { ...base, kind: e.kind, data: {} }
    case 'rules':
      return { ...base, kind: 'rules', data: { changes: mapChanges(d.changes), truncated: bool(d.truncated), setup: bool(d.setup) } }
    case 'words':
      return { ...base, kind: 'words', data: { count: num(d.count) } }
    case 'device_linked':
    case 'device_unlinked':
      return { ...base, kind: e.kind, data: { label: str(d.label, 'A device') } }
    case 'member_joined':
    case 'member_left':
    case 'member_removed':
    case 'role_changed': {
      const role = (v: unknown): 'full' | 'requests' | null => (v === 'full' || v === 'requests' ? v : null)
      return { ...base, kind: e.kind, data: { memberId: str(d.member_id), name: str(d.name, 'A grown-up'), role: role(d.role) ?? 'requests', from: role(d.from) } }
    }
    default:
      return null
  }
}

export const mapActivityList = (raw: unknown): ActivityItem[] => arr(raw).map(mapActivity).filter((x): x is ActivityItem => x !== null)

export function mapToday(raw: unknown): ChildToday {
  const t = obj(raw)
  const c = obj(t.child)
  const detail = obj(t.status_detail)
  const title = optStr(detail.title)
  const subject = typeof detail.subject === 'string' ? asSubject(detail.subject) : null
  return {
    id: str(c.id),
    nickname: str(c.nickname, 'Your child'),
    avatar: asAvatar(c.avatar),
    rules: mapRules(c.settings),
    schedule: mapSchedule(c.schedule),
    balanceSeconds: num(c.balance_seconds),
    locked: bool(c.locked),
    lockedUntil: optStr(c.locked_until),
    earnedTodaySeconds: num(t.earned_today_seconds),
    setsToday: num(t.sets_today),
    passedToday: num(t.passed_today),
    correctToday: num(t.correct_today),
    totalToday: num(t.total_today),
    playedTodaySeconds: num(t.played_today_seconds),
    givenTodaySeconds: num(t.bonus_today_seconds),
    status: oneOf(t.status, CHILD_STATUSES, 'no_device'),
    statusDetail: { ...(title ? { title } : {}), ...(subject ? { subject } : {}) },
    lastSeen: optStr(t.last_seen),
    playState: mapPlayState(t.play_state),
    pendingRequest: isObj(t.pending_request) ? mapRequest(t.pending_request) : null,
    streakDays: num(t.streak_days),
    recent: mapActivityList(t.recent),
    features: arr(t.features).filter((f): f is string => typeof f === 'string'),
    role: oneOf(t.role, ROLES, 'owner'),
  }
}

export const mapTodayList = (raw: unknown): ChildToday[] => arr(raw).map(mapToday).filter((c) => c.id !== '')

export function mapChild(raw: unknown): ChildRecord {
  const c = obj(raw)
  return {
    id: str(c.id),
    nickname: str(c.nickname, 'Your child'),
    avatar: asAvatar(c.avatar),
    rules: mapRules(c.settings),
    schedule: mapSchedule(c.schedule),
    wordList: arr(c.word_list).filter((w): w is string => typeof w === 'string'),
    videos: arr(c.videos)
      .filter(isObj)
      .map((v) => ({ id: str(v.id), title: str(v.title, 'YouTube video') }))
      .filter((v) => v.id !== ''),
    balanceSeconds: num(c.balance_seconds),
    locked: bool(c.locked),
    lockedUntil: optStr(c.locked_until),
    createdAt: optStr(c.created_at),
    ownerId: optStr(c.owner_id),
  }
}

export function mapDevice(raw: unknown): Device {
  const d = obj(raw)
  return { userId: str(d.user_id), label: str(d.label) || 'Tablet', pairedAt: str(d.paired_at), lastSeen: optStr(d.last_seen) }
}

export function mapProfile(raw: unknown, id: string): Profile {
  const p = obj(raw)
  return {
    id,
    displayName: str(p.display_name),
    timezone: str(p.timezone) || 'America/New_York',
    teaching: bool(p.teaching),
    onboarded: bool(p.onboarded),
  }
}

function mapTotals(raw: unknown): WeekTotals {
  const t = obj(raw)
  return {
    sets: num(t.sets),
    passed: num(t.passed),
    correct: num(t.correct),
    total: num(t.total),
    earnedS: num(t.earned_s),
    playedS: num(t.played_s),
    givenS: num(t.given_s),
  }
}

export function mapWeek(raw: unknown): WeeklySummary {
  const w = obj(raw)
  const req = obj(w.requests)
  return {
    weekStart: str(w.week_start),
    hasPrevData: bool(w.has_prev_data),
    totals: mapTotals(w.totals),
    prevTotals: mapTotals(w.prev_totals),
    days: arr(w.days)
      .filter(isObj)
      .map((d) => ({ date: str(d.date), sets: num(d.sets), passed: num(d.passed), earnedS: num(d.earned_s), playedS: num(d.played_s) })),
    subjects: arr(w.subjects)
      .filter(isObj)
      .map((s) => ({ subject: asSubject(s.subject), sets: num(s.sets), correct: num(s.correct), total: num(s.total) })),
    skills: arr(w.skills)
      .filter(isObj)
      .map((s) => ({ skill: str(s.skill), correct: num(s.correct), total: num(s.total) })),
    videos: arr(w.videos)
      .filter(isObj)
      .map((v) => ({ id: str(v.id), title: str(v.title, 'YouTube video'), seconds: num(v.seconds) })),
    requests: { asked: num(req.asked), approved: num(req.approved), denied: num(req.denied) },
    streakDays: num(w.streak_days),
  }
}

export function mapInsights(raw: unknown): ChildInsights {
  const i = obj(raw)
  return {
    subjects: arr(i.subjects)
      .filter(isObj)
      .map((s) => ({
        subject: oneOf(s.subject, SUBJECTS, 'math'),
        weeks: arr(s.weeks)
          .filter(isObj)
          .map((wk) => ({ weekStart: str(wk.week_start), correct: num(wk.correct), total: num(wk.total) })),
      })),
    skills: arr(i.skills)
      .filter(isObj)
      .map((s) => ({ skill: str(s.skill), correct: num(s.correct), total: num(s.total) })),
  }
}

/** list_family() (API.md 14.7). */
export function mapFamily(raw: unknown): FamilyInfo {
  const f = obj(raw)
  const role = (v: unknown): MemberRole => oneOf(v, MEMBER_ROLES, 'requests')
  return {
    members: arr(f.members)
      .filter(isObj)
      .map((m) => ({ memberId: str(m.member_id), displayName: str(m.display_name, 'Grown-up') || 'Grown-up', role: role(m.role), createdAt: str(m.created_at) }))
      .filter((m) => m.memberId !== ''),
    invites: arr(f.invites)
      .filter(isObj)
      .map((i) => ({ code: str(i.code), role: role(i.role), expiresAt: str(i.expires_at) }))
      .filter((i) => i.code !== ''),
    memberOf: arr(f.member_of)
      .filter(isObj)
      .map((m) => ({ ownerId: str(m.owner_id), ownerName: str(m.owner_name, 'Grown-up') || 'Grown-up', role: role(m.role), createdAt: str(m.created_at) }))
      .filter((m) => m.ownerId !== ''),
  }
}
