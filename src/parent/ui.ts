/** Small DOM helpers shared by every Grown-ups screen. All dynamic text must go through esc(). */
import { icon } from '../shared/art'
import { esc, html, toast } from '../shared/dom'
import type { Result } from '../shared/backend'
import type { Profile } from './types'

export type Cleanup = () => void

export interface Ctx {
  readonly userId: string
  readonly email: string
  readonly profile: { displayName: string }
  readonly go: (hash: string) => void
  readonly signOut: () => void
}

export type Mount = (host: HTMLElement, ctx: Ctx, id: string) => Cleanup | void

export function openSheet(inner: string, onClose?: () => void): { el: HTMLElement; close: () => void } {
  const overlay = html(`<div class="overlay"><div class="sheet" role="dialog" aria-modal="true">
    <button type="button" class="icon-btn close" data-close aria-label="Close">${icon('close', 18)}</button>${inner}</div></div>`)
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
  }
  function close(): void {
    document.removeEventListener('keydown', onKey)
    if (!overlay.isConnected) return
    overlay.remove()
    onClose?.()
  }
  overlay.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    if (target === overlay || target.closest('[data-close]')) close()
  })
  document.addEventListener('keydown', onKey)
  document.body.append(overlay)
  return { el: overlay, close }
}

export function confirmDialog(message: string, confirmLabel = 'Delete'): Promise<boolean> {
  return new Promise((resolve) => {
    const { el, close } = openSheet(
      `<h2>Are you sure?</h2><p class="muted" style="margin:8px 0 18px">${esc(message)}</p>
       <div class="row"><button type="button" class="btn btn--danger" data-yes>${esc(confirmLabel)}</button>
       <button type="button" class="btn btn--soft" data-close>Cancel</button></div>`,
      () => resolve(false),
    )
    el.querySelector('[data-yes]')?.addEventListener('click', () => {
      resolve(true)
      close()
    })
  })
}

/** Delegated clicks on [data-action="name"]. Handlers may be async. */
export function onAction(root: HTMLElement, handlers: Record<string, (el: HTMLElement) => unknown>): void {
  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')
    if (!el || !root.contains(el)) return
    const handler = handlers[el.dataset.action ?? '']
    if (handler) void handler(el)
  })
}

export function onSubmit(form: HTMLFormElement, run: (data: FormData, button: HTMLButtonElement | null) => Promise<void>): void {
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')
    void withBusy(button, () => run(new FormData(form), button))
  })
}

export async function withBusy<T>(button: HTMLButtonElement | null, run: () => Promise<T>): Promise<T> {
  if (button) button.disabled = true
  try {
    return await run()
  } finally {
    if (button) button.disabled = false
  }
}

/** Shows the friendly error as a toast; true means the call failed. */
export function failed<T>(result: Result<T>): result is Extract<Result<T>, { ok: false }> {
  if (result.ok) return false
  toast(result.error, 'warn')
  return true
}

export function pageHeader(title: string, opts: { back?: string; action?: string } = {}): string {
  const back = opts.back
    ? `<a class="icon-btn" href="${esc(opts.back)}" aria-label="Back">${icon('back', 20)}</a>`
    : ''
  return `<div class="topbar">${back}<h1>${esc(title)}</h1>${opts.action ?? ''}</div>`
}

export function emptyNote(message: string): string {
  return `<p class="muted empty-note">${esc(message)}</p>`
}

export function field(label: string, control: string, hint = ''): string {
  return `<label class="field">${esc(label)}${control}${hint ? `<small>${esc(hint)}</small>` : ''}</label>`
}

export const num = (form: FormData, key: string): number => Number(form.get(key))
export const str = (form: FormData, key: string): string => String(form.get(key) ?? '')

export function profileName(profile: Profile | null, email: string): string {
  return profile?.display_name?.trim() || email.split('@')[0] || 'Grown-up'
}
