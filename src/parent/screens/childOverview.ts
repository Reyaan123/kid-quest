/**
 * Child detail (P9, DESIGN 14.5): how this child is doing (jar, this week, subjects over four
 * weeks, weakest skills) and where to change their settings. Remove needs the typed nickname.
 */
import { esc } from '../../shared/dom'
import { BookOpen, Calculator, Clapperboard, ListChecks, School, Shapes, SlidersHorizontal, SpellCheck, TabletSmartphone, type IconNode } from '../../shared/icons'
import { button, iconSquare, jar, list, listRow, monogram, progressBar, sectionFooter, sectionHeader, sectionLabel, stat } from '../../shared/ui'
import type { Session } from '../app/session'
import * as api from '../data/api'
import { agoText, durationText, localDay, mondayOf, percentText } from '../lib/format'
import type { ChildInsights, ChildRecord, ChildToday, Subject } from '../lib/model'
import { BAND_NAMES, SUBJECT_NAMES, SUBJECT_TONE, enabledSubjects, rulesSummary } from '../lib/rules'
import { skillName } from '../lib/skills'
import { jarText, scheduleLines, statusText } from '../lib/today'
import type { ChildMount } from './child'
import { backLink, plural } from './common'
import { can, notAllowedLine } from '../lib/access'
import { handleQuickAction, quickActions } from './parts/actions'
import { joinClassSheet, removeChildSheet } from './parts/childSheets'
import { openTakeBack } from './parts/takeBack'

const SUBJECT_ICON: Record<Subject, IconNode> = { math: Calculator, spelling: SpellCheck, reading: BookOpen, patterns: Shapes }
const SKILLS_SHOWN = 5

/** Four week bars, oldest first, current week darkest (critique visual 37: no thin sparklines). */
function weekBars(weeks: ChildInsights['subjects'][number]['weeks']): string {
  const bars = weeks
    .map((w, i) => {
      const pct = w.total ? Math.max(10, Math.round((w.correct / w.total) * 100)) : 0
      const cls = w.total === 0 ? '' : i === weeks.length - 1 ? ' pp-weeks__bar--now' : ' pp-weeks__bar--on'
      return `<span class="pp-weeks__bar${cls}" style="height:${pct}%"></span>`
    })
    .join('')
  return `<span class="pp-weeks" aria-hidden="true">${bars}</span>`
}

function subjectRows(ins: ChildInsights | null, record: ChildRecord): string {
  const on = enabledSubjects(record.rules)
  const rows = (['math', 'spelling', 'reading', 'patterns'] as const).map((s) => {
    const data = ins?.subjects.find((x) => x.subject === s)
    const now = data?.weeks[data.weeks.length - 1]
    const pct = now && now.total > 0 ? percentText(now.correct, now.total) : null
    const tone = SUBJECT_TONE[s]
    const trail = `${data ? weekBars(data.weeks) : ''}<span class="pp-pct tnum">${esc(pct ?? '—')}</span>${pct ? '' : '<span class="visually-hidden">No practice this week</span>'}`
    return listRow({
      title: SUBJECT_NAMES[s],
      sub: on.includes(s) ? undefined : 'Switched off',
      lead: iconSquare(SUBJECT_ICON[s], { subject: tone }),
      trail,
    })
  })
  return `<section class="section">${sectionHeader({ title: 'Subjects' })}${sectionLabel('Right this week · bars show the last 4 weeks')}${list(rows)}</section>`
}

function skillRows(ins: ChildInsights | null, name: string, all: boolean): string {
  const skills = ins?.skills ?? []
  if (skills.length === 0) return `<section class="section">${sectionHeader({ title: 'Skills' })}${list([listRow({ title: 'No practice yet', sub: 'Skills show here after a few sets.' })])}</section>`
  const shown = all ? skills : skills.slice(0, SKILLS_SHOWN)
  const rows = shown.map((s) =>
    listRow({
      title: skillName(s.skill),
      trail: `<span class="tnum">${s.correct} of ${s.total}</span><span class="pp-skillbar">${progressBar({ value: s.correct, max: s.total, label: `${skillName(s.skill)} for ${name}`, valueText: `${s.correct} of ${s.total} right` })}</span>`,
    }),
  )
  const more = !all && skills.length > SKILLS_SHOWN ? button({ label: `Show all ${skills.length}`, variant: 'quiet', flush: true, attrs: { 'data-all-skills': '' } }) : ''
  return `<section class="section" data-skills>${sectionHeader({ title: 'Skills' })}${sectionLabel('Last 28 days, weakest first')}${list(rows)}${more}</section>`
}

