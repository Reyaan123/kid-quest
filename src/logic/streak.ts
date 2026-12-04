/**
 * The child's 7-day streak row (DESIGN 13.24). The server gives the streak length; the device knows
 * which days it saw a passed set. Together they rebuild this week's dots without reading activity.
 */
export type StreakDay = 'done' | 'today' | 'future' | 'missed' | 'off'

export interface StreakInput {
  /** Family-local today, YYYY-MM-DD. */
  readonly today: string
  /** Server streak (API 7.4). */
  readonly streakDays: number
  /** ISO weekdays that are school days; empty means every day counts. */
  readonly schoolDays: readonly number[]
  /** Family-local days this device saw a passed set. */
  readonly passDays: readonly string[]
  /** A pass is known for today (from this device or the server's earned time). */
  readonly passedToday: boolean
  /** Holiday ranges (schedule.overrides): a holiday is a non-school day, so it never breaks a streak. */
  readonly holidays?: readonly { readonly from: string; readonly to: string }[]
}

const MAX_WALK = 400

function parse(day: string): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d))
}

export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function addDays(day: string, n: number): string {
  const t = parse(day)
  t.setUTCDate(t.getUTCDate() + n)
  return dayKey(t)
}

export function isoDow(day: string): number {
  const dow = parse(day).getUTCDay()
  return dow === 0 ? 7 : dow
}

/** A school day: a weekday the family counts, and not inside a holiday range (database: streak_days_at). */
const isSchool = (day: string, schoolDays: readonly number[], holidays: StreakInput['holidays'] = []): boolean =>
  (schoolDays.length === 0 || schoolDays.includes(isoDow(day))) && !holidays.some((h) => h.from <= day && day <= h.to)

/** Days that belong to the current streak, walking back the way the server counts them. */
export function streakDates(input: StreakInput): Set<string> {
  const passes = new Set(input.passDays)
  const done = new Set<string>()
  let remaining = Math.max(0, Math.floor(input.streakDays))
  let day = input.passedToday || passes.has(input.today) ? input.today : addDays(input.today, -1)
  for (let i = 0; remaining > 0 && i < MAX_WALK; i++, day = addDays(day, -1)) {
    if (isSchool(day, input.schoolDays, input.holidays) || passes.has(day)) {
      done.add(day)
      remaining--
    }
  }
  return done
}

/** Monday-first week of dots. */
export function streakWeek(input: StreakInput): StreakDay[] {
  const done = streakDates(input)
  for (const d of input.passDays) done.add(d)
  if (input.passedToday) done.add(input.today)
  const monday = addDays(input.today, 1 - isoDow(input.today))
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i)
    if (done.has(day)) return 'done'
    if (day === input.today) return 'today'
    if (day > input.today) return 'future'
    return isSchool(day, input.schoolDays, input.holidays) ? 'missed' : 'off'
  })
}

/** Keep the last few weeks of pass days only (bounded storage). */
export function prunePassDays(days: readonly string[], today: string, keep = 21): string[] {
  const floor = addDays(today, -keep)
  return [...new Set(days)].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d > floor && d <= today).sort()
}
