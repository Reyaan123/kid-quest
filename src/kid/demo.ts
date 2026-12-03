/** Demo mode as seen by the child app (PRODUCT 9). backend.ts owns it; this reads demoInfo(). */
import { demoInfo, type DemoChild } from '../shared/backend'
import { demoStrip } from '../shared/ui'

export interface KidDemo {
  /** The sample child this browser's kid session is linked to, if any. */
  readonly childId: string | null
  readonly children: readonly DemoChild[]
  readonly tip: string
  /** Sign the kid session in as that child's sample device. */
  useChild(childId: string): Promise<boolean>
  exit(): void
}

/** Null outside demo mode. */
export function kidDemo(): KidDemo | null {
  const info = demoInfo()
  if (!info) return null
  return { childId: info.childId, children: info.children, tip: info.tip, useChild: info.useChild, exit: info.exit }
}

/** "Demo · Maya's device · Exit" (DESIGN 3.5); "Demo · Maya" under 480 px so it never truncates. Never dismissible. */
export function kidDemoStrip(childName: string, short = false): string {
  const who = childName ? (short ? childName : `${childName}’s device`) : short ? 'Sample' : 'Sample family'
  return demoStrip({ text: `Demo · ${who}`, actions: [{ label: 'Exit demo', attrs: { 'data-demo-exit': '' } }] })
}

/** Wire the strip's Exit button anywhere under `root`. exit() reloads or leaves the page itself. */
export function bindDemoExit(root: HTMLElement, demo: KidDemo | null): () => void {
  if (!demo) return () => undefined
  const onClick = (e: Event) => {
    if ((e.target as HTMLElement).closest('[data-demo-exit]')) demo.exit()
  }
  root.addEventListener('click', onClick)
  return () => root.removeEventListener('click', onClick)
}
