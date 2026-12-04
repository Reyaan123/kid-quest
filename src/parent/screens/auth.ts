/**
 * Sign in / create account (PRODUCT P1, DESIGN 14.2). Email + password, or a sign-in link.
 * Paste and password managers are allowed (autocomplete set); the password has a show/hide toggle.
 */
import { isDemo, supabase } from '../../shared/backend'
import { esc } from '../../shared/dom'
import { Check, Eye, EyeOff, Info, TriangleAlert, icon } from '../../shared/icons'
import { banner, button, iconButton, setBusy, textField, wordmark } from '../../shared/ui'
import { captureInviteHash, pendingInvite } from '../app/invite'

type Mode = 'signin' | 'signup' | 'link'

const KID_AUTH_KEY = 'kidquest.auth.kid'
const KID_DEVICE_KEY = 'kidquest.kid.device.v1'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MIN_PASSWORD = 8

const TITLES: Record<Mode, string> = {
  signin: 'Sign in',
  signup: 'Create your account',
  link: 'Get a sign-in link',
}

function looksLikeKidDevice(): boolean {
  try {
    return localStorage.getItem(KID_AUTH_KEY) !== null || localStorage.getItem(KID_DEVICE_KEY) !== null
  } catch {
    return false
  }
}

const note = (text: string): string => `<p class="pp-auth__note" role="note">${icon(Info, { size: 16 })}<span>${esc(text)}</span></p>`
const KID_WARNING = note('This browser is linked as a child’s device. Use a different browser or device for the parent app.')
// Critique L20: one note per form, so neither contradicts the other.
const DEMO_SIGNIN_NOTE = note('This is the demo. Any email and password opens the sample family. Nothing leaves this browser.')
const DEMO_SIGNUP_NOTE = note('This is the demo. Creating an account starts an empty family in this browser only. To see the sample family, sign in instead.')
const LOST_KEY = 'mj.parent.signedOut'

const DELETED_KEY = 'mj.parent.deleted'

/** Settings keeps the deletion receipt here just before signing out (critique M14). */
export function rememberDeleted(lines: readonly string[]): void {
  try {
    sessionStorage.setItem(DELETED_KEY, JSON.stringify(lines))
  } catch {
    /* without storage the person lands on sign in: still nothing of the family is shown */
  }
}

function readDeleted(): string[] | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(DELETED_KEY) ?? 'null') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null
  } catch {
    return null
  }
}

/** "Everything is deleted": signed out already, so changing the hash can't bring the family back. */
function deletedReceipt(lines: readonly string[]): string {
  return (
    `<main class="pp-auth page" id="main"><div class="pp-done"><span class="pp-done__mark">${icon(Check, { size: 32 })}</span><h1 tabindex="-1">Everything is deleted</h1>` +
    `<p>Nothing about your family is left on the server.</p>` +
    `<ul class="list" role="list">${lines.map((l) => `<li><div class="list-row"><span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(l)}</span></span></span></div></li>`).join('')}</ul>` +
    button({ label: 'Done', variant: 'primary', size: 'L', block: true, attrs: { 'data-deleted-done': '' } }) +
    `</div></main>`
  )
}

/** Shown once after the app had to sign you out (an expired or revoked session). */
function lostNote(): string {
  try {
    const why = sessionStorage.getItem(LOST_KEY)
    sessionStorage.removeItem(LOST_KEY)
    return why ? note(why) : ''
  } catch {
    return ''
  }
}

const modeFromHash = (): Mode => (location.hash === '#signup' || location.hash.startsWith('#join') ? 'signup' : 'signin')
const INVITE_NOTE = note('You’re invited to help with a family on Minute Jar. Create an account or sign in, and you’ll join them next.')

function form(mode: Mode, offline: boolean, invited: boolean): string {
  // Critique M15: an invited grandparent or sitter is named by what the children call them.
  const nameHelp = invited ? 'What the children call you, like Grandma or Nana.' : 'What your kids will see, like Alex or Mom.'
  const name = mode === 'signup' ? textField({ label: 'Your name', name: 'name', autocomplete: 'nickname', maxlength: 40, help: nameHelp }) : ''
  const email = textField({ label: 'Email', name: 'email', type: 'email', autocomplete: 'email', inputmode: 'email', required: true })
  const password =
    mode === 'link'
      ? ''
      : textField({
          label: 'Password',
          name: 'password',
          type: 'password',
          autocomplete: mode === 'signup' ? 'new-password' : 'current-password',
          required: true,
          help: mode === 'signup' ? `At least ${MIN_PASSWORD} characters.` : undefined,
          trailing: iconButton({ icon: Eye, label: 'Show password', attrs: { 'data-reveal': '', 'aria-pressed': 'false' } }),
        })
  const submit = mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Email me a sign-in link'
  const alt =
    mode === 'link'
      ? button({ label: 'Use my password instead', variant: 'quiet', href: '#signin', flush: true })
      : mode === 'signin'
        ? button({ label: 'Email me a sign-in link instead', variant: 'quiet', attrs: { 'data-mode': 'link' }, flush: true })
        : ''
  const switchLine =
    mode === 'signup'
      ? `<p class="pp-auth__switch">Have an account? <a href="#signin">Sign in</a></p>`
      : `<p class="pp-auth__switch">New here? <a href="#signup">Create an account</a></p>`
  const offlineLine = offline ? banner({ kind: 'offline', text: 'You’re offline. Connect to sign in.' }) : ''
  return (
    `<form class="pp-auth__form stack" novalidate>${offlineLine}${name}${email}${password}` +
    `<p class="pp-auth__error" role="alert" hidden></p>` +
    button({ label: submit, variant: 'primary', size: 'L', block: true, type: 'submit', disabled: offline }) +
    `${alt}</form>${switchLine}` +
    // Critique H6: the privacy notice is one tap away before an account exists.
    (mode === 'signup'
      ? `<p class="pp-auth__legal">By creating an account you agree to how Minute Jar keeps your family’s data. <a href="../#privacy">Read the privacy notice</a></p>`
      : `<p class="pp-auth__legal"><a href="../#privacy">Privacy</a></p>`)
  )
}

