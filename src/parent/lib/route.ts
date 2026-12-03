/** Hash routes of the parent app (PRODUCT 6.1). Unknown hashes fall back to Today. Pure. */
import { isYmd } from './format'

export type Route =
  | { readonly name: 'today' }
  | { readonly name: 'requests' }
  | { readonly name: 'onboarding'; readonly step: OnboardingStep }
  | { readonly name: 'activity'; readonly child: string | null; readonly day: string | null }
  | { readonly name: 'week'; readonly child: string | null; readonly week: string | null }
  | { readonly name: 'child'; readonly id: string; readonly page: ChildPage }
  | { readonly name: 'family' }
  | { readonly name: 'settings'; readonly page: SettingsPage }
  | { readonly name: 'classes' }
  | { readonly name: 'class'; readonly id: string; readonly add: boolean }
  | { readonly name: 'auth'; readonly mode: 'signin' | 'signup' }
  /** Accept a second grown-up invite (API.md 14.7); the code comes from a shared link. */
  | { readonly name: 'join'; readonly code: string | null }

export type OnboardingStep = 1 | 2 | 3 | 4 | 5
export const ONBOARDING_STEPS = 5

export type SettingsPage = 'main' | 'privacy' | 'help'

export type ChildPage = 'overview' | 'rules' | 'words' | 'videos' | 'devices'
export type TabId = 'today' | 'activity' | 'week' | 'family' | 'classes' | 'settings'

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/
/** Invite and pairing codes: 8 letters and digits (the server uses A-H J-N P-Z 2-9). */
export const INVITE_RE = /^[A-Z0-9]{8}$/

/** "k7mp-2qxr" -> "K7MP2QXR", or null when it can't be a code. */
export function cleanCode(raw: string | undefined | null): string | null {
  const c = (raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return INVITE_RE.test(c) ? c : null
}
const CHILD_PAGES: readonly ChildPage[] = ['rules', 'words', 'videos', 'devices']

const id = (s: string | undefined): string | null => (s && ID_RE.test(s) ? s : null)
const ymd = (s: string | undefined): string | null => (s && isYmd(s) ? s : null)

export function parseRoute(hash: string): Route {
  const [a = '', b, c] = hash.replace(/^#\/?/, '').split('/')
  switch (a) {
    case 'signin':
    case 'signup':
      return { name: 'auth', mode: a }
    case 'requests':
      return { name: 'requests' }
    case 'join':
      return { name: 'join', code: cleanCode(b) }
    case 'onboarding': {
      const step = Number(b)
      return { name: 'onboarding', step: (Number.isInteger(step) && step >= 1 && step <= ONBOARDING_STEPS ? step : 1) as OnboardingStep }
    }
    case 'activity':
      return { name: 'activity', child: b === 'all' ? null : id(b), day: ymd(c) }
    case 'week':
      return { name: 'week', child: id(b), week: ymd(c) }
    case 'child': {
      const childId = id(b)
      if (!childId) return { name: 'family' }
      const page = CHILD_PAGES.includes(c as ChildPage) ? (c as ChildPage) : 'overview'
      return { name: 'child', id: childId, page }
    }
    case 'family':
      return { name: 'family' }
    case 'settings':
      return { name: 'settings', page: b === 'privacy' || b === 'help' ? b : 'main' }
    case 'classes': {
      const classId = id(b)
      return classId ? { name: 'class', id: classId, add: c === 'add' } : { name: 'classes' }
    }
    default:
      return { name: 'today' }
  }
}

export function routeHash(r: Route): string {
  switch (r.name) {
    case 'today':
    case 'requests':
    case 'family':
    case 'classes':
      return `#${r.name}`
    case 'auth':
      return `#${r.mode}`
    case 'join':
      return r.code ? `#join/${r.code}` : '#join'
    case 'onboarding':
      return `#onboarding/${r.step}`
    case 'activity':
      return `#activity/${r.child ?? 'all'}${r.day ? `/${r.day}` : ''}`
    case 'week':
      return r.child ? `#week/${r.child}${r.week ? `/${r.week}` : ''}` : '#week'
    case 'child':
      return `#child/${r.id}${r.page === 'overview' ? '' : `/${r.page}`}`
    case 'settings':
      return r.page === 'main' ? '#settings' : `#settings/${r.page}`
    case 'class':
      return `#classes/${r.id}${r.add ? '/add' : ''}`
  }
}

/** Which tab is highlighted for a route. */
export function tabFor(r: Route): TabId {
  switch (r.name) {
    case 'activity':
      return 'activity'
    case 'week':
      return 'week'
    case 'child':
    case 'family':
    case 'join':
      return 'family'
    case 'settings':
      return 'settings'
    case 'classes':
    case 'class':
      return 'classes'
    default:
      return 'today'
  }
}