function weekBlock(w: Awaited<ReturnType<typeof api.week>> | null, id: string): string {
  const link = { label: 'See the week', href: `#week/${id}` }
  if (!w || !w.ok) return `<section class="section">${sectionHeader({ title: 'This week', link })}<div class="pp-week__stats"><p class="ink-2">${w ? 'Couldn’t load this week.' : 'Loading…'}</p></div></section>`
  const t = w.data.totals
  return (
    `<section class="section">${sectionHeader({ title: 'This week', link })}<div class="stat-row pp-week__stats">` +
    stat({ label: 'Sets passed', value: t.sets ? `${t.passed} of ${t.sets}` : null, sub: t.sets ? undefined : 'None yet' }) +
    stat({ label: 'Right', value: percentText(t.correct, t.total) }) +
    stat({ label: 'Played', value: durationText(t.playedS) }) +
    `</div></section>`
  )
}

/** A grown-up with "requests only" access sees what they may do, and why the rest is missing. */
function limitedRows(r: ChildRecord, today: ChildToday, devices: string): string {
  return (
    `<section class="section">${sectionHeader({ title: `Settings for ${r.nickname}` })}` +
    list([listRow({ title: 'Devices', sub: devices, lead: iconSquare(TabletSmartphone), href: `#child/${r.id}/devices` })]) +
    sectionFooter(notAllowedLine(today, 'edit')) +
    `</section>`
  )
}

function noInsights(today: ChildToday): string {
  return `<section class="section">${sectionHeader({ title: 'Practice' })}${list([listRow({ title: 'Practice details are private', sub: notAllowedLine(today, 'insights') })])}</section>`
}

function settingsRows(session: Session, r: ChildRecord, devices: string, classes: string, owner: boolean): string {
  const base = `#child/${r.id}`
  const ownerRows = owner ? [listRow({ title: 'Classes', value: classes, lead: iconSquare(School), action: true, chevron: true, attrs: { 'data-join': '' } })] : []
  const remove = owner
    ? `<section class="section">${list([listRow({ title: `Remove ${r.nickname}`, action: true, className: 'pp-row--danger', attrs: { 'data-remove': '' } })])}${sectionFooter(`Deletes ${r.nickname}’s profile and history and unlinks their devices.`)}</section>`
    : `<section class="section">${sectionFooter(`Only the grown-up who added ${r.nickname} can remove them or join a class.`)}</section>`
  return (
    `<section class="section">${sectionHeader({ title: `Settings for ${r.nickname}` })}` +
    list([
      listRow({ title: 'Rules and schedule', sub: rulesSummary(r.rules, r.schedule, session.clock().h24), lead: iconSquare(SlidersHorizontal), href: `${base}/rules` }),
      listRow({ title: 'Word list', value: r.wordList.length ? plural(r.wordList.length, 'word', 'words') : 'Not set', lead: iconSquare(ListChecks), href: `${base}/words` }),
      listRow({ title: 'Videos', value: plural(r.videos.length, 'video', 'videos'), lead: iconSquare(Clapperboard), href: `${base}/videos` }),
      listRow({ title: 'Devices', sub: devices, lead: iconSquare(TabletSmartphone), href: `${base}/devices` }),
      ...ownerRows,
    ]) +
    `</section>` +
    remove
  )
}

