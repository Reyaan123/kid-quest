import { hashPin } from '../logic/pin'
import { cleanText } from '../logic/store'
import { icon } from '../shared/art'
import { find, html } from '../shared/dom'
import { goHome, type App, type Cleanup } from './app'
import { monogram } from './kidArt'
import { AVATAR_COLORS, type Avatar } from './model'
import { createPinPad } from './pinPad'

/** Two-step PIN entry shared by standalone setup and the paired device PIN. */
export function askNewPin(host: HTMLElement, title: string, onDone: (pinHash: string) => void): () => void {
  let first = ''
  const pad = createPinPad(title, (pin) => {
    if (!first) {
      first = pin
      pad.setTitle('Type the PIN again')
      pad.reset()
      return
    }
    if (pin !== first) {
      first = ''
      pad.setTitle(title)
      pad.reset('Those didn’t match. Try again.', true)
      return
    }
    hashPin(pin).then(onDone, () => {
      first = ''
      pad.setTitle(title)
      pad.reset('This browser can’t save a PIN here. Open the app over https and try again.', true)
    })
  })
  host.replaceChildren(pad.element)
  pad.element.focus()
  return () => undefined
}

/** First run in standalone mode: a parent names the child, picks an accent colour and sets a PIN. */
export function renderSetup(app: App): Cleanup {
  let avatar: Avatar = app.device.get().avatar
  let name = ''
  const view = html(`
    <main class="center-screen">
      <section class="welcome-card card pop-in">
        <div class="welcome-art"><span class="brand-mark">${icon('spark', 36)}</span></div>
        <h1>Welcome</h1>
        <p class="muted" data-lead>Finish practice to earn screen time for videos and games. A parent sets this up once.</p>
        <form class="stack" data-step="name">
          <label class="field" for="child-name">Student’s name
            <input id="child-name" maxlength="20" autocomplete="off" placeholder="For example, Ava" required />
          </label>
          <div class="field" role="radiogroup" aria-label="Pick a colour">Pick a colour
            <div class="accent-pick">
              ${AVATAR_COLORS.map(
                (c) => `<button type="button" role="radio" class="accent-opt ${c === avatar ? 'is-selected' : ''}" data-accent="${c}" aria-checked="${c === avatar}" aria-label="${c}">${monogram('', c, 44)}</button>`,
              ).join('')}
            </div>
          </div>
          <button class="btn btn--primary btn--block" type="submit">Next</button>
        </form>
      </section>
    </main>`)
  const card = find(view, '.welcome-card')
  const form = find<HTMLFormElement>(view, 'form')
  const input = find<HTMLInputElement>(view, '#child-name')

  const paint = () =>
    view.querySelectorAll<HTMLButtonElement>('[data-accent]').forEach((b) => {
      b.innerHTML = monogram(name, b.dataset.accent ?? 'blue', 44)
    })
  input.addEventListener('input', () => {
    name = input.value
    paint()
  })
  view.querySelectorAll<HTMLButtonElement>('[data-accent]').forEach((btn) =>
    btn.addEventListener('click', () => {
      avatar = btn.dataset.accent as Avatar
      view.querySelectorAll('[data-accent]').forEach((b) => {
        b.classList.toggle('is-selected', b === btn)
        b.setAttribute('aria-checked', String(b === btn))
      })
    }),
  )

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const cleaned = cleanText(input.value, 20)
    if (!cleaned) return
    app.local?.update((s) => ({ ...s, childName: cleaned }))
    app.device.set((d) => ({ ...d, avatar }))
    find(card, '[data-lead]').textContent = 'The PIN keeps Parent controls private. Keep it to yourself.'
    const host = html('<div></div>')
    form.replaceWith(host)
    askNewPin(host, 'Parent: pick a 4-digit PIN', (pinHash) => {
      app.local?.update((s) => ({ ...s, pinHash }))
      goHome(app)
    })
  })

  app.root.replaceChildren(view)
  input.focus()
  return () => undefined
}

/** Paired mode: a parent sets the PIN that guards the on-device Parent controls. */
export function renderDevicePin(app: App): Cleanup {
  const view = html(`
    <main class="center-screen">
      <section class="welcome-card card pop-in">
        <div class="welcome-art"><span class="brand-mark">${icon('check', 36)}</span></div>
        <h1>This tablet is linked</h1>
        <p class="muted">Parent: pick a 4-digit device PIN. You’ll need it to unlink this device.</p>
        <div data-pad></div>
      </section>
    </main>`)
  askNewPin(find(view, '[data-pad]'), 'Pick a device PIN', (pinHash) => {
    app.device.set((d) => ({ ...d, pinHash }))
    goHome(app)
  })
  app.root.replaceChildren(view)
  return () => undefined
}
