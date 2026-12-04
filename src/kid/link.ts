/**
 * First run: "Add to Home Screen first" on iOS Safari (K1.1) and the link screen (K1.2–K1.3, DESIGN 15.1–15.2).
 */
import { friendlyError, rpc, supabase, type Result } from '../shared/backend'
import { esc, find, html } from '../shared/dom'
import { AppWindow, icon, Share, SquarePlus } from '../shared/icons'
import { bindCodeInput, button, codeField, jarGlyph, setBusy, wordmark } from '../shared/ui'
import { bindDemoExit, kidDemoStrip, type KidDemo } from './demo'
import { deviceLabel, normalizeCode, pairDevice, PAIR_CODE_LENGTH, type PairDeps } from './device'

const SKIP_INSTALL_KEY = 'mj.installSkipped'

export interface LinkHandlers {
  /** `userId`: the anonymous user that paired (null in the demo or when it couldn't be read). */
  readonly onPaired: (childId: string, userId: string | null) => void
}

/** iPhone/iPad Safari tab that is not a Home Screen app: links made here are lost (separate storage). */
export function shouldInstallFirst(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  if (nav.standalone !== false) return false
  try {
    return window.sessionStorage.getItem(SKIP_INSTALL_KEY) !== '1'
  } catch {
    return true
  }
}

export function renderInstall(root: HTMLElement, onContinue: () => void): void {
  const step = (n: number, glyph: string, text: string) => `<li class="kid-steps__item"><span class="kid-steps__n">${n}</span>${glyph}<span>${text}</span></li>`
  const view = html(`
    <main class="page kid-page kid-page--narrow kid-center fade-in">
      <div class="kid-center__brand">${wordmark({ size: 32 })}</div>
      <h1 class="k-title" tabindex="-1">Add Minute Jar to the Home Screen</h1>
      <ol class="kid-steps" role="list">
        ${step(1, icon(Share, { size: 24 }), 'Tap the Share button at the bottom of Safari.')}
        ${step(2, icon(SquarePlus, { size: 24 }), 'Tap Add to Home Screen, then Add.')}
        ${step(3, icon(AppWindow, { size: 24 }), 'Open Minute Jar from your Home Screen.')}
      </ol>
      <p class="k-small ink-2">This keeps your link safe. Safari forgets it.</p>
      ${button({ label: 'Continue in Safari', variant: 'quiet', flush: true, attrs: { 'data-continue': '' } })}
    </main>`)
  find(view, '[data-continue]').addEventListener('click', () => {
    try {
      window.sessionStorage.setItem(SKIP_INSTALL_KEY, '1')
    } catch {
      /* the choice lasts for this page */
    }
    onContinue()
  })
  root.replaceChildren(view)
  find(view, 'h1').focus()
}

/** The signed-in user's id, or null (no session, no client, or the read failed). */
export async function currentUserId(): Promise<string | null> {
  try {
    const { data } = (await supabase()?.auth.getSession()) ?? { data: { session: null } }
    return data.session?.user.id ?? null
  } catch {
    return null
  }
}

function realPairDeps(): PairDeps {
  return {
    sessionUser: currentUserId,
    async signInAnonymously(): Promise<Result<null>> {
      const db = supabase()
      if (!db) return { ok: false, error: 'The app isn’t connected to a server yet.' }
      try {
        const { error } = await db.auth.signInAnonymously()
        return error ? { ok: false, error: friendlyError(error.message) } : { ok: true, data: null }
      } catch (err) {
        return { ok: false, error: friendlyError(err) }
      }
    },
    rpc,
    label: deviceLabel(navigator.userAgent, navigator.maxTouchPoints),
  }
}

/** K1.3 error copy. */
function linkError(res: Extract<Result<unknown>, { ok: false }>): string {
  if (!navigator.onLine) return 'You’re offline. Connect to Wi-Fi to link.'
  if (res.code === 'too_many_devices' || /too_many_devices/.test(res.error)) return 'This child already has 6 devices linked. Ask a grown-up to unlink one.'
  if (res.code === 'rate_limited' || /rate_limited|rate limit|Too many/i.test(res.error)) return 'Too many tries. Wait a few minutes and try again.'
  if (/reach the server|network|timed out/i.test(res.error)) return 'You’re offline. Connect to Wi-Fi to link.'
  if (/letters and numbers/.test(res.error)) return res.error
  return 'That code didn’t work. Codes last 15 minutes. Ask for a new one.'
}

function demoChoices(demo: KidDemo): string {
  return demo.children
    .map((c) => button({ label: `Use the demo child: ${c.nickname}`, variant: 'secondary', size: 'L', block: true, attrs: { 'data-demo-child': c.id } }))
    .join('')
}

