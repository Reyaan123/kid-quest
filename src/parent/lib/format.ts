/**
 * Numbers, times and dates in the voice of DESIGN 3.1: "10 min", "4:30 pm" (or "16:30" on a
 * 24-hour locale), family time zone for every clock time and calendar day. Pure, no DOM.
 */

/** True when the browser's locale prefers a 24-hour clock. */
export function prefers24h(): boolean {
  try {
    const cycle = (new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions() as { hourCycle?: string }).hourCycle
    return cycle === 'h23' || cycle === 'h24'
  } catch {
    return false
  }
}

/** "15:30" -> "3:30 pm" (or "15:30" with h24). */
export function clockText(hhmm: string, h24 = false): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  if (h24) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  const suffix = h < 12 ? 'am' : 'pm'
  const hour = h % 12 === 0 ? 12 : h % 12
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`
}

/** "15:00", "19:30" -> "3:00–7:30 pm"; "08:00", "19:30" -> "8:00 am–7:30 pm". */
export function clockRange(from: string, to: string, h24 = false): string {
  if (h24) return `${clockText(from, true)}–${clockText(to, true)}`
  const a = clockText(from)
  const b = clockText(to)
  const sameHalf = a.slice(-2) === b.slice(-2)
  return sameHalf ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`
}

interface ZonedParts {
  readonly date: string
  readonly hhmm: string
  readonly weekday: number
}

const partsCache = new Map<string, Intl.DateTimeFormat>()

function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = partsCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    })
    partsCache.set(tz, f)
  }
  return f
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Calendar date, wall-clock time and ISO weekday of an instant in a time zone. */
export function zoned(at: Date, tz: string): ZonedParts {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = partsFormatter(tz).formatToParts(at)
  } catch {
    parts = partsFormatter('UTC').formatToParts(at)
  }
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  const hour = get('hour') === '24' ? '00' : get('hour')
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hhmm: `${hour}:${get('minute')}`,
    weekday: WEEKDAYS.indexOf(get('weekday')) + 1,
  }
}

/** "4:30 pm" for an instant, in the family time zone. */
export function timeText(iso: string | Date, tz: string, h24 = false): string {
  const at = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(at.getTime())) return ''
  return clockText(zoned(at, tz).hhmm, h24)
}

/** Family-local calendar day "YYYY-MM-DD". */
export const localDay = (at: Date, tz: string): string => zoned(at, tz).date

const toUtc = (ymd: string): Date => new Date(`${ymd}T12:00:00Z`)
const fromUtc = (d: Date): string => d.toISOString().slice(0, 10)

export function addDays(ymd: string, n: number): string {
  const d = toUtc(ymd)
  d.setUTCDate(d.getUTCDate() + n)
  return fromUtc(d)
}

/** ISO weekday of a calendar day, Monday = 1. */
export function isoWeekday(ymd: string): number {
  const day = toUtc(ymd).getUTCDay()
  return day === 0 ? 7 : day
}

export const mondayOf = (ymd: string): string => addDays(ymd, 1 - isoWeekday(ymd))

export const isYmd = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUtc(s).getTime()) && fromUtc(toUtc(s)) === s

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** "Dec 2", joined with a no-break space so "Dec / 2" never splits (visual 8). */
export function shortDate(ymd: string): string {
  const d = toUtc(ymd)
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

/** "Tuesday" */
export const weekdayName = (ymd: string): string => DAY_NAMES[isoWeekday(ymd) - 1] ?? ''

/** "Wed, Dec 2" */
export const shortDay = (ymd: string): string => `${weekdayName(ymd).slice(0, 3)}, ${shortDate(ymd)}`

/** Day picker heading: "Today · Wed, Dec 2", "Yesterday · Tue, Dec 1", "Monday · Nov 30". */
export function dayHeading(ymd: string, today: string): string {
  if (ymd === today) return `Today · ${shortDay(ymd)}`
  if (ymd === addDays(today, -1)) return `Yesterday · ${shortDay(ymd)}`
  return `${weekdayName(ymd)} · ${shortDate(ymd)}`
}

/** "Nov 30 – Dec 6" */
export const weekRange = (monday: string): string => `${shortDate(monday)} – ${shortDate(addDays(monday, 6))}`

/** Whole minutes for a stat: 0 s -> 0, under a minute -> 1 (it was used), otherwise rounded. */
export function minutesOf(seconds: number): number {
  if (seconds <= 0) return 0
  return Math.max(1, Math.round(seconds / 60))
}

/** "36 min", "1 h 55 min", "2 h". */
export function durationText(seconds: number): string {
  const total = minutesOf(seconds)
  if (total < 60) return `${total} min`
  const h = Math.floor(total / 60)
  const m = total % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** "10 minutes", "1 minute". */
export const minutesWord = (n: number): string => (n === 1 ? '1 minute' : `${n} minutes`)

/** "87%" or null when nothing was answered (render as "—"). */
export function percentText(correct: number, total: number): string | null {
  if (!(total > 0)) return null
  return `${Math.round((correct / total) * 100)}%`
}

/** "just now", "4 min ago", "2 h ago", "yesterday", "3 days ago", "Nov 21". */
export function agoText(iso: string | null, now: Date, tz: string): string {
  if (!iso) return ''
  const at = new Date(iso)
  const ms = now.getTime() - at.getTime()
  if (Number.isNaN(ms)) return ''
  const min = Math.floor(ms / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const today = localDay(now, tz)
  const day = localDay(at, tz)
  if (day === today) return `${Math.floor(min / 60)} h ago`
  if (day === addDays(today, -1)) return 'yesterday'
  for (let n = 2; n <= 6; n++) if (day === addDays(today, -n)) return `${n} days ago`
  return shortDate(day)
}

/** Request list meta: "Today 4:12 pm", "Yesterday 6:41 pm", "Mon, Nov 30 6:41 pm"; never split between day and time (visual 8). */
export function whenText(iso: string, now: Date, tz: string, h24 = false): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  const today = localDay(now, tz)
  const day = localDay(at, tz)
  const time = timeText(at, tz, h24)
  if (day === today) return `Today ${time}`
  if (day === addDays(today, -1)) return `Yesterday ${time}`
  return `${shortDay(day)} ${time}`
}

/** "Expires in 14:32" countdown text for pairing codes. */
export function countdownText(msLeft: number): string {
  const s = Math.max(0, Math.ceil(msLeft / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
