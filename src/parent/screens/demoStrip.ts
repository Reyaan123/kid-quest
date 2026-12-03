/**
 * Demo strip (PRODUCT 9, DESIGN 3.5): fixed, never dismissible, on every screen while the demo
 * runs. Reads demoInfo() from src/shared/backend.ts when the demo track provides it.
 */
import * as backend from '../../shared/backend'
import { demoStrip } from '../../shared/ui'

const DEMO_ON_KEY = 'minutejar.demo.on'
const DEMO_DOC_KEY = 'minutejar.demo.v1'

interface DemoInfo {
  readonly demo?: boolean
  readonly active?: boolean
  readonly on?: boolean
  readonly forced?: boolean
  readonly canExit?: boolean
  readonly text?: string
  reset?: () => void
  exit?: () => void
}

function info(): DemoInfo | null {
  const fn = (backend as { demoInfo?: () => unknown }).demoInfo
  if (typeof fn !== 'function') return null
  const value = fn() as DemoInfo | boolean | null | undefined
  if (value === true) return { demo: true }
  if (!value || typeof value !== 'object') return null
  const on = value.demo ?? value.active ?? value.on ?? true
  return on ? value : null
}

function fallbackExit(): void {
  try {
    localStorage.removeItem(DEMO_ON_KEY)
  } catch {
    /* storage blocked: reload anyway */
  }
  const url = new URL(location.href)
  url.searchParams.delete('demo')
  location.replace(url.toString())
}

function fallbackReset(): void {
  try {
    localStorage.removeItem(DEMO_DOC_KEY)
  } catch {
    /* storage blocked */
  }
  location.reload()
}

/** Adds the strip above everything (and the has-demo class that offsets the sidebar). */
export function renderDemoStrip(): void {
  const demo = info()
  document.querySelector('.pp-demo')?.remove()
  document.documentElement.classList.toggle('has-demo', Boolean(demo))
  if (!demo) return
  const host = document.createElement('div')
  host.className = 'pp-demo'
  host.innerHTML = demoStrip({
    text: 'Demo · sample family',
    actions: [
      { label: 'Reset', attrs: { 'data-demo': 'reset' } },
      { label: 'Exit demo', attrs: { 'data-demo': 'exit', 'aria-label': 'Exit the demo and set up your own family' } },
    ],
  })
  host.addEventListener('click', (e) => {
    const action = (e.target as HTMLElement).closest<HTMLElement>('[data-demo]')?.dataset.demo
    if (action === 'reset') (demo.reset ?? fallbackReset)()
    if (action === 'exit') {
      // With a real backend, leaving the demo lands on "Create your account" for an empty family.
      if (demo.canExit) history.replaceState(null, '', '#signup')
      ;(demo.exit ?? fallbackExit)()
    }
  })
  document.body.prepend(host)
}
