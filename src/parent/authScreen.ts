import { icon } from '../shared/art'
import { friendlyError, supabase } from '../shared/backend'
import { esc, find, html, toast } from '../shared/dom'
import { field, onSubmit, str } from './ui'

type Mode = 'in' | 'up'

const redirectTo = (): string => `${window.location.origin}${window.location.pathname}`

function formMarkup(mode: Mode): string {
  const signUp = mode === 'up'
  return `<form class="stack" id="auth-form" autocomplete="on" novalidate>
    ${signUp ? field('Your name', '<input name="name" type="text" maxlength="40" autocomplete="name" placeholder="Ms. Rivera">') : ''}
    ${field('Email', '<input name="email" type="email" required autocomplete="email" placeholder="you@example.com">')}
    ${field('Password', `<input name="password" type="password" minlength="8" required autocomplete="${signUp ? 'new-password' : 'current-password'}">`, signUp ? 'At least 8 characters.' : '')}
    <button class="btn btn--primary btn--block" type="submit">${signUp ? 'Create account' : 'Sign in'}</button>
  </form>
  <div class="divider">or</div>
  <button class="btn btn--outline btn--block" type="button" data-magic>Email me a magic link</button>`
}

function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

async function submitPassword(mode: Mode, data: FormData): Promise<void> {
  const db = supabase()
  if (!db) return
  const email = str(data, 'email').trim()
  const password = str(data, 'password')
  if (!validEmail(email)) return void toast('Enter a valid email address.', 'warn')
  if (password.length < 8) return void toast('Use a password with at least 8 characters.', 'warn')
  try {
    if (mode === 'in') {
      const { error } = await db.auth.signInWithPassword({ email, password })
      if (error) toast(friendlyError(error.message), 'warn')
      return
    }
    const name = str(data, 'name').trim().slice(0, 40)
    const { data: out, error } = await db.auth.signUp({
      email, password, options: { emailRedirectTo: redirectTo(), data: name ? { display_name: name } : {} },
    })
    if (error) return void toast(friendlyError(error.message), 'warn')
    if (!out.session) toast('Check your email to confirm your account, then sign in.', 'good')
  } catch (err) {
    toast(friendlyError(err), 'warn')
  }
}

async function sendMagicLink(form: HTMLFormElement): Promise<void> {
  const db = supabase()
  const email = str(new FormData(form), 'email').trim()
  if (!db || !validEmail(email)) return void toast('Type your email above first.', 'warn')
  try {
    const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } })
    toast(error ? friendlyError(error.message) : 'Magic link sent. Check your email.', error ? 'warn' : 'good')
  } catch (err) {
    toast(friendlyError(err), 'warn')
  }
}

export function renderAuth(root: HTMLElement, notice = ''): void {
  let mode: Mode = 'in'
  const wrap = html(`<div class="auth-wrap"><div class="auth-card">
    <div class="auth-head"><span class="brand-mark brand-mark--lg">${icon('check', 28)}</span>
      <h1>Sign in to Kid Quest</h1>
      <p class="muted">Guide play time and share lessons with your students.</p></div>
    ${notice ? `<div class="card card--orange small">${esc(notice)}</div>` : ''}
    <div class="card stack">
      <div class="seg" role="tablist"><button type="button" data-mode="in" class="is-on">Sign in</button><button type="button" data-mode="up">Sign up</button></div>
      <div class="stack" id="auth-body"></div>
    </div></div></div>`)
  const body = find(wrap, '#auth-body')
  const draw = () => {
    body.innerHTML = formMarkup(mode)
    const form = find<HTMLFormElement>(body, '#auth-form')
    onSubmit(form, async (data) => submitPassword(mode, data))
    find(body, '[data-magic]').addEventListener('click', () => void sendMagicLink(form))
    wrap.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === mode))
  }
  wrap.querySelector('.seg')?.addEventListener('click', (e) => {
    const next = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]')?.dataset.mode
    if (next === 'in' || next === 'up') {
      mode = next
      draw()
    }
  })
  draw()
  root.replaceChildren(wrap)
}
