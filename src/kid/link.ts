/** First run when a backend exists: link this device to a parent, or use it alone. */
import { icon } from '../shared/art'
import { friendlyError, rpc, supabase, type Result } from '../shared/backend'
import { esc, find, html } from '../shared/dom'
import { normalizeCode, pairDevice, PAIR_CODE_LENGTH, type PairDeps } from './device'
import { extraIcon } from './kidArt'

export interface LinkHandlers {
  readonly onPaired: (childId: string) => void
}

function realPairDeps(): PairDeps {
  return {
    async hasSession() {
      try {
        const { data } = (await supabase()?.auth.getSession()) ?? { data: { session: null } }
        return data.session !== null
      } catch {
        return false
      }
    },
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
  }
}

export function renderLink(root: HTMLElement, handlers: LinkHandlers, notice = ''): void {
  const view = html(`
    <main class="center-screen">
      <section class="welcome-card card pop-in">
        <div class="welcome-art"><span class="brand-mark">${icon('spark', 36)}</span></div>
        <h1>Link to a parent</h1>
        ${notice ? `<p class="form-msg is-error" role="status">${esc(notice)}</p>` : ''}
        <p class="muted">Open the Parent app, choose your student and tap <b>Link a student device</b>. Then type the ${PAIR_CODE_LENGTH}-letter code here.</p>
        <form class="stack" novalidate>
          <label class="field" for="pair-code">Code
            <input id="pair-code" class="code-input" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" inputmode="text" placeholder="ABCD2345" aria-describedby="pair-msg" />
          </label>
          <p class="form-msg" id="pair-msg" role="status" aria-live="polite"></p>
          <button class="btn btn--primary btn--block" type="submit">${extraIcon('link', 20)}Link this device</button>
        </form>
      </section>
    </main>`)
  const form = find<HTMLFormElement>(view, 'form')
  const input = find<HTMLInputElement>(view, '#pair-code')
  const msg = find(view, '#pair-msg')
  const submit = find<HTMLButtonElement>(view, 'button[type=submit]')

  input.addEventListener('input', () => {
    input.value = normalizeCode(input.value)
    msg.textContent = ''
  })

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    submit.disabled = true
    msg.className = 'form-msg'
    msg.textContent = 'Linking...'
    void pairDevice(realPairDeps(), input.value).then((result) => {
      if (result.ok) return handlers.onPaired(result.data)
      submit.disabled = false
      msg.className = 'form-msg is-error'
      msg.textContent = result.error
    })
  })

  root.replaceChildren(view)
  input.focus()
}
