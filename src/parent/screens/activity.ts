/**
 * Activity log (P7, DESIGN 14.8): one family-local day, newest first, nothing summarised away.
 * Child switcher (All + each child), day stepper (no future, 120 days back), expandable sets.
 */
import { esc } from '../../shared/dom'
import { ChevronLeft, ChevronRight, List } from '../../shared/icons'
import { bindRadioGroup, chipChoices, emptyState, iconButton, segmented } from '../../shared/ui'
import type { Mount } from '../app/session'
import * as api from '../data/api'
import { can } from '../lib/access'
import { daySummary } from '../lib/activityText'
import { addDays, dayHeading, localDay, weekdayName } from '../lib/format'
import type { ActivityItem, ChildToday } from '../lib/model'
import { routeHash } from '../lib/route'
import { activityList, toggleActivity } from './parts/activityRows'
import { header, mountSkeleton, offlineBanner, showError, whenFamily } from './common'

const KEEP_DAYS = 120

export function childSwitcher(children: readonly ChildToday[], value: string, withAll: boolean, label: string): string {
  const options = [...(withAll ? [{ value: 'all', label: 'All' }] : []), ...children.map((c) => ({ value: c.id, label: c.nickname }))]
  if (options.length <= 1) return ''
  const control = options.length <= 4 ? segmented({ label, value, options }) : chipChoices({ label, value, options, className: 'pp-chip-scroll' })
  return `<div class="pp-switcher">${control}</div>`
}

function summaryLines(items: readonly ActivityItem[], children: readonly ChildToday[], all: boolean): string {
  if (!all || children.length < 2) return `<p class="t-small ink-2 pp-summary">${esc(daySummary(items))}</p>`
  return `<div class="pp-summary">${children
    .map((c) => `<p class="t-small ink-2">${esc(c.nickname)}: ${esc(daySummary(items.filter((i) => i.childId === c.id)))}</p>`)
    .join('')}</div>`
}

const drawActivity: Mount = (host, session, route, scope) => {
  if (route.name !== 'activity') return
  const clock = session.clock()
  const today = localDay(clock.now, clock.tz)
  const oldest = addDays(today, -(KEEP_DAYS - 1))
  const day = route.day && route.day <= today && route.day >= oldest ? route.day : today
  const children = session.store.today ?? []
  const childId = route.child && children.some((c) => c.id === route.child) ? route.child : null
  const isToday = day === today

  host.innerHTML =
    header('Activity') +
    `<div data-banner>${offlineBanner(session)}</div>` +
    childSwitcher(children, childId ?? 'all', true, 'Whose activity') +
    `<div class="pp-dayrow">` +
    iconButton({ icon: ChevronLeft, label: 'Previous day', disabled: day <= oldest, attrs: { 'data-step': '-1' } }) +
    `<h2 class="t-h3 pp-dayrow__title tnum">${esc(dayHeading(day, today))}</h2>` +
    iconButton({ icon: ChevronRight, label: 'Next day', disabled: isToday, attrs: { 'data-step': '1' } }) +
    `</div><div data-body></div>`

  const body = host.querySelector<HTMLElement>('[data-body]') as HTMLElement
  const go = (child: string | null, d: string) => session.go(routeHash({ name: 'activity', child, day: d === today ? null : d }))

  const emptyText = (): { title: string; line?: string } => {
    const title = `Nothing happened on ${isToday ? 'today' : weekdayName(day)}.`.replace('on today', 'today')
    if (!isToday) return { title }
    const name = childId ? (session.store.child(childId)?.nickname ?? 'your child') : children.length === 1 ? children[0]?.nickname : null
    return { title, line: name ? `Activity shows up here as soon as ${name} practices or plays.` : 'Activity shows up here as soon as your children practice or play.' }
  }

  const load = async (quiet: boolean) => {
    if (!quiet) mountSkeleton(body, 'rows', scope)
    const r = await api.activity(childId, day)
    if (scope.dead) return
    if (!r.ok) {
      const offline = r.code === 'network' && !session.store.online
      showError(body, offline ? 'Not available offline. Connect to see this day.' : 'Couldn’t load this day. Try again.', () => void load(false))
      return
    }
    if (r.data.length === 0) {
      const e = emptyText()
      body.innerHTML = emptyState({ icon: List, title: e.title, line: e.line })
      return
    }
    const ctx = { tz: clock.tz, h24: clock.h24, meId: session.userId }
    const open = new Set([...body.querySelectorAll<HTMLElement>('.pp-act__row[aria-expanded="true"]')].map((b) => b.getAttribute('aria-controls')))
    body.innerHTML = summaryLines(r.data, children, childId === null) + activityList(r.data, ctx, {
        withName: childId === null && children.length > 1,
        details: (id) => can(session.store.child(id), 'insights'),
      })
    for (const id of open) body.querySelector<HTMLElement>(`[aria-controls="${id}"]`)?.click()
  }

  const group = host.querySelector<HTMLElement>('.pp-switcher [role="radiogroup"]')
  if (group) scope.add(bindRadioGroup(group, (v) => go(v === 'all' ? null : v, day)))
  scope.listen(host, 'click', (e) => {
    if (toggleActivity(e)) return
    const step = (e.target as HTMLElement).closest<HTMLElement>('[data-step]')
    if (step && step.getAttribute('aria-disabled') !== 'true') go(childId, addDays(day, Number(step.dataset.step)))
  })
  scope.add(
    session.store.on((e) => {
      if (e.type === 'topics' && e.topics.has('activity') && isToday) void load(true)
      if (e.type === 'connection') {
        const b = host.querySelector<HTMLElement>('[data-banner]')
        if (b) b.innerHTML = offlineBanner(session)
      }
    }),
  )
  void load(false)
}

export const mountActivity: Mount = (host, session, route, scope) => {
  whenFamily(host, session, scope, () => {
    drawActivity(host, session, route, scope)
  })
}
