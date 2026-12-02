/** First run after linking: a grown-up chooses the device PIN (DESIGN 15.3). */
import { hashPin } from '../logic/pin'
import { html } from '../shared/dom'
import { jarGlyph } from '../shared/ui'
import { goLearn, type App, type Cleanup } from './app'
import { mountFrame } from './frame'
import { createPinPad } from './pinPad'

const TITLE = 'Grown-up: choose a 4-digit PIN'
const AGAIN = 'Type the PIN again'

export function renderPinSetup(app: App): Cleanup {
  let first = ''
  const pad = createPinPad({
    title: TITLE,
    help: 'You’ll need it to change settings on this device.',
    onComplete(pin) {
      if (!first) {
        first = pin
        pad.setTitle(AGAIN)
        pad.reset()
        return
      }
      if (pin !== first) {
        first = ''
        pad.setTitle(TITLE)
        pad.reset('Those didn’t match. Try again.', true)
        return
      }
      hashPin(pin).then(
        (pinHash) => {
          app.device.set((d) => ({ ...d, pinHash }))
          goLearn(app)
        },
        () => {
          first = ''
          pad.setTitle(TITLE)
          pad.reset('This browser can’t keep a PIN. Open Minute Jar from the Home Screen and try again.', true)
        },
      )
    },
  })
  const body = html(`<div class="kid-center"><div class="kid-center__brand">${jarGlyph(0.56, 48)}</div></div>`)
  body.append(pad.element)
  const { cleanup } = mountFrame(app, body, { pageClass: 'kid-page--narrow' })
  ;(pad.element.querySelector('.pin-pad__title') as HTMLElement | null)?.focus()
  return () => {
    pad.destroy()
    cleanup()
  }
}