function friendlyAuthError(message: string, mode: Mode): string {
  if (/invalid login credentials/i.test(message)) return 'That email and password don’t match. Try again or use a sign-in link.'
  if (/already registered|already exists/i.test(message)) return 'There’s already an account with that email. Sign in instead.'
  if (/email not confirmed/i.test(message)) return 'Confirm your email first. Check your inbox for the link we sent.'
  if (/device_accounts_cannot_upgrade/i.test(message)) return 'This browser is linked as a child’s device. Use a different browser or device for the parent app.'
  if (/rate limit|too many/i.test(message)) return 'Too many tries. Wait a few minutes and try again.'
  if (/fetch|network|load failed/i.test(message)) return 'Couldn’t reach the server. Check your connection and try again.'
  if (/password/i.test(message) && mode === 'signup') return `Choose a longer password, at least ${MIN_PASSWORD} characters.`
  return 'That didn’t work. Check your details and try again.'
}

function showFieldError(input: HTMLInputElement, message: string): void {
  const field = input.closest('.field')
  const id = `${input.id}-error`
  field?.querySelector('.field__error')?.remove()
  input.setAttribute('aria-invalid', 'true')
  const note = `<p class="field__error" id="${esc(id)}">${icon(TriangleAlert, { size: 16 })}<span>${esc(message)}</span></p>`
  input.closest('.input-row')?.insertAdjacentHTML('afterend', note) ?? input.insertAdjacentHTML('afterend', note)
  const described = (input.getAttribute('aria-describedby') ?? '').split(' ').filter((x) => x && x !== id)
  input.setAttribute('aria-describedby', [id, ...described].join(' '))
}

function clearErrors(root: HTMLElement): void {
  root.querySelectorAll('.field__error').forEach((e) => e.remove())
  root.querySelectorAll('[aria-invalid="true"]').forEach((e) => e.removeAttribute('aria-invalid'))
  const general = root.querySelector<HTMLElement>('.pp-auth__error')
  if (general) general.hidden = true
}

function validate(root: HTMLElement, mode: Mode): HTMLInputElement | null {
  const email = root.querySelector<HTMLInputElement>('input[name="email"]')
  const password = root.querySelector<HTMLInputElement>('input[name="password"]')
  let first: HTMLInputElement | null = null
  if (email && !EMAIL_RE.test(email.value.trim())) {
    showFieldError(email, 'Enter a valid email, like name@example.com.')
    first ??= email
  }
  if (password && mode === 'signup' && password.value.length < MIN_PASSWORD) {
    showFieldError(password, `Use at least ${MIN_PASSWORD} characters.`)
    first ??= password
  } else if (password && !password.value) {
    showFieldError(password, 'Enter your password.')
    first ??= password
  }
  return first
}

async function submit(root: HTMLElement, mode: Mode): Promise<string | null> {
  const db = supabase()
  if (!db) return 'This copy of Minute Jar isn’t connected to a server.'
  const value = (n: string) => root.querySelector<HTMLInputElement>(`input[name="${n}"]`)?.value.trim() ?? ''
  const email = value('email')
  const password = root.querySelector<HTMLInputElement>('input[name="password"]')?.value ?? ''
  if (mode === 'link') {
    const redirect = `${location.origin}${location.pathname}`
    const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: false } })
    if (error) return friendlyAuthError(error.message, mode)
    showSent(root, `Check your email. We sent a sign-in link to ${email}.`)
    return null
  }
  if (mode === 'signin') {
    const { error } = await db.auth.signInWithPassword({ email, password })
    return error ? friendlyAuthError(error.message, mode) : null
  }
  const displayName = value('name').slice(0, 40)
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const { data, error } = await db.auth.signUp({ email, password, options: { data: { display_name: displayName, timezone: tz } } })
  if (error) return friendlyAuthError(error.message, mode)
  if (!data.session) showSent(root, `Check your email. We sent a link to ${email} to confirm your account.`)
  return null
}

