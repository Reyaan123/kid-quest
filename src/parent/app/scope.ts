/** Lifetime of one screen: every listener, timer and subscription it opens is closed on route change. */
export interface Scope {
  add(cleanup: () => void): void
  interval(fn: () => void, ms: number): void
  timeout(fn: () => void, ms: number): void
  listen<K extends keyof HTMLElementEventMap>(target: EventTarget, type: K | string, fn: (e: Event) => void, opts?: AddEventListenerOptions): void
  /** True once destroyed: async work checks this before touching the DOM. */
  readonly dead: boolean
  destroy(): void
}

export function createScope(): Scope {
  const cleanups: Array<() => void> = []
  let dead = false
  const scope: Scope = {
    add(cleanup) {
      if (dead) cleanup()
      else cleanups.push(cleanup)
    },
    interval(fn, ms) {
      const id = window.setInterval(fn, ms)
      scope.add(() => window.clearInterval(id))
    },
    timeout(fn, ms) {
      const id = window.setTimeout(fn, ms)
      scope.add(() => window.clearTimeout(id))
    },
    listen(target, type, fn, opts) {
      target.addEventListener(type, fn, opts)
      scope.add(() => target.removeEventListener(type, fn, opts))
    },
    get dead() {
      return dead
    },
    destroy() {
      if (dead) return
      dead = true
      while (cleanups.length) {
        try {
          cleanups.pop()?.()
        } catch {
          /* a failing cleanup must not stop the others */
        }
      }
    },
  }
  return scope
}
