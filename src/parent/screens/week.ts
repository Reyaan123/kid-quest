/**
 * Weekly summary (P8, DESIGN 14.9): real totals against last week, a per-day chart, subjects,
 * the weakest skills with an at-home tip, most watched videos, requests and the streak.
 */
import { esc } from '../../shared/dom'
import { BookOpen, Calculator, CalendarDays, ChevronLeft, ChevronRight, Hand, School, Shapes, SpellCheck, icon, type IconNode } from '../../shared/icons'
import { bindRadioGroup, emptyState, iconButton, iconSquare, list, listRow, progressBar, sectionFooter, sectionHeader, stat } from '../../shared/ui'
import type { Mount } from '../app/session'
import * as api from '../data/api'
import { thumbnailUrl } from '../../logic/youtube'
import { addDays, durationText, isoWeekday, localDay, mondayOf, percentText, weekRange } from '../lib/format'
import type { SubjectOrLesson, WeeklySummary } from '../lib/model'
import { routeHash } from '../lib/route'
import { SUBJECT_NAMES, SUBJECT_TONE } from '../lib/rules'
import { skillHint, skillName } from '../lib/skills'
import { accuracyDelta, daysLabel, deltaText, firstDays, hasPractice, requestsLine, streakLine, worthPractising, type PartialTotals } from '../lib/week'
import { childSwitcher } from './activity'
import { bindChart, dayChart } from './parts/dayChart'
import { can, notAllowedLine } from '../lib/access'
import { header, mountSkeleton, showError, whenFamily } from './common'

const WEEKS_BACK = 16

const SUBJECT_ICON: Record<SubjectOrLesson, IconNode> = { math: Calculator, spelling: SpellCheck, reading: BookOpen, patterns: Shapes, lesson: School }

interface Compare {
  /** Same days of last week, when this week is still running. */
  readonly partial: { readonly n: number; readonly now: PartialTotals; readonly prev: PartialTotals } | null
}

function stats(w: WeeklySummary, cmp: Compare): string {
  const t = w.totals
  const p = w.prevTotals
  const than = cmp.partial ? `${daysLabel(cmp.partial.n)} last week` : 'last week'
  const show = w.hasPrevData
  const delta = (s: string | null) => `<span class="pp-delta">${show && s ? esc(s) : '&nbsp;'}</span>`
  const pct = percentText(t.correct, t.total)
  const now = cmp.partial?.now ?? { sets: t.sets, earnedS: t.earnedS, playedS: t.playedS }
  const prev = cmp.partial?.prev ?? { sets: p.sets, earnedS: p.earnedS, playedS: p.playedS }
  const cell = (inner: string, d: string) => `<div class="pp-statcell">${inner}${d}</div>`
  return (
    `<div class="stat-grid pp-week__stats">` +
    cell(stat({ label: 'Sets passed', value: t.sets ? `${t.passed} of ${t.sets}` : null, sub: t.sets ? `${t.sets - t.passed} not passed` : 'No sets yet' }), delta(deltaText(now.sets, prev.sets, 'count', than))) +
    cell(stat({ label: 'Right', value: pct, sub: t.total ? `${t.correct} of ${t.total} answers` : 'No answers yet' }), delta(cmp.partial ? null : accuracyDelta(w))) +
    cell(stat({ label: 'Earned', value: durationText(t.earnedS), sub: `You gave ${durationText(t.givenS)}` }), delta(deltaText(now.earnedS, prev.earnedS, 'seconds', than))) +
    cell(stat({ label: 'Played', value: durationText(t.playedS), sub: 'Videos and games' }), delta(deltaText(now.playedS, prev.playedS, 'seconds', than))) +
    `</div>` +
    (cmp.partial ? sectionFooter(`So far this week (${daysLabel(cmp.partial.n)}), compared with the same days last week.`) : '')
  )
}

function subjects(w: WeeklySummary): string {
  if (w.subjects.length === 0) return ''
  const rows = w.subjects
    .map((s) => {
      const pct = percentText(s.correct, s.total)
      const bar = s.total ? progressBar({ value: s.correct, max: s.total, label: `${SUBJECT_NAMES[s.subject]} accuracy`, valueText: `${s.correct} of ${s.total} right` }) : ''
      return `<tr><th scope="row"><span class="pp-subj">${s.subject === 'lesson' ? icon(SUBJECT_ICON[s.subject], { size: 20 }) : iconSquare(SUBJECT_ICON[s.subject], { subject: SUBJECT_TONE[s.subject] })}${esc(SUBJECT_NAMES[s.subject])}</span></th><td class="pp-num">${s.sets}</td><td><span class="pp-acc"><span class="tnum">${esc(pct ?? '—')}</span>${bar}</span></td></tr>`
    })
    .join('')
  return `<section class="section">${sectionHeader({ title: 'By subject' })}<div class="pp-tablecell"><table class="pp-table"><thead><tr><th scope="col">Subject</th><th scope="col" class="pp-num">Sets</th><th scope="col" class="pp-num">Right</th></tr></thead><tbody>${rows}</tbody></table></div></section>`
}

