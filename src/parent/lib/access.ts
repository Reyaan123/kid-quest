/**
 * What the signed-in grown-up may do for a child (API.md 14.7) and which server features exist
 * (API.md 14.1). Screens ask here instead of comparing role strings themselves. Pure.
 */
import type { ChildToday, FamilyRole } from './model'

export type Capability =
  /** Answer requests, give minutes, pause and resume: every role. */
  | 'answer'
  /** Take minutes back (adjust_jar, also Undo after Give). */
  | 'adjust'
  /** Rules, schedule, word list, videos. */
  | 'edit'
  /** Link, unlink and rename devices. */
  | 'devices'
  /** Practice details: weekly summary, skills, subjects over time. */
  | 'insights'
  /** Remove the child, join a class for them. */
  | 'owner'

type Who = Pick<ChildToday, 'role' | 'features'>

const FULL: ReadonlySet<Capability> = new Set(['answer', 'adjust', 'edit', 'devices', 'insights'])

export function hasFeature(child: Pick<ChildToday, 'features'> | undefined, feature: string): boolean {
  return child?.features.includes(feature) ?? false
}

/** Role check; a capability that needs a server feature also needs that feature. Unknown child = owner rights. */
export function can(child: Who | undefined, cap: Capability): boolean {
  const role: FamilyRole = child?.role ?? 'owner'
  if (cap === 'adjust' && !hasFeature(child, 'jar_adjust')) return false
  if (role === 'owner') return true
  if (role === 'full') return FULL.has(cap)
  return cap === 'answer'
}

/** True when every child on Today belongs to another grown-up (this account owns none). */
export function onlyMember(children: readonly Pick<ChildToday, 'role'>[]): boolean {
  return children.length > 0 && children.every((c) => c.role !== 'owner')
}

/** True when this account owns at least one child, or has none yet (a new family). */
export function ownsFamily(children: readonly Pick<ChildToday, 'role'>[]): boolean {
  return children.length === 0 || children.some((c) => c.role === 'owner')
}

export const ROLE_NAMES: Record<'full' | 'requests', string> = {
  full: 'Full access',
  requests: 'Requests only',
}

/** One line under a role choice or a member row (servers without `requests_limits`). */
export const ROLE_LINES: Record<'full' | 'requests', string> = {
  full: 'Can answer requests, give and take back minutes, and change rules, words, videos and devices.',
  requests: 'Can answer requests, give any amount of minutes, and pause play or lift your pauses. Can’t change rules or see practice details.',
}

/**
 * What a role really allows on this server (critique M9): with `requests_limits` a helper's gifts
 * are capped at 30 minutes a day per child and they can't lift a pause someone else set.
 */
export function roleLine(role: 'full' | 'requests', features: readonly string[]): string {
  if (role === 'requests' && features.includes('requests_limits')) {
    return 'Can answer requests, give up to 30 min a day to each child, and pause play. Can’t lift your pauses, change rules or see practice details.'
  }
  return ROLE_LINES[role]
}

/** Why a control is missing, for a grown-up who isn't allowed to use it. */
export function notAllowedLine(child: Pick<ChildToday, 'role' | 'nickname'>, what: 'edit' | 'insights' | 'owner'): string {
  if (child.role === 'owner') return ''
  if (what === 'owner') return `Only the grown-up who added ${child.nickname} can remove them or join a class.`
  if (what === 'insights') return `You can answer ${child.nickname}’s requests. Practice details are shared with full-access grown-ups only.`
  return `You can answer ${child.nickname}’s requests, give minutes and pause play. Rules, words, videos and devices are changed by a grown-up with full access.`
}