export function renderLink(root: HTMLElement, handlers: LinkHandlers, demo: KidDemo | null, notice = ''): () => void {
  const view = html(`
    <div class="kid-frame">
      ${demo ? kidDemoStrip('') : ''}
      <main class="page kid-page kid-page--narrow kid-center fade-in">
        <div class="kid-center__brand">${jarGlyph(0.56, 48)}</div>
        <h1 class="k-title" tabindex="-1">Link this device</h1>
        ${notice ? `<p class="k-body kid-error" role="alert">${esc(notice)}</p>` : ''}
        <p class="k-body ink-2">Ask your grown-up for the code in their Minute Jar app. It looks like 4P7J K69E.</p>
        <form class="kid-link" novalidate>
          ${codeField({ label: 'Code', id: 'pair-code', length: PAIR_CODE_LENGTH, attrs: { 'aria-describedby': 'pair-msg' } })}
          <p class="k-body kid-link__msg" id="pair-msg" role="status" aria-live="polite"></p>
          ${button({ label: 'Link this device', variant: 'primary', size: 'L', block: true, type: 'submit', disabled: true, attrs: { 'data-submit': '' } })}
        </form>
        ${demo ? `<div class="btn-stack kid-link__demo">${demoChoices(demo)}</div>` : `<a class="btn btn--quiet btn--flush kid-link__try" href="?demo=1"><span class="btn__label">Try the demo</span></a>`}
      </main>
    </div>`)
  const form = find<HTMLFormElement>(view, 'form')
  const input = find<HTMLInputElement>(view, '#pair-code')
  const msg = find(view, '#pair-msg')
  const submit = find<HTMLButtonElement>(view, '[data-submit]')

  /** The button waits for a whole code (visual critique 56). */
  const syncSubmit = () => {
    const ready = normalizeCode(input.value).length === PAIR_CODE_LENGTH
    if (ready) submit.removeAttribute('aria-disabled')
    else submit.setAttribute('aria-disabled', 'true')
  }
  const link = () => {
    if (submit.getAttribute('aria-busy') === 'true') return
    setBusy(submit, true)
    msg.classList.remove('kid-error')
    msg.textContent = 'Linking…'
    const failed = (res: Extract<Result<unknown>, { ok: false }>) => {
      setBusy(submit, false)
      msg.classList.add('kid-error')
      msg.textContent = linkError(res)
      input.focus()
    }
    void pairDevice(realPairDeps(), input.value).then(
      (res) => (res.ok ? handlers.onPaired(res.data.childId, res.data.userId) : failed(res)),
      (err: unknown) => failed({ ok: false, error: friendlyError(err) }),
    )
  }
  const stopCode = bindCodeInput(input, PAIR_CODE_LENGTH, link)
  const onInput = () => {
    const clean = normalizeCode(input.value)
    if (clean !== input.value && clean.length < PAIR_CODE_LENGTH) input.value = clean
    syncSubmit()
  }
  input.addEventListener('input', onInput)
  // Enter on a part code explains why nothing happens (the button waits for all 8 characters).
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || normalizeCode(input.value).length === PAIR_CODE_LENGTH) return
    e.preventDefault()
    msg.classList.add('kid-error')
    msg.textContent = `Codes have ${PAIR_CODE_LENGTH} letters and numbers. Check it and try again.`
  }
  input.addEventListener('keydown', onKey)
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    if (submit.getAttribute('aria-disabled') === 'true') {
      msg.classList.add('kid-error')
      msg.textContent = `Codes have ${PAIR_CODE_LENGTH} letters and numbers. Check it and try again.`
      return
    }
    link()
  })
  view.querySelectorAll<HTMLElement>('[data-demo-child]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const id = btn.dataset.demoChild ?? ''
      setBusy(btn, true)
      void demo?.useChild(id).then((ok) => (ok ? handlers.onPaired(id, null) : setBusy(btn, false)))
    }),
  )
  const stopDemo = bindDemoExit(view, demo)
  root.replaceChildren(view)
  // Only with a mouse or trackpad: on a phone, focusing on mount pops the keyboard over the first paint
  // (Lighthouse NO_FCP, engineering critique 2). The heading takes focus there instead.
  if (window.matchMedia?.('(pointer: fine)').matches) input.focus()
  else find(view, 'h1').focus({ preventScroll: true })
  return () => {
    stopCode()
    stopDemo()
    input.removeEventListener('input', onInput)
    input.removeEventListener('keydown', onKey)
  }
}