function skills(w: WeeklySummary): string {
  const top = worthPractising(w)
  const none = w.skills.length ? 'Nothing stands out this week. Every skill practised was at least 70% right.' : 'Not enough practice this week to point out skills.'
  const inner = top.length
    ? `<ul class="list" role="list">${top
        .map((s) => {
          const hint = skillHint(s.skill)
          return `<li><div class="list-row pp-skill"><span class="list-row__text"><span class="list-row__title">${esc(skillName(s.skill))}</span><span class="list-row__sub">${esc(`${s.correct} of ${s.total} right`)}</span>${hint ? `<span class="pp-hint">${esc(hint)}</span>` : ''}</span></div></li>`
        })
        .join('')}</ul>`
    : list([listRow({ title: none })])
  return `<section class="section">${sectionHeader({ title: 'Worth practising' })}${inner}</section>`
}

function videos(w: WeeklySummary): string {
  if (w.videos.length === 0) return ''
  const rows = w.videos.map((v) =>
    listRow({
      title: v.title,
      value: durationText(v.seconds),
      lead: `<img class="pp-thumb pp-thumb--sm" src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" width="64" height="36">`,
    }),
  )
  return `<section class="section">${sectionHeader({ title: 'Most watched' })}${list(rows)}</section>`
}

function weekBody(w: WeeklySummary, today: string, current: boolean, lastWeekHref: string, cmp: Compare): string {
  if (!hasPractice(w) && w.totals.playedS === 0) {
    return emptyState({ icon: CalendarDays, title: current ? 'No practice this week yet.' : 'No practice this week.', line: 'Sets and play time show up here as they happen.' }) +
      `<p><a href="${esc(lastWeekHref)}">See last week</a></p>`
  }
  return (
    stats(w, cmp) +
    `<section class="section">${sectionHeader({ title: 'By day' })}${dayChart(w, today)}</section>` +
    subjects(w) +
    skills(w) +
    videos(w) +
    `<section class="section">${sectionHeader({ title: 'Requests and streak' })}` +
    list([
      listRow({ title: requestsLine(w.requests), lead: iconSquare(Hand), href: '#requests' }),
      listRow({ title: streakLine(w.streakDays, current), lead: iconSquare(CalendarDays) }),
    ]) +
    `</section>`
  )
}

const drawWeek: Mount = (host, session, route, scope) => {
  if (route.name !== 'week') return
  const children = session.store.today ?? []
  const child = children.find((c) => c.id === route.child) ?? children[0]
  if (!child) {
    session.go('#onboarding/1')
    return
  }
  const clock = session.clock()
  const today = localDay(clock.now, clock.tz)
  const thisWeek = mondayOf(today)
  const oldest = addDays(thisWeek, -7 * WEEKS_BACK)
  const week = route.week && mondayOf(route.week) <= thisWeek && mondayOf(route.week) >= oldest ? mondayOf(route.week) : thisWeek
  const current = week === thisWeek
  const href = (c: string, wk: string) => routeHash({ name: 'week', child: c, week: wk === thisWeek ? null : wk })

  host.innerHTML =
    header('Week') +
    childSwitcher(children, child.id, false, 'Whose week') +
    `<div class="pp-dayrow">` +
    iconButton({ icon: ChevronLeft, label: 'Previous week', disabled: week <= oldest, attrs: { 'data-week': addDays(week, -7) } }) +
    `<h2 class="t-h3 pp-dayrow__title">${esc(current ? `This week · ${weekRange(week)}` : weekRange(week))}</h2>` +
    iconButton({ icon: ChevronRight, label: 'Next week', disabled: current, attrs: { 'data-week': addDays(week, 7) } }) +
    `</div><div data-body></div>`
  const body = host.querySelector<HTMLElement>('[data-body]') as HTMLElement

  const load = async () => {
    if (!can(child, 'insights')) {
      body.innerHTML = emptyState({ icon: CalendarDays, title: 'The week summary is private', line: notAllowedLine(child, 'insights') })
      return
    }
    mountSkeleton(body, 'panels', scope)
    const lastWeek = addDays(week, -7)
    const [r, prev] = await Promise.all([api.week(child.id, week), current && lastWeek >= '2000-01-03' ? api.week(child.id, lastWeek) : Promise.resolve(null)])
    if (scope.dead) return
    if (!r.ok) {
      showError(body, session.store.online ? 'Couldn’t load this week. Try again.' : 'Not available offline. Connect to see this week.', () => void load())
      return
    }
    // Days into this week, Monday = 1 (the week is still running only when it's the current one).
    const n = current ? isoWeekday(today) : 7
    const cmp: Compare = { partial: current && n < 7 && prev?.ok ? { n, now: firstDays(r.data, n), prev: firstDays(prev.data, n) } : null }
    body.innerHTML = weekBody(r.data, today, current, href(child.id, addDays(week, -7)), cmp)
    const chart = body.querySelector<HTMLElement>('.pp-chart')
    if (chart) scope.add(bindChart(chart, r.data))
  }

  const group = host.querySelector<HTMLElement>('.pp-switcher [role="radiogroup"]')
  if (group) scope.add(bindRadioGroup(group, (v) => session.go(href(v, week))))
  scope.listen(host, 'click', (e) => {
    const step = (e.target as HTMLElement).closest<HTMLElement>('[data-week]')
    if (step && step.getAttribute('aria-disabled') !== 'true') session.go(href(child.id, step.dataset.week ?? thisWeek))
  })
  void load()
}

export const mountWeek: Mount = (host, session, route, scope) => {
  whenFamily(host, session, scope, () => drawWeek(host, session, route, scope))
}
