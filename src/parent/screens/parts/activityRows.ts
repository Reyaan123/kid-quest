/**
 * Activity rows (DESIGN 13.22): time column, icon, sentence + meta. Practice rows expand to the
 * questions with the child's answer and the correct one (P7.3).
 */
import { esc } from '../../../shared/dom'
import {
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  CirclePlay,
  Clock,
  Hand,
  LayoutGrid,
  Link,
  ListChecks,
  Minus,
  Pause,
  Play,
  Plus,
  School,
  Shapes,
  SlidersHorizontal,
  SpellCheck,
  TabletSmartphone,
  Users,
  X,
  icon,
  type IconNode,
} from '../../../shared/icons'
import { activitySentence, decisionsByRequest, foldDecisions, promptText, type TextContext } from '../../lib/activityText'
import { localDay, shortDay, timeText } from '../../lib/format'
import type { ActivityItem, SubjectOrLesson } from '../../lib/model'

const SUBJECT_ICON: Record<SubjectOrLesson, IconNode> = {
  math: Calculator,
  spelling: SpellCheck,
  reading: BookOpen,
  patterns: Shapes,
  lesson: School,
}

const SUBJECT_CLASS: Record<SubjectOrLesson, string> = {
  math: 'pp-ic--math',
  spelling: 'pp-ic--words',
  reading: 'pp-ic--reading',
  patterns: 'pp-ic--logic',
  lesson: '',
}

function rowIcon(item: ActivityItem): { glyph: IconNode; cls: string } {
  switch (item.kind) {
    case 'practice':
      return { glyph: SUBJECT_ICON[item.data.subject], cls: SUBJECT_CLASS[item.data.subject] }
    case 'play':
      return { glyph: item.data.type === 'game' ? LayoutGrid : CirclePlay, cls: '' }
    case 'bonus':
      return { glyph: Plus, cls: 'pp-ic--minutes' }
    case 'request':
      return { glyph: Hand, cls: '' }
    case 'decision':
      return { glyph: item.data.approved ? Check : X, cls: item.data.approved ? 'pp-ic--minutes' : '' }
    case 'adjust':
      return { glyph: Minus, cls: '' }
    case 'pause':
      return { glyph: Pause, cls: '' }
    case 'resume':
      return { glyph: Play, cls: '' }
    case 'pause_ended':
      return { glyph: Clock, cls: '' }
    case 'rules':
      return { glyph: SlidersHorizontal, cls: '' }
    case 'words':
      return { glyph: ListChecks, cls: '' }
    case 'device_linked':
      return { glyph: Link, cls: '' }
    case 'device_unlinked':
      return { glyph: TabletSmartphone, cls: '' }
    case 'member_joined':
    case 'member_left':
    case 'member_removed':
    case 'role_changed':
      return { glyph: Users, cls: '' }
  }
}

function detailList(item: Extract<ActivityItem, { kind: 'practice' }>, id: string): string {
  const detail = item.data.detail
  if (!detail || detail.length === 0) return `<div class="pp-act__detail" id="${esc(id)}" hidden><p class="t-small ink-2">Question details aren’t available for this set.</p></div>`
  const lines = detail
    .map(
      (q) =>
        `<li class="pp-q"><span class="pp-q__mark ${q.ok ? 'pp-q__mark--ok' : 'pp-q__mark--bad'}">${icon(q.ok ? Check : X, { size: 16, label: q.ok ? 'Right' : 'Wrong' })}</span>` +
        `<span class="pp-q__text">${questionLines(item.data.subject, q)}</span></li>`,
    )
    .join('')
  return `<div class="pp-act__detail" id="${esc(id)}" hidden><ol class="pp-qs" role="list">${lines}</ol></div>`
}

/**
 * The prompt and what the child picked. A spelling prompt holds the word itself, so it reads as
 * "Spell “whisper”" and "Spelled it right" instead of "Picked whisper" (critique minor 8, L17).
 */
