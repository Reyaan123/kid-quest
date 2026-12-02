/** Hash routing: "#family/child/<id>", "#lessons/edit/<id>"... Unknown hashes fall back to Family. */
export const TABS = ['family', 'classes', 'lessons', 'account'] as const
export type Tab = (typeof TABS)[number]

export interface Route {
  readonly tab: Tab
  readonly page: string
  readonly id: string
}

const PAGES: Record<Tab, readonly string[]> = {
  family: ['child'],
  classes: ['class'],
  lessons: ['materials', 'new', 'edit'],
  account: [],
}
const NEEDS_ID = ['child', 'class', 'edit']
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/

export function parseRoute(hash: string): Route {
  const [first = '', second = '', third = ''] = hash.replace(/^#\/?/, '').split('/')
  const tab = (TABS as readonly string[]).includes(first) ? (first as Tab) : 'family'
  if (tab !== first) return { tab, page: '', id: '' }
  const page = PAGES[tab].includes(second) ? second : ''
  const id = page && ID_RE.test(third) ? third : ''
  if (NEEDS_ID.includes(page) && !id) return { tab, page: '', id: '' }
  return { tab, page, id }
}

export function routeHash(route: Partial<Route> & { tab: Tab }): string {
  return `#${[route.tab, route.page, route.id].filter(Boolean).join('/')}`
}