function showSent(root: HTMLElement, message: string): void {
  const formEl = root.querySelector('.pp-auth__form')
  if (formEl) formEl.innerHTML = `<p class="pp-auth__sent" tabindex="-1">${esc(message)}</p>${button({ label: 'Back to sign in', variant: 'secondary', href: '#signin', block: true })}`
  root.querySelector<HTMLElement>('.pp-auth__sent')?.focus()
}

export interface AuthOptions {
  readonly anonymousSession: boolean
}

/** Renders the auth screen; returns a cleanup. Mode follows #signin / #signup. */
export function renderAuth(root: HTMLElement, opts: AuthOptions): () => void {
  captureInviteHash(location.hash)
  let mode: Mode = modeFromHash()
  document.documentElement.classList.add('no-tabbar')
  const draw = (focusTitle: boolean) => {
    const deleted = readDeleted()
    if (deleted) {
      root.innerHTML = deletedReceipt(deleted)
      root.querySelector<HTMLElement>('h1')?.focus()
      return
    }
    const demo = isDemo()
    const invited = pendingInvite() !== null
    const warn = !demo && (opts.anonymousSession || looksLikeKidDevice())
    root.innerHTML =
      `<main class="pp-auth page" id="main">` +
      `<div class="pp-auth__brand">${wordmark({ size: 24, href: '../' })}</div>` +
      `<h1 class="t-title pp-auth__title" tabindex="-1">${esc(TITLES[mode])}</h1>` +
      lostNote() +
      (demo ? (mode === 'signup' ? DEMO_SIGNUP_NOTE : DEMO_SIGNIN_NOTE) : warn ? KID_WARNING : '') +
      (invited && !warn ? INVITE_NOTE : '') +
      form(mode, !navigator.onLine, invited) +
      `</main>`
    if (focusTitle) root.querySelector<HTMLElement>('h1')?.focus()
  }
  const onHash = () => {
    if (captureInviteHash(location.hash)) draw(false)
    const next = modeFromHash()
    if (next === mode) return
    mode = next
    draw(true)
  }
  const onClick = (e: Event) => {
    const t = e.target as HTMLElement
    const reveal = t.closest<HTMLElement>('[data-reveal]')
    if (reveal) {
      const input = reveal.closest('.input-row')?.querySelector('input')
      if (!input) return
      const show = input.type === 'password'
      input.type = show ? 'text' : 'password'
      reveal.setAttribute('aria-pressed', String(show))
      reveal.setAttribute('aria-label', show ? 'Hide password' : 'Show password')
      reveal.innerHTML = icon(show ? EyeOff : Eye, { size: 20 })
      return
    }
    if (t.closest('[data-deleted-done]')) {
      try {
        sessionStorage.removeItem(DELETED_KEY)
      } catch {
        /* fine */
      }
      location.assign('../')
      return
    }
    if (t.closest('[data-mode="link"]')) {
      mode = 'link'
      draw(true)
    }
  }
  const onSubmit = async (e: Event) => {
    e.preventDefault()
    const formEl = e.target as HTMLFormElement
    clearErrors(root)
    const bad = validate(root, mode)
    if (bad) {
      bad.focus()
      return
    }
    const btn = formEl.querySelector<HTMLElement>('button[type="submit"]')
    if (btn) setBusy(btn, true)
    const error = await submit(root, mode)
    if (btn?.isConnected) setBusy(btn, false)
    const general = root.querySelector<HTMLElement>('.pp-auth__error')
    if (error && general) {
      general.textContent = error
      general.hidden = false
    }
  }
  const onNet = () => draw(false)
  draw(false)
  window.addEventListener('hashchange', onHash)
  window.addEventListener('online', onNet)
  window.addEventListener('offline', onNet)
  root.addEventListener('click', onClick)
  root.addEventListener('submit', onSubmit)
  return () => {
    window.removeEventListener('hashchange', onHash)
    window.removeEventListener('online', onNet)
    window.removeEventListener('offline', onNet)
    root.removeEventListener('click', onClick)
    root.removeEventListener('submit', onSubmit)
    document.documentElement.classList.remove('no-tabbar')
    root.replaceChildren()
  }
}

/** No backend and no demo: say so plainly and offer the demo. */
export function renderNotConnected(root: HTMLElement): void {
  document.documentElement.classList.add('no-tabbar')
  root.innerHTML =
    `<main class="pp-auth page" id="main"><div class="pp-auth__brand">${wordmark({ size: 24, href: '../' })}</div>` +
    `<h1 class="t-title pp-auth__title" tabindex="-1">Minute Jar isn’t connected yet</h1>` +
    `<p class="ink-2">This copy has no server set up, so accounts can’t be made here. You can still look around with a sample family.</p>` +
    `<div class="pp-auth__form">${button({ label: 'Try the demo', variant: 'primary', size: 'L', block: true, href: './?demo=1' })}</div></main>`
}