function head(r: ChildRecord, today: ChildToday | undefined, session: Session): string {
  const clock = session.clock()
  const status = today ? statusText(today, clock) : null
  const lines = today ? scheduleLines(today, clock).filter(Boolean).map((l) => `<span>${esc(l)}</span>`).join('') : ''
  const balance = today?.balanceSeconds ?? r.balanceSeconds
  const take = today && can(today, 'adjust') ? `<div class="pp-panel__actions pp-take">${button({ label: 'Take minutes back', variant: 'quiet', size: 'S', flush: true, attrs: { 'data-take': '', 'aria-label': `Take minutes back from ${r.nickname}` } })}</div>` : ''
  return (
    backLink('Family', '#family') +
    `<header class="pp-childhead">${monogram(r.nickname, r.avatar, 56)}<div><h1 class="page-header__title" tabindex="-1">${esc(r.nickname)}</h1>` +
    `<p class="pp-childhead__sub">Grades ${esc(BAND_NAMES[r.rules.difficulty])}${status ? ` · ${esc(status.text)}` : ''}</p></div></header>` +
    `<div class="pp-childcard"><div class="pp-panel__body"><div class="pp-panel__jar"><div class="pp-panel__jarfig">${jar({ balance: balance / 60, cap: r.rules.dailyMaxMinutes, size: 'compact' })}</div>` +
    `<div class="pp-panel__amount"><span class="pp-panel__minutes">${esc(jarText(balance))}</span><span class="pp-panel__caption">in the jar</span></div>` +
    `<div class="pp-panel__sched">${lines}</div></div></div>` +
    (today ? `<div class="pp-panel__actions">${quickActions(today)}</div>` : '') +
    take +
    `</div>`
  )
}

export const mountChildOverview: ChildMount = (host, session, record, scope) => {
  let showAll = false
  let insights: ChildInsights | null = null
  let weekRes: Awaited<ReturnType<typeof api.week>> | null = null
  let deviceLine = '…'
  let classLine = '…'

  const access = () => session.store.child(record.id)
  const draw = () => {
    const today = access()
    const details = !today || can(today, 'insights')
    const settings = !today || can(today, 'edit') ? settingsRows(session, record, deviceLine, classLine, can(today, 'owner')) : limitedRows(record, today, deviceLine)
    host.innerHTML =
      `<div data-head>${head(record, today, session)}</div>` +
      (details ? weekBlock(weekRes, record.id) + subjectRows(insights, record) + skillRows(insights, record.nickname, showAll) : today ? noInsights(today) : '') +
      settings
  }

  const load = async () => {
    const clock = session.clock()
    const monday = mondayOf(localDay(clock.now, clock.tz))
    const today = access()
    const details = !today || can(today, 'insights')
    const none = Promise.resolve(null)
    const [ins, wk, devs, cls] = await Promise.all([
      details ? api.insights(record.id) : none,
      details ? api.week(record.id, monday) : none,
      api.listDevices(record.id),
      can(today, 'owner') ? api.childClasses(record.id) : none,
    ])
    if (scope.dead) return
    insights = ins?.ok ? ins.data : null
    weekRes = wk
    deviceLine = devs.ok
      ? devs.data.length === 0
        ? 'No device linked'
        : devs.data.map((d) => `${d.label}${d.lastSeen ? ` · active ${agoText(d.lastSeen, clock.now, clock.tz)}` : ''}`).join(', ')
      : 'Couldn’t load devices'
    classLine = !cls ? '' : cls.ok ? (cls.data.length ? cls.data.map((c) => c.name).join(', ') : 'Not in a class') : 'Couldn’t load classes'
    draw()
  }

  draw()
  void load()
  scope.add(
    session.store.on((e) => {
      if (e.type !== 'today') return
      const headHost = host.querySelector<HTMLElement>('[data-head]')
      const focusInHead = headHost?.contains(document.activeElement)
      if (headHost && !focusInHead) headHost.innerHTML = head(record, session.store.child(record.id), session)
    }),
  )
  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    if (handleQuickAction(e, session)) return
    const today = access()
    if (t.closest('[data-take]') && today) {
      openTakeBack(session, today)
      return
    }
    if (t.closest('[data-all-skills]')) {
      showAll = true
      draw()
      host.querySelector<HTMLElement>('[data-skills] .list-row')?.focus()
    }
    if (t.closest('[data-join]')) void joinClassSheet(record).then((joined) => joined && void load())
    if (t.closest('[data-remove]'))
      void removeChildSheet(record).then((removed) => {
        if (!removed) return
        void session.store.refresh()
        session.go('#family')
      })
  })
}
