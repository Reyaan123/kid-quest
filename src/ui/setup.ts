import { hashPin } from '../logic/pin'
import { cleanText } from '../logic/store'
import type { App, Cleanup } from './app'
import { confetti, find, html } from './dom'
import { createPinPad } from './pinPad'

/** First run: a grown-up names the child and sets the parent PIN. */
export function renderSetup(app: App): Cleanup {
  const view = html(`
    <main class="screen setup">
      <section class="setup-card pop-in">
        <div class="mascot mascot--big" aria-hidden="true">🦊</div>
        <h1>Welcome to Kid Quest!</h1>
        <p class="lead">Kids finish fun learning quests to unlock videos and games. A grown-up sets it up once.</p>
        <form class="setup-step" data-step="name">
          <label for="child-name">What’s your child’s name?</label>
          <input id="child-name" maxlength="20" autocomplete="off" placeholder="e.g. Ava" required />
          <button class="btn btn--primary" type="submit">Next →</button>
        </form>
      </section>
    </main>`)
  const card = find(view, '.setup-card')
  const form = find<HTMLFormElement>(view, 'form')
  const input = find<HTMLInputElement>(view, '#child-name')

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const name = cleanText(input.value, 20)
    if (!name) return
    app.update((s) => ({ ...s, childName: name }))
    askPin()
  })

  const askPin = () => {
    let first = ''
    const pad = createPinPad('Grown-ups: pick a 4-digit PIN', (pin) => {
      if (!first) {
        first = pin
        pad.setTitle('Type the PIN again')
        pad.reset()
        return
      }
      if (pin !== first) {
        first = ''
        pad.setTitle('Grown-ups: pick a 4-digit PIN')
        pad.reset('Those didn’t match. Try again.', true)
        return
      }
      void hashPin(pin).then((pinHash) => {
        app.update((s) => ({ ...s, pinHash }))
        confetti(70)
        app.go({ name: 'hub' })
      })
    })
    form.replaceWith(pad.element)
    find(card, '.lead').textContent = 'The PIN keeps the Grown-ups area safe. Kids shouldn’t see it!'
    pad.element.focus()
  }

  app.root.replaceChildren(view)
  input.focus()
  return () => undefined
}