function questionLines(subject: SubjectOrLesson, q: { q: string; a: string; c: string; ok: boolean }): string {
  if (subject === 'spelling') {
    return (
      `<span class="pp-q__prompt">Spell “${esc(q.c)}”</span>` +
      `<span class="pp-q__answers">${q.ok ? 'Picked the right spelling' : `Picked “${esc(q.a)}”`}</span>`
    )
  }
  return (
    `<span class="pp-q__prompt">${esc(promptText(q.q))}</span>` +
    `<span class="pp-q__answers">${q.ok ? `Picked ${esc(q.a)}` : `Picked ${esc(q.a)} · Right answer ${esc(q.c)}`}</span>`
  )
}

const CHILD_KINDS = new Set(['practice', 'play', 'request'])

/** "Maya finished Math · 4 of 5 right" for the child's own events; "Maya · You added 10 minutes" otherwise. */
function withName(item: ActivityItem, text: string): string {
  const name = `<span class="pp-act__name">${esc(item.nickname)}</span>`
  if (CHILD_KINDS.has(item.kind)) return `${name} ${esc(text.charAt(0).toLowerCase() + text.slice(1))}`
  return `${name} · ${esc(text)}`
}

export interface RowOptions {
  /** Prefix the sentence with the child's name (the "All" view). */
  readonly withName?: boolean
  /** Compact rows on Today: no expansion. */
  readonly compact?: boolean
  /** Family-local today: rows from other days show the day above the time. */
  readonly today?: string
  /**
   * Whether the signed-in grown-up may read a child's practice details (critique H3: "Requests only"
   * may not). Without it practice rows don't expand. Default: yes.
   */
  readonly details?: (childId: string) => boolean
}

export function activityRow(item: ActivityItem, ctx: TextContext, opts: RowOptions = {}, decisions?: ReturnType<typeof decisionsByRequest>): string {
  const s = activitySentence(item, ctx, item.kind === 'request' ? decisions?.get(item.data.requestId) : undefined)
  const { glyph, cls } = rowIcon(item)
  const time = timeText(item.at, ctx.tz, ctx.h24)
  const day = opts.today ? localDay(new Date(item.at), ctx.tz) : null
  const dayLabel = day && opts.today && day !== opts.today ? shortDay(day).slice(0, 3) : ''
  const main = opts.withName ? withName(item, s.text) : esc(s.text)
  const meta = s.meta ? `<span class="pp-act__meta">${esc(s.meta)}</span>` : ''
  const timeCell = dayLabel ? `<span class="pp-act__day">${esc(dayLabel)}</span>${esc(time)}` : esc(time)
  const body = `<span class="pp-act__time">${timeCell}</span><span class="pp-act__icon ${cls}">${icon(glyph, { size: 20 })}</span><span class="pp-act__text"><span class="pp-act__line">${main}</span>${meta}</span>`
  if (item.kind === 'practice' && !opts.compact && (opts.details?.(item.childId) ?? true)) {
    const detailId = `act-${item.id}`
    return (
      `<li class="pp-act pp-act--practice"><button type="button" class="pp-act__row" aria-expanded="false" aria-controls="${esc(detailId)}">` +
      `${body}<span class="pp-act__chev">${icon(ChevronDown, { size: 20 })}</span></button>${detailList(item, detailId)}</li>`
    )
  }
  return `<li class="pp-act${opts.compact ? ' pp-act--compact' : ''}"><div class="pp-act__row">${body}</div></li>`
}

export function activityList(items: readonly ActivityItem[], ctx: TextContext, opts: RowOptions = {}): string {
  const decisions = decisionsByRequest(items)
  return `<ul class="pp-acts" role="list">${foldDecisions(items).map((i) => activityRow(i, ctx, opts, decisions)).join('')}</ul>`
}

/** Expand / collapse practice rows (delegated). */
export function toggleActivity(e: Event): boolean {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('.pp-act__row[aria-expanded]')
  if (!btn) return false
  const open = btn.getAttribute('aria-expanded') !== 'true'
  btn.setAttribute('aria-expanded', String(open))
  const panel = document.getElementById(btn.getAttribute('aria-controls') ?? '')
  if (panel) panel.hidden = !open
  return true
}
